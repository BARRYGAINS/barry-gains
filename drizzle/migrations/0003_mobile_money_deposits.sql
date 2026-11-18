ALTER TYPE public.transaction_kind ADD VALUE IF NOT EXISTS 'depot';

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS provider_reference text;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_provider_reference_key
  ON public.transactions (provider_reference) WHERE provider_reference IS NOT NULL;

DROP FUNCTION IF EXISTS public.get_wallet_summary();
CREATE FUNCTION public.get_wallet_summary()
RETURNS TABLE (
  available bigint,
  pending_gains bigint,
  total_earned bigint,
  total_withdrawn bigint,
  pending_withdrawals bigint,
  total_deposited bigint,
  pending_deposits bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY SELECT
    (COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'credit' AND t.status = 'valide'), 0)
      - COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'debit' AND t.status IN ('valide', 'en_attente')), 0))::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'credit' AND t.status = 'en_attente' AND t.kind::text <> 'depot'), 0)::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'credit' AND t.status = 'valide' AND t.kind::text <> 'depot'), 0)::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'retrait' AND t.status = 'valide'), 0)::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'retrait' AND t.status = 'en_attente'), 0)::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.kind::text = 'depot' AND t.status = 'valide'), 0)::bigint,
    COALESCE(SUM(t.amount) FILTER (WHERE t.kind::text = 'depot' AND t.status = 'en_attente'), 0)::bigint
  FROM public.transactions t
  WHERE t.user_id = auth.uid();
END; $$;

CREATE OR REPLACE FUNCTION public.start_deposit(_amount bigint, _method public.payout_method, _account text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _phone text := regexp_replace(COALESCE(_account, ''), '[\s.-]', '', 'g');
  _pending int;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF _method NOT IN ('orange_money', 'mtn_momo') THEN RAISE EXCEPTION 'Choisissez Orange Money ou MTN Mobile Money'; END IF;
  IF _amount IS NULL OR _amount < 1000 THEN RAISE EXCEPTION 'Le montant minimum de recharge est de 1 000 GNF'; END IF;
  IF _amount > 5000000 THEN RAISE EXCEPTION 'Le montant maximum de recharge est de 5 000 000 GNF'; END IF;
  IF _phone !~ '^\+?[0-9]{8,15}$' THEN RAISE EXCEPTION 'Numéro Mobile Money invalide'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_uid::text));
  SELECT count(*) INTO _pending FROM public.transactions
    WHERE user_id = _uid AND kind::text = 'depot' AND status = 'en_attente';
  IF _pending >= 3 THEN RAISE EXCEPTION 'Vous avez déjà 3 recharges en attente. Patientez leur confirmation.'; END IF;

  INSERT INTO public.transactions (user_id, kind, direction, amount, status, description, payout_method, payout_account)
  VALUES (_uid, 'depot'::text::public.transaction_kind, 'credit', _amount, 'en_attente', 'Recharge Mobile Money', _method, _phone)
  RETURNING id INTO _id;
  RETURN _id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.get_wallet_summary() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.start_deposit(bigint, public.payout_method, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_wallet_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_deposit(bigint, public.payout_method, text) TO authenticated;