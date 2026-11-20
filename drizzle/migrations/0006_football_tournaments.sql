CREATE TYPE public.tournament_status AS ENUM ('brouillon', 'inscriptions', 'en_cours', 'termine', 'annule');
CREATE TYPE public.team_status AS ENUM ('en_attente', 'acceptee', 'refusee');
CREATE TYPE public.match_status AS ENUM ('prevu', 'joue', 'annule');

CREATE TABLE public.tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 3000),
  rules text NOT NULL DEFAULT '' CHECK (char_length(rules) <= 3000),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 150),
  starts_on date,
  registration_deadline timestamptz,
  max_teams integer NOT NULL DEFAULT 8 CHECK (max_teams BETWEEN 2 AND 64),
  min_players integer NOT NULL DEFAULT 5 CHECK (min_players BETWEEN 1 AND 11),
  max_players integer NOT NULL DEFAULT 10 CHECK (max_players BETWEEN 1 AND 25),
  prize_first bigint NOT NULL DEFAULT 0 CHECK (prize_first BETWEEN 0 AND 100000000),
  prize_second bigint NOT NULL DEFAULT 0 CHECK (prize_second BETWEEN 0 AND 100000000),
  prize_third bigint NOT NULL DEFAULT 0 CHECK (prize_third BETWEEN 0 AND 100000000),
  status public.tournament_status NOT NULL DEFAULT 'brouillon',
  prizes_awarded_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_players >= min_players)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tournaments TO authenticated;
GRANT ALL ON public.tournaments TO service_role;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read published tournaments" ON public.tournaments
  FOR SELECT TO authenticated USING (status <> 'brouillon' OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert tournaments" ON public.tournaments
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update tournaments" ON public.tournaments
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete tournaments" ON public.tournaments
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER tournaments_touch_updated_at BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX tournaments_status_idx ON public.tournaments (status, created_at DESC);

CREATE TABLE public.tournament_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  captain_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  players text[] NOT NULL DEFAULT '{}',
  status public.team_status NOT NULL DEFAULT 'en_attente',
  final_rank smallint CHECK (final_rank BETWEEN 1 AND 3),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, captain_id)
);
CREATE UNIQUE INDEX tournament_teams_name_idx ON public.tournament_teams (tournament_id, lower(btrim(name)));

GRANT SELECT, UPDATE, DELETE ON public.tournament_teams TO authenticated;
GRANT ALL ON public.tournament_teams TO service_role;
ALTER TABLE public.tournament_teams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read accepted teams and their own" ON public.tournament_teams
  FOR SELECT TO authenticated USING (
    captain_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR (status = 'acceptee' AND EXISTS (
      SELECT 1 FROM public.tournaments t WHERE t.id = tournament_id AND t.status <> 'brouillon'))
  );
CREATE POLICY "Admins update teams" ON public.tournament_teams
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete teams" ON public.tournament_teams
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Captains withdraw pending team" ON public.tournament_teams
  FOR DELETE TO authenticated USING (
    captain_id = auth.uid() AND status = 'en_attente'
    AND EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id = tournament_id AND t.status = 'inscriptions')
  );

CREATE TRIGGER tournament_teams_touch_updated_at BEFORE UPDATE ON public.tournament_teams
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.tournament_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round text NOT NULL DEFAULT '' CHECK (char_length(round) <= 60),
  home_team_id uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  away_team_id uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  scheduled_at timestamptz,
  venue text NOT NULL DEFAULT '' CHECK (char_length(venue) <= 150),
  home_score smallint CHECK (home_score BETWEEN 0 AND 99),
  away_score smallint CHECK (away_score BETWEEN 0 AND 99),
  status public.match_status NOT NULL DEFAULT 'prevu',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (home_team_id <> away_team_id),
  CHECK (status <> 'joue' OR (home_score IS NOT NULL AND away_score IS NOT NULL))
);
CREATE INDEX tournament_matches_tournament_idx ON public.tournament_matches (tournament_id, scheduled_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tournament_matches TO authenticated;
GRANT ALL ON public.tournament_matches TO service_role;
ALTER TABLE public.tournament_matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read matches of published tournaments" ON public.tournament_matches
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id = tournament_id AND t.status <> 'brouillon')
  );
CREATE POLICY "Admins insert matches" ON public.tournament_matches
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update matches" ON public.tournament_matches
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete matches" ON public.tournament_matches
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER tournament_matches_touch_updated_at BEFORE UPDATE ON public.tournament_matches
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.check_match_teams()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.tournament_teams
      WHERE id IN (NEW.home_team_id, NEW.away_team_id)
        AND tournament_id = NEW.tournament_id AND status = 'acceptee') <> 2 THEN
    RAISE EXCEPTION 'Les deux équipes doivent être acceptées dans ce tournoi';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER tournament_matches_check_teams BEFORE INSERT OR UPDATE OF home_team_id, away_team_id, tournament_id
  ON public.tournament_matches FOR EACH ROW EXECUTE FUNCTION public.check_match_teams();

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
  WHERE auth.uid() IS NOT NULL AND t.status <> 'brouillon'
  ORDER BY t.created_at DESC
  LIMIT 100
$$;

