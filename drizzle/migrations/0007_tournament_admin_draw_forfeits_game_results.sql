ALTER TABLE public.tournaments
  ADD COLUMN forfeit_score smallint NOT NULL DEFAULT 2 CHECK (forfeit_score BETWEEN 0 AND 20),
  ADD COLUMN drawn_at timestamptz,
  ADD COLUMN game_name text NOT NULL DEFAULT '' CHECK (char_length(game_name) <= 100);

ALTER TABLE public.tournament_matches
  ADD COLUMN forfeit_team_id uuid REFERENCES public.tournament_teams(id) ON DELETE SET NULL,
  ADD COLUMN result_source text NOT NULL DEFAULT 'manuel' CHECK (result_source IN ('manuel', 'forfait', 'jeu')),
  ADD COLUMN result_verified_by uuid,
  ADD COLUMN result_verified_at timestamptz,
  ADD COLUMN external_match_id text CHECK (external_match_id IS NULL OR char_length(external_match_id) BETWEEN 1 AND 200),
  ADD COLUMN external_event_id text CHECK (external_event_id IS NULL OR char_length(external_event_id) BETWEEN 1 AND 200);
CREATE UNIQUE INDEX tournament_matches_external_event_idx ON public.tournament_matches (external_event_id) WHERE external_event_id IS NOT NULL;
CREATE INDEX tournament_matches_external_match_idx ON public.tournament_matches (external_match_id) WHERE external_match_id IS NOT NULL;

