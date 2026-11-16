CREATE TYPE public.survey_status AS ENUM ('brouillon', 'publie', 'ferme');

CREATE TABLE public.surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 150),
  brief text NOT NULL DEFAULT '',
  audience text NOT NULL DEFAULT '',
  reward_gnf bigint NOT NULL CHECK (reward_gnf >= 0),
  estimated_minutes integer NOT NULL DEFAULT 5 CHECK (estimated_minutes BETWEEN 1 AND 120),
  max_participants integer CHECK (max_participants IS NULL OR max_participants > 0),
  questions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(questions) = 'array'),
  validation_criteria jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(validation_criteria) = 'array'),
  status public.survey_status NOT NULL DEFAULT 'brouillon',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.surveys TO authenticated;
GRANT ALL ON public.surveys TO service_role;

ALTER TABLE public.surveys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage surveys" ON public.surveys
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Members read published surveys" ON public.surveys
  FOR SELECT TO authenticated
  USING (status = 'publie');

CREATE TRIGGER surveys_touch BEFORE UPDATE ON public.surveys
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX surveys_status_created_idx ON public.surveys (status, created_at DESC);