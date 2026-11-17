CREATE TABLE public.survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  survey_id uuid NOT NULL REFERENCES public.surveys(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'array'),
  transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (survey_id, user_id)
);
CREATE INDEX survey_responses_user_idx ON public.survey_responses (user_id, created_at DESC);

GRANT SELECT ON public.survey_responses TO authenticated;
GRANT ALL ON public.survey_responses TO service_role;

ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Voir ses réponses" ON public.survey_responses FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Liste pour le membre : sondages publiés + ses participations (même fermées)
CREATE OR REPLACE FUNCTION public.list_member_surveys()
RETURNS TABLE (
  id uuid,
  title text,
  reward_gnf bigint,
  estimated_minutes integer,
  max_participants integer,
  status public.survey_status,
  questions jsonb,
  created_at timestamptz,
  responses_count bigint,
  my_response_at timestamptz,
  my_status public.transaction_status
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.title, s.reward_gnf, s.estimated_minutes, s.max_participants, s.status,
         CASE WHEN s.status = 'publie' THEN s.questions ELSE '[]'::jsonb END,
         s.created_at,
         (SELECT count(*) FROM public.survey_responses r WHERE r.survey_id = s.id)::bigint,
         mine.created_at,
         t.status
  FROM public.surveys s
  LEFT JOIN public.survey_responses mine ON mine.survey_id = s.id AND mine.user_id = auth.uid()
  LEFT JOIN public.transactions t ON t.id = mine.transaction_id
  WHERE auth.uid() IS NOT NULL AND (s.status = 'publie' OR mine.id IS NOT NULL)
  ORDER BY s.created_at DESC
$$;

-- Envoi des réponses : vérifie tout côté serveur et crée le gain en attente
CREATE OR REPLACE FUNCTION public.submit_survey_response(_survey_id uuid, _answers jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _s public.surveys%ROWTYPE;
  _q jsonb;
  _a jsonb;
  _type text;
  _required boolean;
  _opts jsonb;
  _i integer;
  _n integer;
  _count bigint;
  _response_id uuid;
  _tx_id uuid;
  _el jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;

  SELECT * INTO _s FROM public.surveys WHERE surveys.id = _survey_id FOR UPDATE;
  IF NOT FOUND OR _s.status <> 'publie' THEN RAISE EXCEPTION 'Ce sondage n''est plus disponible'; END IF;

  IF EXISTS (SELECT 1 FROM public.survey_responses WHERE survey_id = _survey_id AND user_id = _uid) THEN
    RAISE EXCEPTION 'Vous avez déjà répondu à ce sondage';
  END IF;

  SELECT count(*) INTO _count FROM public.survey_responses WHERE survey_id = _survey_id;
  IF _s.max_participants IS NOT NULL AND _count >= _s.max_participants THEN
    RAISE EXCEPTION 'Toutes les places de ce sondage sont prises';
  END IF;

  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'array' THEN RAISE EXCEPTION 'Réponses invalides'; END IF;
  _n := jsonb_array_length(_s.questions);
  IF jsonb_array_length(_answers) <> _n THEN RAISE EXCEPTION 'Réponses incomplètes'; END IF;

  FOR _i IN 0 .. _n - 1 LOOP
    _q := _s.questions -> _i;
    _a := _answers -> _i;
    _type := _q ->> 'type';
    _required := COALESCE((_q ->> 'required')::boolean, true);
    _opts := COALESCE(_q -> 'options', '[]'::jsonb);

    IF _a IS NULL OR jsonb_typeof(_a) = 'null'
       OR (jsonb_typeof(_a) = 'string' AND btrim(_a #>> '{}') = '')
       OR (jsonb_typeof(_a) = 'array' AND jsonb_array_length(_a) = 0) THEN
      IF _required THEN RAISE EXCEPTION 'Répondez à la question %', _i + 1; END IF;
      CONTINUE;
    END IF;

    IF _type = 'choix_unique' THEN
      IF jsonb_typeof(_a) <> 'string' OR NOT (_opts @> jsonb_build_array(_a)) THEN
        RAISE EXCEPTION 'Choix invalide à la question %', _i + 1;
      END IF;
    ELSIF _type = 'choix_multiple' THEN
      IF jsonb_typeof(_a) <> 'array' THEN RAISE EXCEPTION 'Choix invalide à la question %', _i + 1; END IF;
      FOR _el IN SELECT value FROM jsonb_array_elements(_a) LOOP
        IF jsonb_typeof(_el) <> 'string' OR NOT (_opts @> jsonb_build_array(_el)) THEN
          RAISE EXCEPTION 'Choix invalide à la question %', _i + 1;
        END IF;
      END LOOP;
    ELSIF _type = 'echelle' THEN
      IF jsonb_typeof(_a) <> 'number' OR (_a #>> '{}')::numeric NOT IN (1, 2, 3, 4, 5) THEN
        RAISE EXCEPTION 'Note invalide à la question %', _i + 1;
      END IF;
    ELSE
      IF jsonb_typeof(_a) <> 'string' OR char_length(_a #>> '{}') > 1000 THEN
        RAISE EXCEPTION 'Réponse invalide à la question %', _i + 1;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.survey_responses (survey_id, user_id, answers)
  VALUES (_survey_id, _uid, _answers)
  RETURNING survey_responses.id INTO _response_id;

  IF _s.reward_gnf > 0 THEN
    INSERT INTO public.transactions (user_id, kind, direction, amount, status, description, reference_id)
    VALUES (_uid, 'sondage', 'credit', _s.reward_gnf, 'en_attente', _s.title, _response_id)
    RETURNING transactions.id INTO _tx_id;
    UPDATE public.survey_responses SET transaction_id = _tx_id WHERE survey_responses.id = _response_id;
  END IF;

  RETURN _response_id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.list_member_surveys() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.submit_survey_response(uuid, jsonb) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.list_member_surveys() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_survey_response(uuid, jsonb) TO authenticated;