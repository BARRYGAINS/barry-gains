CREATE TYPE public.football_game_status AS ENUM ('attente', 'en_cours', 'termine');

CREATE TABLE public.football_games (
  match_id uuid PRIMARY KEY REFERENCES public.tournament_matches(id) ON DELETE CASCADE,
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  home_user_id uuid NOT NULL,
  away_user_id uuid NOT NULL,
  home_ready boolean NOT NULL DEFAULT false,
  away_ready boolean NOT NULL DEFAULT false,
  home_input jsonb NOT NULL DEFAULT '{"x":0,"y":0,"kick":false}'::jsonb,
  away_input jsonb NOT NULL DEFAULT '{"x":0,"y":0,"kick":false}'::jsonb,
  state jsonb NOT NULL DEFAULT '{"home":{"x":150,"y":180},"away":{"x":450,"y":180},"ball":{"x":300,"y":180,"vx":0,"vy":0},"homeScore":0,"awayScore":0,"remaining":90}'::jsonb,
  status public.football_game_status NOT NULL DEFAULT 'attente',
  version bigint NOT NULL DEFAULT 0,
  started_at timestamptz,
  last_tick_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.football_games TO authenticated;
GRANT ALL ON public.football_games TO service_role;
ALTER TABLE public.football_games ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players and admins read football games" ON public.football_games
  FOR SELECT TO authenticated USING (
    auth.uid() IN (home_user_id, away_user_id) OR public.has_role(auth.uid(), 'admin')
  );
ALTER PUBLICATION supabase_realtime ADD TABLE public.football_games;

CREATE OR REPLACE FUNCTION public.join_football_game(_match_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _m public.tournament_matches%ROWTYPE;
  _home uuid;
  _away uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id;
  IF NOT FOUND OR _m.status <> 'prevu' THEN RAISE EXCEPTION 'Ce match n''est pas disponible'; END IF;
  IF _m.scheduled_at IS NULL THEN RAISE EXCEPTION 'L''organisateur doit programmer la date et l''heure du match'; END IF;
  IF now() < _m.scheduled_at - interval '15 minutes' THEN RAISE EXCEPTION 'Le jeu ouvre 15 minutes avant l''heure du match'; END IF;
  IF now() > _m.scheduled_at + interval '2 hours' THEN RAISE EXCEPTION 'La rencontre est terminée : contactez l''organisateur'; END IF;
  SELECT captain_id INTO _home FROM public.tournament_teams WHERE id = _m.home_team_id AND status = 'acceptee';
  SELECT captain_id INTO _away FROM public.tournament_teams WHERE id = _m.away_team_id AND status = 'acceptee';
  IF _uid NOT IN (_home, _away) THEN RAISE EXCEPTION 'Seuls les deux capitaines peuvent jouer ce match'; END IF;
  INSERT INTO public.football_games (match_id, tournament_id, home_user_id, away_user_id)
  VALUES (_m.id, _m.tournament_id, _home, _away) ON CONFLICT (match_id) DO NOTHING;
  UPDATE public.football_games SET
    home_ready = CASE WHEN _uid = home_user_id THEN true ELSE home_ready END,
    away_ready = CASE WHEN _uid = away_user_id THEN true ELSE away_ready END
    WHERE match_id = _m.id AND status = 'attente';
  UPDATE public.football_games SET status = 'en_cours', started_at = now(), last_tick_at = now()
    WHERE match_id = _m.id AND status = 'attente' AND home_ready AND away_ready;
END; $$;

CREATE OR REPLACE FUNCTION public.set_football_input(_match_id uuid, _x numeric, _y numeric, _kick boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _input jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF _x IS NULL OR _y IS NULL OR _x NOT BETWEEN -1 AND 1 OR _y NOT BETWEEN -1 AND 1 THEN RAISE EXCEPTION 'Commande invalide'; END IF;
  _input := jsonb_build_object('x', _x, 'y', _y, 'kick', COALESCE(_kick, false));
  UPDATE public.football_games SET
    home_input = CASE WHEN _uid = home_user_id THEN _input ELSE home_input END,
    away_input = CASE WHEN _uid = away_user_id THEN _input ELSE away_input END
    WHERE match_id = _match_id AND status = 'en_cours' AND _uid IN (home_user_id, away_user_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'La partie n''est pas en cours'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.advance_football_game_state(
  _match_id uuid, _expected_version bigint, _state jsonb, _status public.football_game_status
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _home_score integer;
  _away_score integer;
BEGIN
  IF _status NOT IN ('en_cours', 'termine') THEN RAISE EXCEPTION 'Statut de partie invalide'; END IF;
  IF jsonb_typeof(_state) <> 'object' THEN RAISE EXCEPTION 'État de partie invalide'; END IF;
  _home_score := (_state->>'homeScore')::integer;
  _away_score := (_state->>'awayScore')::integer;
  IF _home_score NOT BETWEEN 0 AND 99 OR _away_score NOT BETWEEN 0 AND 99 THEN RAISE EXCEPTION 'Score de partie invalide'; END IF;
  UPDATE public.football_games SET
    state = _state, status = _status, version = version + 1, last_tick_at = now(),
    finished_at = CASE WHEN _status = 'termine' THEN now() ELSE finished_at END
    WHERE match_id = _match_id AND version = _expected_version AND status = 'en_cours';
  IF NOT FOUND THEN RETURN false; END IF;
  IF _status = 'termine' THEN
    UPDATE public.tournament_matches SET
      home_score = _home_score, away_score = _away_score, status = 'joue', forfeit_team_id = NULL,
      result_source = 'jeu', result_verified_by = NULL, result_verified_at = now(),
      external_match_id = 'barry-football:' || _match_id::text,
      external_event_id = 'barry-football:' || _match_id::text
      WHERE id = _match_id AND status = 'prevu';
  END IF;
  RETURN true;
END; $$;

REVOKE EXECUTE ON FUNCTION public.join_football_game(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.set_football_input(uuid, numeric, numeric, boolean) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.advance_football_game_state(uuid, bigint, jsonb, public.football_game_status) FROM anon, public, authenticated;
GRANT EXECUTE ON FUNCTION public.join_football_game(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_football_input(uuid, numeric, numeric, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_football_game_state(uuid, bigint, jsonb, public.football_game_status) TO service_role;
