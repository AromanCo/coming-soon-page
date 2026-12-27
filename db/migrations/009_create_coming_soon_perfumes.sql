BEGIN;

-- One perfume that a visitor made on the coming-soon site. A phone number has
-- one current perfume: its most recently saved row. Earlier rows are kept until
-- launch, because numbers are not verified here and a mistyped number must not
-- erase the perfume of its real owner.
CREATE TABLE IF NOT EXISTS coming_soon_perfumes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_id BIGINT NOT NULL
    REFERENCES waitlist_subscriptions (id) ON DELETE CASCADE,
  code VARCHAR(9) NOT NULL UNIQUE,
  edit_token_hash CHAR(64) NOT NULL,
  name VARCHAR(14) NOT NULL,
  top_note VARCHAR(40) NOT NULL,
  heart_note VARCHAR(40) NOT NULL,
  base_note VARCHAR(40) NOT NULL,
  top_amount VARCHAR(4) NOT NULL,
  heart_amount VARCHAR(4) NOT NULL,
  base_amount VARCHAR(4) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coming_soon_perfume_code_format
    CHECK (code ~ '^ARM-[2-9A-HJKMNP-TV-Z]{5}$'),
  CONSTRAINT coming_soon_perfume_token_format
    CHECK (edit_token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT coming_soon_perfume_name_present
    CHECK (name = BTRIM(name) AND name <> ''),
  CONSTRAINT coming_soon_perfume_note_format
    CHECK (
      top_note ~ '^[a-z]+(-[a-z]+)*$'
      AND heart_note ~ '^[a-z]+(-[a-z]+)*$'
      AND base_note ~ '^[a-z]+(-[a-z]+)*$'
    ),
  CONSTRAINT coming_soon_perfume_amount_known
    CHECK (
      top_amount IN ('low', 'mid', 'high')
      AND heart_amount IN ('low', 'mid', 'high')
      AND base_amount IN ('low', 'mid', 'high')
    )
);

CREATE INDEX IF NOT EXISTS coming_soon_perfumes_current_idx
  ON coming_soon_perfumes (subscription_id, saved_at DESC);

-- Totals per day. No visitor, network or perfume identifier is stored.
CREATE TABLE IF NOT EXISTS coming_soon_daily_counts (
  day DATE NOT NULL,
  event VARCHAR(24) NOT NULL,
  total BIGINT NOT NULL DEFAULT 0 CHECK (total >= 0),
  PRIMARY KEY (day, event),
  CONSTRAINT coming_soon_event_known
    CHECK (event IN (
      'quiz_start', 'quiz_finish', 'make_start', 'perfume_save',
      'card_download', 'card_share', 'friend_view'
    ))
);

REVOKE ALL ON TABLE coming_soon_perfumes FROM PUBLIC;
REVOKE ALL ON TABLE coming_soon_daily_counts FROM PUBLIC;

-- The website reaches these tables only through the functions below, so the
-- runtime role never needs table privileges.

CREATE OR REPLACE FUNCTION public.aroman_count_attempt(p_key TEXT)
RETURNS INTEGER
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  INSERT INTO public.waitlist_rate_limits AS current (ip_hash, window_start, attempt_count)
  VALUES (
    p_key,
    TO_TIMESTAMP(FLOOR(EXTRACT(EPOCH FROM CLOCK_TIMESTAMP()) / 600) * 600),
    1
  )
  ON CONFLICT (ip_hash, window_start)
  DO UPDATE SET attempt_count = current.attempt_count + 1
  RETURNING attempt_count;
$$;

CREATE OR REPLACE FUNCTION public.aroman_count_event(p_event TEXT)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  INSERT INTO public.coming_soon_daily_counts AS current (day, event, total)
  VALUES ((NOW() AT TIME ZONE 'Asia/Tehran')::DATE, p_event, 1)
  ON CONFLICT (day, event) DO UPDATE SET total = current.total + 1;
$$;

-- Returns FALSE only when the code is already taken; the caller picks another.
CREATE OR REPLACE FUNCTION public.aroman_save_perfume(
  p_phone_e164 TEXT,
  p_ip_hash TEXT,
  p_user_agent TEXT,
  p_code TEXT,
  p_edit_token_hash TEXT,
  p_name TEXT,
  p_top_note TEXT,
  p_heart_note TEXT,
  p_base_note TEXT,
  p_top_amount TEXT,
  p_heart_amount TEXT,
  p_base_amount TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_subscription_id BIGINT;
BEGIN
  INSERT INTO public.waitlist_subscriptions (
    phone_e164, marketing_consent, consented_at, ip_hash, user_agent, source
  )
  VALUES (p_phone_e164, TRUE, NOW(), p_ip_hash, p_user_agent, 'coming-soon')
  ON CONFLICT (phone_e164) WHERE phone_e164 IS NOT NULL DO NOTHING;

  SELECT id INTO STRICT v_subscription_id
  FROM public.waitlist_subscriptions
  WHERE phone_e164 = p_phone_e164;

  INSERT INTO public.coming_soon_perfumes (
    subscription_id, code, edit_token_hash, name,
    top_note, heart_note, base_note, top_amount, heart_amount, base_amount
  )
  VALUES (
    v_subscription_id, p_code, p_edit_token_hash, p_name,
    p_top_note, p_heart_note, p_base_note, p_top_amount, p_heart_amount, p_base_amount
  )
  ON CONFLICT (code) DO NOTHING;

  RETURN FOUND;
END;
$$;

-- Only the browser that saved the perfume holds the token that matches.
CREATE OR REPLACE FUNCTION public.aroman_update_perfume(
  p_code TEXT,
  p_edit_token_hash TEXT,
  p_name TEXT,
  p_top_note TEXT,
  p_heart_note TEXT,
  p_base_note TEXT,
  p_top_amount TEXT,
  p_heart_amount TEXT,
  p_base_amount TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.coming_soon_perfumes
  SET name = p_name,
      top_note = p_top_note,
      heart_note = p_heart_note,
      base_note = p_base_note,
      top_amount = p_top_amount,
      heart_amount = p_heart_amount,
      base_amount = p_base_amount,
      saved_at = NOW()
  WHERE code = p_code AND edit_token_hash = p_edit_token_hash;

  RETURN FOUND;
END;
$$;

-- What a shared card shows. Never the phone number or any date.
CREATE OR REPLACE FUNCTION public.aroman_read_perfume(p_code TEXT)
RETURNS TABLE (
  name TEXT,
  top_note TEXT,
  heart_note TEXT,
  base_note TEXT,
  top_amount TEXT,
  heart_amount TEXT,
  base_amount TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT perfume.name, perfume.top_note, perfume.heart_note, perfume.base_note,
    perfume.top_amount, perfume.heart_amount, perfume.base_amount
  FROM public.coming_soon_perfumes AS perfume
  WHERE perfume.code = p_code;
$$;

REVOKE ALL ON FUNCTION public.aroman_count_attempt(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_count_event(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_save_perfume(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_update_perfume(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aroman_read_perfume(TEXT) FROM PUBLIC;

COMMIT;
