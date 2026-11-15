-- Roles
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
CREATE TYPE public.transaction_kind AS ENUM ('sondage', 'video', 'tournoi', 'vente', 'achat', 'retrait', 'ajustement');
CREATE TYPE public.transaction_direction AS ENUM ('credit', 'debit');
CREATE TYPE public.transaction_status AS ENUM ('en_attente', 'valide', 'rejete');
CREATE TYPE public.payout_method AS ENUM ('orange_money', 'mtn_momo', 'autre_momo', 'carte_bancaire');

-- Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  city text,
  country text NOT NULL DEFAULT 'Guinée',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- User roles
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "Voir ses rôles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Voir son profil" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Créer son profil" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY "Modifier son profil" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Transactions ledger
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind public.transaction_kind NOT NULL,
  direction public.transaction_direction NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  status public.transaction_status NOT NULL DEFAULT 'en_attente',
  description text NOT NULL DEFAULT '',
  payout_method public.payout_method,
  payout_account text,
  reference_id uuid,
  admin_note text,
  validated_at timestamptz,
  validated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transactions_user_created_idx ON public.transactions (user_id, created_at DESC);
CREATE INDEX transactions_status_idx ON public.transactions (status);
GRANT SELECT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Voir ses transactions" ON public.transactions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- New user: profile + default role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, city)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'city'
  ) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Wallet summary (validated money only)
CREATE OR REPLACE FUNCTION public.get_wallet_summary()
RETURNS TABLE (available bigint, pending_gains bigint, total_earned bigint, total_withdrawn bigint, pending_withdrawals bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    COALESCE(SUM(amount) FILTER (WHERE direction = 'credit' AND status = 'valide'), 0)::bigint
      - COALESCE(SUM(amount) FILTER (WHERE direction = 'debit' AND status IN ('valide', 'en_attente')), 0)::bigint AS available,
    COALESCE(SUM(amount) FILTER (WHERE direction = 'credit' AND status = 'en_attente'), 0)::bigint AS pending_gains,
    COALESCE(SUM(amount) FILTER (WHERE direction = 'credit' AND status = 'valide'), 0)::bigint AS total_earned,
    COALESCE(SUM(amount) FILTER (WHERE kind = 'retrait' AND status = 'valide'), 0)::bigint AS total_withdrawn,
    COALESCE(SUM(amount) FILTER (WHERE kind = 'retrait' AND status = 'en_attente'), 0)::bigint AS pending_withdrawals
  FROM public.transactions
  WHERE user_id = auth.uid()
$$;

-- Withdrawal request (minimum 10 000 GNF, never above available balance)
CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount bigint, _method public.payout_method, _account text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _available bigint;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF _amount IS NULL OR _amount < 10000 THEN RAISE EXCEPTION 'Le montant minimum de retrait est de 10 000 GNF'; END IF;
  IF _account IS NULL OR length(trim(_account)) < 6 THEN RAISE EXCEPTION 'Numéro ou compte de paiement invalide'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_uid::text));

  SELECT
    COALESCE(SUM(amount) FILTER (WHERE direction = 'credit' AND status = 'valide'), 0)
    - COALESCE(SUM(amount) FILTER (WHERE direction = 'debit' AND status IN ('valide', 'en_attente')), 0)
  INTO _available FROM public.transactions WHERE user_id = _uid;

  IF _amount > _available THEN RAISE EXCEPTION 'Solde disponible insuffisant'; END IF;

  INSERT INTO public.transactions (user_id, kind, direction, amount, status, description, payout_method, payout_account)
  VALUES (_uid, 'retrait', 'debit', _amount, 'en_attente', 'Demande de retrait', _method, trim(_account))
  RETURNING id INTO _id;
  RETURN _id;
END; $$;

-- Admin: validate / reject a pending transaction
CREATE OR REPLACE FUNCTION public.admin_set_transaction_status(_id uuid, _status public.transaction_status, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  IF _status = 'en_attente' THEN RAISE EXCEPTION 'Statut invalide'; END IF;
  UPDATE public.transactions
    SET status = _status, admin_note = _note, validated_at = now(), validated_by = auth.uid()
    WHERE id = _id AND status = 'en_attente';
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable ou déjà traitée'; END IF;
END; $$;

-- Admin: overview stats
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS TABLE (users_count bigint, pending_count bigint, pending_withdrawals_amount bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  RETURN QUERY SELECT
    (SELECT count(*) FROM public.profiles)::bigint,
    (SELECT count(*) FROM public.transactions WHERE status = 'en_attente')::bigint,
    (SELECT COALESCE(SUM(amount), 0) FROM public.transactions WHERE status = 'en_attente' AND kind = 'retrait')::bigint;
END; $$;

REVOKE EXECUTE ON FUNCTION public.get_wallet_summary() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.request_withdrawal(bigint, public.payout_method, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.admin_set_transaction_status(uuid, public.transaction_status, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.admin_overview() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_wallet_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(bigint, public.payout_method, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_transaction_status(uuid, public.transaction_status, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;