CREATE OR REPLACE FUNCTION public.register_team(_tournament_id uuid, _name text, _players text[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _t public.tournaments%ROWTYPE;
  _clean text[];
  _team_name text := btrim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g'));
  _taken int;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  SELECT * INTO _t FROM public.tournaments WHERE id = _tournament_id FOR UPDATE;
  IF NOT FOUND OR _t.status = 'brouillon' THEN RAISE EXCEPTION 'Tournoi introuvable'; END IF;
  IF _t.status <> 'inscriptions' THEN RAISE EXCEPTION 'Les inscriptions sont fermées pour ce tournoi'; END IF;
  IF _t.registration_deadline IS NOT NULL AND _t.registration_deadline < now() THEN
    RAISE EXCEPTION 'La date limite d''inscription est passée';
  END IF;
  IF char_length(_team_name) < 2 OR char_length(_team_name) > 60 THEN
    RAISE EXCEPTION 'Le nom de l''équipe doit faire entre 2 et 60 caractères';
  END IF;

  SELECT COALESCE(array_agg(p ORDER BY ord), '{}') INTO _clean FROM (
    SELECT DISTINCT ON (lower(p)) p, ord FROM (
      SELECT btrim(regexp_replace(x, '\s+', ' ', 'g')) AS p, ord
      FROM unnest(COALESCE(_players, '{}')) WITH ORDINALITY AS u(x, ord)
    ) s WHERE p <> '' ORDER BY lower(p), ord
  ) d;
  IF EXISTS (SELECT 1 FROM unnest(_clean) p WHERE char_length(p) > 60) THEN
    RAISE EXCEPTION 'Chaque nom de joueur doit faire 60 caractères au maximum';
  END IF;
  IF cardinality(_clean) < _t.min_players OR cardinality(_clean) > _t.max_players THEN
    RAISE EXCEPTION 'Votre équipe doit compter entre % et % joueurs', _t.min_players, _t.max_players;
  END IF;

  IF EXISTS (SELECT 1 FROM public.tournament_teams WHERE tournament_id = _t.id AND captain_id = _uid) THEN
    RAISE EXCEPTION 'Vous avez déjà inscrit une équipe à ce tournoi';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tournament_teams WHERE tournament_id = _t.id AND lower(btrim(name)) = lower(_team_name)) THEN
    RAISE EXCEPTION 'Ce nom d''équipe est déjà pris dans ce tournoi';
  END IF;
  SELECT count(*) INTO _taken FROM public.tournament_teams WHERE tournament_id = _t.id AND status <> 'refusee';
  IF _taken >= _t.max_teams THEN RAISE EXCEPTION 'Le tournoi est complet'; END IF;

  INSERT INTO public.tournament_teams (tournament_id, captain_id, name, players)
  VALUES (_t.id, _uid, _team_name, _clean) RETURNING id INTO _id;
  RETURN _id;
END; $$;

CREATE OR REPLACE FUNCTION public.award_tournament_prizes(_tournament_id uuid, _team_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _t public.tournaments%ROWTYPE;
  _team public.tournament_teams%ROWTYPE;
  _prize bigint;
  _place text;
  _count int := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès réservé aux administrateurs'; END IF;
  SELECT * INTO _t FROM public.tournaments WHERE id = _tournament_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tournoi introuvable'; END IF;
  IF _t.prizes_awarded_at IS NOT NULL THEN RAISE EXCEPTION 'Les prix de ce tournoi ont déjà été attribués'; END IF;
  IF _t.status NOT IN ('en_cours', 'termine') THEN RAISE EXCEPTION 'Le tournoi doit être en cours ou terminé'; END IF;
  IF _team_ids IS NULL OR cardinality(_team_ids) < 1 OR cardinality(_team_ids) > 3 THEN
    RAISE EXCEPTION 'Choisissez de 1 à 3 équipes';
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(_team_ids) x) <> cardinality(_team_ids) THEN
    RAISE EXCEPTION 'Une équipe ne peut occuper qu''une seule place';
  END IF;

  FOR i IN 1..cardinality(_team_ids) LOOP
    SELECT * INTO _team FROM public.tournament_teams
      WHERE id = _team_ids[i] AND tournament_id = _t.id AND status = 'acceptee';
    IF NOT FOUND THEN RAISE EXCEPTION 'Équipe non acceptée dans ce tournoi'; END IF;
    UPDATE public.tournament_teams SET final_rank = i WHERE id = _team.id;
    _prize := CASE i WHEN 1 THEN _t.prize_first WHEN 2 THEN _t.prize_second ELSE _t.prize_third END;
    _place := CASE i WHEN 1 THEN '1re place' ELSE i || 'e place' END;
    IF _prize > 0 THEN
      INSERT INTO public.transactions (user_id, kind, direction, amount, status, description, reference_id)
      VALUES (_team.captain_id, 'tournoi', 'credit', _prize, 'en_attente',
        'Tournoi « ' || _t.title || ' » · ' || _place || ' · ' || _team.name, _team.id);
      _count := _count + 1;
    END IF;
  END LOOP;

  UPDATE public.tournaments SET status = 'termine', prizes_awarded_at = now() WHERE id = _t.id;
  RETURN _count;
END; $$;

REVOKE EXECUTE ON FUNCTION public.list_member_tournaments() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.register_team(uuid, text, text[]) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.award_tournament_prizes(uuid, uuid[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.list_member_tournaments() TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_team(uuid, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_tournament_prizes(uuid, uuid[]) TO authenticated;