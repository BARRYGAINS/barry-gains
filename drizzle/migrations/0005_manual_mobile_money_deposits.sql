CREATE TABLE public.payment_numbers (
  method public.payout_method PRIMARY KEY CHECK (method IN ('orange_money', 'mtn_momo')),
  phone text NOT NULL CHECK (phone ~ '^\+?[0-9]{8,15}$'),
  holder_name text NOT NULL CHECK (char_length(btrim(holder_name)) BETWEEN 2 AND 80),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_numbers TO authenticated;
GRANT ALL ON public.payment_numbers TO service_role;

ALTER TABLE public.payment_numbers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read payment numbers" ON public.payment_numbers
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert payment numbers" ON public.payment_numbers
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update payment numbers" ON public.payment_numbers
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete payment numbers" ON public.payment_numbers
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER payment_numbers_touch_updated_at
  BEFORE UPDATE ON public.payment_numbers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.declare_manual_deposit(_amount bigint, _method public.payout_method, _sender text, _reference text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _phone text := regexp_replace(COALESCE(_sender, ''), '[\s.-]', '', 'g');
  _ref text := upper(regexp_replace(COALESCE(_reference, ''), '\s', '', 'g'));
  _key text;
  _pending int;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF _method NOT IN ('orange_money', 'mtn_momo') THEN RAISE EXCEPTION 'Choisissez Orange Money ou MTN Mobile Money'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payment_numbers WHERE method = _method) THEN
    RAISE EXCEPTION 'Les recharges par cet opérateur ne sont pas encore ouvertes';
  END IF;
  IF _amount IS NULL OR _amount < 1000 THEN RAISE EXCEPTION 'Le montant minimum de recharge est de 1 000 GNF'; END IF;
  IF _amount > 5000000 THEN RAISE EXCEPTION 'Le montant maximum de recharge est de 5 000 000 GNF'; END IF;
  IF _phone !~ '^\+?[0-9]{8,15}$' THEN RAISE EXCEPTION 'Numéro Mobile Money invalide'; END IF;
  IF _ref !~ '^[A-Z0-9.\-]{4,40}$' THEN RAISE EXCEPTION 'ID de transaction invalide : recopiez-le depuis le SMS de confirmation'; END IF;

  _key := 'manuel:' || _method::text || ':' || _ref;
  PERFORM pg_advisory_xact_lock(hashtext(_key));
  IF EXISTS (SELECT 1 FROM public.transactions WHERE provider_reference = _key) THEN
    RAISE EXCEPTION 'Cet ID de transaction a déjà été déclaré';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_uid::text));
  SELECT count(*) INTO _pending FROM public.transactions
    WHERE user_id = _uid AND kind::text = 'depot' AND status = 'en_attente';
  IF _pending >= 3 THEN RAISE EXCEPTION 'Vous avez déjà 3 recharges en attente. Patientez leur vérification.'; END IF;

  INSERT INTO public.transactions (user_id, kind, direction, amount, status, description, payout_method, payout_account, provider_reference)
  VALUES (_uid, 'depot'::text::public.transaction_kind, 'credit', _amount, 'en_attente',
    'Recharge ' || CASE WHEN _method = 'orange_money' THEN 'Orange Money' ELSE 'MTN Mobile Money' END || ' · ID ' || _ref,
    _method, _phone, _key)
  RETURNING id INTO _id;
  RETURN _id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.declare_manual_deposit(bigint, public.payout_method, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.declare_manual_deposit(bigint, public.payout_method, text, text) TO authenticated;