CREATE TYPE public.absence_status AS ENUM ('signale', 'confirme', 'rejete');
CREATE TABLE public.tournament_absence_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES public.tournament_matches(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  reported_by uuid NOT NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  status public.absence_status NOT NULL DEFAULT 'signale',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid,
  UNIQUE (match_id, team_id)
);
CREATE INDEX tournament_absence_reports_tournament_idx ON public.tournament_absence_reports (tournament_id, created_at DESC);
GRANT SELECT ON public.tournament_absence_reports TO authenticated;
GRANT ALL ON public.tournament_absence_reports TO service_role;
ALTER TABLE public.tournament_absence_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their absence reports" ON public.tournament_absence_reports
  FOR SELECT TO authenticated USING (reported_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.list_member_tournaments()
RETURNS TABLE (
  id uuid, title text, description text, rules text, location text, starts_on date,
  registration_deadline timestamptz, max_teams integer, min_players integer, max_players integer,
  prize_first bigint, prize_second bigint, prize_third bigint, status public.tournament_status,
  teams_taken bigint, created_at timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.title, t.description, t.rules, t.location, t.starts_on, t.registration_deadline,
    t.max_teams, t.min_players, t.max_players, t.prize_first, t.prize_second, t.prize_third, t.status,
    (SELECT count(*) FROM public.tournament_teams tt WHERE tt.tournament_id = t.id AND tt.status <> 'refusee'),
    t.created_at
  FROM public.tournaments t
  WHERE auth.uid() IS NOT NULL
    AND (t.status <> 'brouillon' OR public.has_role(auth.uid(), 'admin'))
  ORDER BY t.created_at DESC
  LIMIT 100
$$;

CREATE OR REPLACE FUNCTION public.review_tournament_team(_team_id uuid, _status public.team_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _team public.tournament_teams%ROWTYPE;
  _t public.tournaments%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  IF _status NOT IN ('acceptee', 'refusee') THEN RAISE EXCEPTION 'Décision d''inscription invalide'; END IF;
  SELECT * INTO _team FROM public.tournament_teams WHERE id = _team_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Équipe introuvable'; END IF;
  SELECT * INTO _t FROM public.tournaments WHERE id = _team.tournament_id;
  IF _status = 'acceptee' AND (SELECT count(*) FROM public.tournament_teams
      WHERE tournament_id = _team.tournament_id AND status = 'acceptee' AND id <> _team.id) >= _t.max_teams THEN
    RAISE EXCEPTION 'Le nombre maximum d''équipes acceptées est atteint';
  END IF;
  IF _team.status = 'acceptee' AND _status = 'refusee' AND EXISTS (
      SELECT 1 FROM public.tournament_matches WHERE home_team_id = _team.id OR away_team_id = _team.id) THEN
    RAISE EXCEPTION 'Cette équipe a déjà des matchs : annulez ou corrigez ces matchs avant de la refuser';
  END IF;
  UPDATE public.tournament_teams SET status = _status WHERE id = _team.id;
END; $$;

CREATE OR REPLACE FUNCTION public.draw_tournament(_tournament_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _t public.tournaments%ROWTYPE;
  _teams uuid[];
  _n integer;
  _rounds integer;
  _home uuid;
  _away uuid;
  _count integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  SELECT * INTO _t FROM public.tournaments WHERE id = _tournament_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tournoi introuvable'; END IF;
  IF _t.status NOT IN ('inscriptions', 'en_cours') THEN RAISE EXCEPTION 'Ouvrez les inscriptions avant le tirage'; END IF;
  IF _t.drawn_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.tournament_matches WHERE tournament_id = _t.id) THEN
    RAISE EXCEPTION 'Le tirage a déjà été effectué';
  END IF;
  SELECT array_agg(id ORDER BY random()) INTO _teams
    FROM public.tournament_teams WHERE tournament_id = _t.id AND status = 'acceptee';
  IF _teams IS NULL OR cardinality(_teams) < 2 THEN RAISE EXCEPTION 'Acceptez au moins deux équipes avant le tirage'; END IF;
  IF cardinality(_teams) % 2 = 1 THEN _teams := array_append(_teams, NULL::uuid); END IF;
  _n := cardinality(_teams);
  _rounds := _n - 1;
  FOR r IN 0..(_rounds - 1) LOOP
    FOR i IN 0..((_n / 2) - 1) LOOP
      _home := _teams[i + 1];
      _away := _teams[_n - i];
      IF _home IS NOT NULL AND _away IS NOT NULL THEN
        IF (r + i) % 2 = 0 THEN
          INSERT INTO public.tournament_matches (tournament_id, round, home_team_id, away_team_id)
          VALUES (_t.id, 'Journée ' || (r + 1), _home, _away);
        ELSE
          INSERT INTO public.tournament_matches (tournament_id, round, home_team_id, away_team_id)
          VALUES (_t.id, 'Journée ' || (r + 1), _away, _home);
        END IF;
        _count := _count + 1;
      END IF;
    END LOOP;
    _teams := _teams[1:1] || _teams[_n:_n] || _teams[2:(_n - 1)];
  END LOOP;
  UPDATE public.tournaments SET status = 'en_cours', drawn_at = now() WHERE id = _t.id;
  RETURN _count;
END; $$;

CREATE OR REPLACE FUNCTION public.save_match_result(_match_id uuid, _home_score integer, _away_score integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  IF _home_score IS NULL OR _away_score IS NULL OR _home_score NOT BETWEEN 0 AND 99 OR _away_score NOT BETWEEN 0 AND 99 THEN
    RAISE EXCEPTION 'Les scores doivent être des nombres entre 0 et 99';
  END IF;
  UPDATE public.tournament_matches
    SET home_score = _home_score, away_score = _away_score, status = 'joue',
        forfeit_team_id = NULL, result_source = 'manuel', result_verified_by = auth.uid(), result_verified_at = now()
    WHERE id = _match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match introuvable'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.report_match_absence(_match_id uuid, _team_id uuid, _note text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _m public.tournament_matches%ROWTYPE;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id;
  IF NOT FOUND OR _m.status <> 'prevu' THEN RAISE EXCEPTION 'Ce match ne peut plus recevoir de signalement'; END IF;
  IF _team_id NOT IN (_m.home_team_id, _m.away_team_id) THEN RAISE EXCEPTION 'Cette équipe ne participe pas à ce match'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tournament_teams
      WHERE id IN (_m.home_team_id, _m.away_team_id) AND captain_id = _uid AND status = 'acceptee') THEN
    RAISE EXCEPTION 'Seul le capitaine d''une équipe de ce match peut signaler une absence';
  END IF;
  IF char_length(COALESCE(_note, '')) > 500 THEN RAISE EXCEPTION 'La note doit faire 500 caractères au maximum'; END IF;
  INSERT INTO public.tournament_absence_reports (tournament_id, match_id, team_id, reported_by, note)
  VALUES (_m.tournament_id, _m.id, _team_id, _uid, btrim(COALESCE(_note, ''))) RETURNING id INTO _id;
  RETURN _id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Une absence a déjà été signalée pour cette équipe sur ce match';
END; $$;

CREATE OR REPLACE FUNCTION public.review_absence_report(_report_id uuid, _decision public.absence_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  IF _decision NOT IN ('confirme', 'rejete') THEN RAISE EXCEPTION 'Décision invalide'; END IF;
  UPDATE public.tournament_absence_reports
    SET status = _decision, resolved_at = now(), resolved_by = auth.uid()
    WHERE id = _report_id AND status = 'signale';
  IF NOT FOUND THEN RAISE EXCEPTION 'Signalement introuvable ou déjà examiné'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.declare_match_forfeit(_match_id uuid, _forfeit_team_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _m public.tournament_matches%ROWTYPE;
  _t public.tournaments%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id FOR UPDATE;
  IF NOT FOUND OR _m.status <> 'prevu' THEN RAISE EXCEPTION 'Seul un match prévu peut être déclaré forfait'; END IF;
  IF _forfeit_team_id NOT IN (_m.home_team_id, _m.away_team_id) THEN RAISE EXCEPTION 'Cette équipe ne participe pas à ce match'; END IF;
  SELECT * INTO _t FROM public.tournaments WHERE id = _m.tournament_id;
  UPDATE public.tournament_matches SET
    home_score = CASE WHEN _forfeit_team_id = _m.home_team_id THEN 0 ELSE _t.forfeit_score END,
    away_score = CASE WHEN _forfeit_team_id = _m.away_team_id THEN 0 ELSE _t.forfeit_score END,
    status = 'joue', forfeit_team_id = _forfeit_team_id, result_source = 'forfait',
    result_verified_by = auth.uid(), result_verified_at = now()
    WHERE id = _m.id;
  UPDATE public.tournament_absence_reports
    SET status = 'confirme', resolved_at = now(), resolved_by = auth.uid()
    WHERE match_id = _m.id AND team_id = _forfeit_team_id AND status = 'signale';
END; $$;

CREATE OR REPLACE FUNCTION public.record_game_result(
  _match_id uuid, _event_id text, _home_score integer, _away_score integer, _external_match_id text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _m public.tournament_matches%ROWTYPE;
BEGIN
  IF _event_id IS NULL OR char_length(_event_id) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Identifiant d''événement invalide'; END IF;
  IF _home_score IS NULL OR _away_score IS NULL OR _home_score NOT BETWEEN 0 AND 99 OR _away_score NOT BETWEEN 0 AND 99 THEN
    RAISE EXCEPTION 'Scores invalides';
  END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match introuvable'; END IF;
  IF _m.external_event_id = _event_id THEN RETURN; END IF;
  IF _m.external_match_id IS NOT NULL AND (_external_match_id IS NULL OR _m.external_match_id <> _external_match_id) THEN
    RAISE EXCEPTION 'L''identifiant du match de jeu ne correspond pas';
  END IF;
  UPDATE public.tournament_matches SET
    home_score = _home_score, away_score = _away_score, status = 'joue', forfeit_team_id = NULL,
    result_source = 'jeu', result_verified_by = NULL, result_verified_at = now(),
    external_match_id = COALESCE(_m.external_match_id, _external_match_id), external_event_id = _event_id
    WHERE id = _m.id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.review_tournament_team(uuid, public.team_status) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.draw_tournament(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.save_match_result(uuid, integer, integer) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.report_match_absence(uuid, uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.review_absence_report(uuid, public.absence_status) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.declare_match_forfeit(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.record_game_result(uuid, text, integer, integer, text) FROM anon, public, authenticated;
GRANT EXECUTE ON FUNCTION public.review_tournament_team(uuid, public.team_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.draw_tournament(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_match_result(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_match_absence(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_absence_report(uuid, public.absence_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.declare_match_forfeit(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_game_result(uuid, text, integer, integer, text) TO service_role;
