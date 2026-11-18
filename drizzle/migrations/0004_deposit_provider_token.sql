ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS provider_token text;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_provider_token_key
  ON public.transactions (provider_token) WHERE provider_token IS NOT NULL;
REVOKE SELECT (provider_token) ON public.transactions FROM authenticated;