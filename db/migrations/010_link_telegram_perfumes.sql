BEGIN;

-- Which perfume a Telegram account kept inside the Mini App, so the bot can show
-- it, stop reminding, and tell its owner when AROMAN opens. An account has one:
-- the last it kept. The name and the username of the account are never stored.
CREATE TABLE IF NOT EXISTS coming_soon_telegram_perfumes (
  telegram_user_id BIGINT PRIMARY KEY CHECK (telegram_user_id > 0),
  perfume_id BIGINT NOT NULL
    REFERENCES coming_soon_perfumes (id) ON DELETE CASCADE,
  -- The number came from Telegram itself, so it really belongs to this account.
  phone_confirmed BOOLEAN NOT NULL,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS coming_soon_telegram_perfumes_perfume_idx
  ON coming_soon_telegram_perfumes (perfume_id);

REVOKE ALL ON TABLE coming_soon_telegram_perfumes FROM PUBLIC;

-- The website reaches the table only through these functions.

CREATE OR REPLACE FUNCTION public.aroman_link_telegram(
  p_telegram_user_id BIGINT,
  p_code TEXT,
  p_phone_confirmed BOOLEAN
)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  INSERT INTO public.coming_soon_telegram_perfumes AS current
    (telegram_user_id, perfume_id, phone_confirmed)
  SELECT p_telegram_user_id, perfume.id, p_phone_confirmed
  FROM public.coming_soon_perfumes AS perfume
  WHERE perfume.code = p_code
  ON CONFLICT (telegram_user_id) DO UPDATE
    SET perfume_id = EXCLUDED.perfume_id,
        phone_confirmed = EXCLUDED.phone_confirmed,
        linked_at = NOW();
$$;

-- What the bot may know about a perfume. Never the phone number.
CREATE OR REPLACE FUNCTION public.aroman_telegram_perfumes(p_telegram_user_ids BIGINT[])
RETURNS TABLE (
  telegram_user_id BIGINT,
  code TEXT,
  name TEXT,
  top_note TEXT,
  heart_note TEXT,
  base_note TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT link.telegram_user_id, perfume.code, perfume.name,
    perfume.top_note, perfume.heart_note, perfume.base_note
  FROM public.coming_soon_telegram_perfumes AS link
  JOIN public.coming_soon_perfumes AS perfume ON perfume.id = link.perfume_id
  WHERE link.telegram_user_id = ANY (p_telegram_user_ids);
$$;

-- The perfume itself stays with its phone number.
CREATE OR REPLACE FUNCTION public.aroman_forget_telegram(p_telegram_user_id BIGINT)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  DELETE FROM public.coming_soon_telegram_perfumes
  WHERE telegram_user_id = p_telegram_user_id;
$$;

REVOKE ALL ON FUNCTION public.aroman_link_telegram(BIGINT, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_telegram_perfumes(BIGINT[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_forget_telegram(BIGINT) FROM PUBLIC;

COMMIT;
