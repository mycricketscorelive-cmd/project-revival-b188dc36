-- Vault 40: the complete database schema in one file, for a fresh Supabase project.
-- Run this first, then supabase/seed-migrated-profiles.sql. MIGRATION.md has the steps.
-- It is the project's migrations in order (drizzle/migrations/0000 to 0003), unchanged.

-- ============================================================================================
-- 1. Profiles, city tables, seats and the server-only functions
-- ============================================================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  avatar integer NOT NULL DEFAULT 0,
  coins integer NOT NULL DEFAULT 1000 CHECK (coins >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (name, avatar, updated_at) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own profile" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Players update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.online_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'over')),
  state jsonb,
  version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX online_tables_city_status_idx ON public.online_tables (city, status, created_at);
GRANT ALL ON public.online_tables TO service_role;
ALTER TABLE public.online_tables ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.online_table_players (
  table_id uuid NOT NULL REFERENCES public.online_tables(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (table_id, user_id)
);
CREATE UNIQUE INDEX online_table_players_one_active_idx ON public.online_table_players (user_id) WHERE active;
CREATE INDEX online_table_players_user_idx ON public.online_table_players (user_id, joined_at DESC);
GRANT SELECT ON public.online_table_players TO authenticated;
GRANT ALL ON public.online_table_players TO service_role;
ALTER TABLE public.online_table_players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read their own seats" ON public.online_table_players FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

-- Seats a player at a waiting table in a city, or opens a new one. Server-only.
CREATE FUNCTION public.join_city_table(p_user uuid, p_city text, p_max integer, p_stale_seconds integer)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_table uuid;
BEGIN
  SELECT table_id INTO v_table FROM public.online_table_players WHERE user_id = p_user AND active;
  IF v_table IS NOT NULL THEN
    RETURN v_table;
  END IF;

  -- Players who stopped checking in while waiting give up their seat.
  DELETE FROM public.online_table_players p
    USING public.online_tables t
    WHERE p.table_id = t.id AND t.city = p_city AND t.status = 'waiting'
      AND p.active AND p.seen_at < now() - make_interval(secs => p_stale_seconds);
  DELETE FROM public.online_tables t
    WHERE t.city = p_city AND t.status = 'waiting'
      AND NOT EXISTS (SELECT 1 FROM public.online_table_players p WHERE p.table_id = t.id);

  SELECT t.id INTO v_table
    FROM public.online_tables t
    WHERE t.city = p_city AND t.status = 'waiting'
      AND (SELECT count(*) FROM public.online_table_players p WHERE p.table_id = t.id AND p.active) < p_max
    ORDER BY t.created_at
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

  IF v_table IS NULL THEN
    INSERT INTO public.online_tables (city) VALUES (p_city) RETURNING id INTO v_table;
  END IF;

  INSERT INTO public.online_table_players (table_id, user_id) VALUES (v_table, p_user);
  UPDATE public.online_tables SET version = version + 1, updated_at = now() WHERE id = v_table;
  RETURN v_table;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_city_table(uuid, text, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_city_table(uuid, text, integer, integer) TO service_role;

-- Saves a table only if nobody else changed it first, and moves coins and frees seats in the same step. Server-only.
CREATE FUNCTION public.save_online_table(p_id uuid, p_version integer, p_status text, p_state jsonb, p_deltas jsonb, p_release uuid[])
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_found boolean;
BEGIN
  UPDATE public.online_tables
    SET status = p_status, state = p_state, version = version + 1, updated_at = now()
    WHERE id = p_id AND version = p_version;
  v_found := FOUND;
  IF NOT v_found THEN
    RETURN false;
  END IF;
  UPDATE public.profiles pr
    SET coins = greatest(0, pr.coins + (d.value)::integer), updated_at = now()
    FROM jsonb_each_text(coalesce(p_deltas, '{}'::jsonb)) d
    WHERE pr.id = (d.key)::uuid;
  UPDATE public.online_table_players
    SET active = false
    WHERE table_id = p_id AND user_id = ANY (coalesce(p_release, '{}'::uuid[]));
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.save_online_table(uuid, integer, text, jsonb, jsonb, uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_online_table(uuid, integer, text, jsonb, jsonb, uuid[]) TO service_role;

-- How many players are seated in each city right now; no names or ids.
CREATE FUNCTION public.city_table_counts()
RETURNS TABLE (city text, players integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.city, count(*)::integer
    FROM public.online_table_players p
    JOIN public.online_tables t ON t.id = p.table_id
    WHERE p.active AND (t.status = 'playing' OR p.seen_at > now() - interval '30 seconds')
    GROUP BY t.city;
$$;
REVOKE EXECUTE ON FUNCTION public.city_table_counts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.city_table_counts() TO authenticated, service_role;

-- ============================================================================================
-- 2. Remove the default table access Supabase gives signed-in and signed-out visitors
-- ============================================================================================
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (name, avatar, updated_at) ON public.profiles TO authenticated;

REVOKE ALL ON public.online_tables FROM anon, authenticated;

REVOKE ALL ON public.online_table_players FROM anon, authenticated;
GRANT SELECT ON public.online_table_players TO authenticated;

-- ============================================================================================
-- 3. Carried-over player data, claimed by email when a player joins
-- ============================================================================================
CREATE TABLE public.migrated_profiles (
  email text PRIMARY KEY CHECK (email = lower(email)),
  name text NOT NULL DEFAULT '',
  avatar integer NOT NULL DEFAULT 0,
  coins integer NOT NULL DEFAULT 1000 CHECK (coins >= 0),
  original_user_id uuid,
  claimed_by uuid,
  claimed_at timestamptz
);
REVOKE ALL ON public.migrated_profiles FROM anon, authenticated;
GRANT ALL ON public.migrated_profiles TO service_role;
ALTER TABLE public.migrated_profiles ENABLE ROW LEVEL SECURITY;

-- Hands an unclaimed carried-over profile to the account that owns its email. Server-only.
CREATE FUNCTION public.claim_migrated_profile(p_user uuid, p_email text)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_row public.migrated_profiles%ROWTYPE;
BEGIN
  IF p_user IS NULL OR p_email IS NULL THEN
    RETURN false;
  END IF;
  SELECT * INTO v_row FROM public.migrated_profiles
    WHERE email = lower(p_email) AND claimed_by IS NULL
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  INSERT INTO public.profiles (id, name, avatar, coins)
    VALUES (p_user, v_row.name, v_row.avatar, v_row.coins)
    ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name, avatar = EXCLUDED.avatar, coins = EXCLUDED.coins, updated_at = now();
  UPDATE public.migrated_profiles SET claimed_by = p_user, claimed_at = now() WHERE email = v_row.email;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_migrated_profile(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_migrated_profile(uuid, text) TO service_role;

-- New account: a confirmed email that matches a carried-over profile starts with it; everyone else gets the default.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    BEGIN
      IF public.claim_migrated_profile(NEW.id, NEW.email) THEN
        RETURN NEW;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- A broken carried-over row must never block a sign-up.
      RAISE WARNING 'claim_migrated_profile failed for new user %: %', NEW.id, SQLERRM;
    END;
  END IF;
  INSERT INTO public.profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

-- Email/password accounts confirm their email after sign-up: the carried-over profile is handed over then.
CREATE FUNCTION public.handle_user_email_confirmed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  BEGIN
    PERFORM public.claim_migrated_profile(NEW.id, NEW.email);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'claim_migrated_profile failed for confirmed user %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_user_email_confirmed() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_email_confirmed AFTER UPDATE ON auth.users
  FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.handle_user_email_confirmed();

-- ============================================================================================
-- 4. Friends tables (invite code and setup) and player faces (character, picture, daily AI portraits)
-- ============================================================================================
ALTER TABLE public.profiles
  ADD COLUMN look jsonb,
  ADD COLUMN photo_path text,
  ADD COLUMN art_day date,
  ADD COLUMN art_count integer NOT NULL DEFAULT 0;
GRANT UPDATE (look) ON public.profiles TO authenticated;

ALTER TABLE public.online_tables
  ADD COLUMN code text,
  ADD COLUMN config jsonb;
CREATE UNIQUE INDEX online_tables_open_code_idx ON public.online_tables (code) WHERE code IS NOT NULL AND status = 'waiting';

-- Opens a friends table for its host. Returns null when the code is taken, so the server can try another. Server-only.
CREATE FUNCTION public.create_friends_table(p_user uuid, p_code text, p_config jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_table uuid;
BEGIN
  SELECT table_id INTO v_table FROM public.online_table_players WHERE user_id = p_user AND active;
  IF v_table IS NOT NULL THEN
    RETURN v_table;
  END IF;

  -- Friends tables nobody has looked at for ten minutes are closed; nothing was charged for them.
  DELETE FROM public.online_tables t
    WHERE t.city = 'friends' AND t.status = 'waiting' AND t.created_at < now() - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM public.online_table_players p
        WHERE p.table_id = t.id AND p.active AND p.seen_at > now() - interval '10 minutes'
      );

  BEGIN
    INSERT INTO public.online_tables (city, code, config) VALUES ('friends', p_code, p_config) RETURNING id INTO v_table;
  EXCEPTION WHEN unique_violation THEN
    RETURN NULL;
  END;
  INSERT INTO public.online_table_players (table_id, user_id) VALUES (v_table, p_user);
  RETURN v_table;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_friends_table(uuid, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_friends_table(uuid, text, jsonb) TO service_role;

-- Seats a player at the friends table with this code. Null: no such table. All zeros: the table is full. Server-only.
CREATE FUNCTION public.join_friends_table(p_user uuid, p_code text, p_stale_seconds integer)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_table uuid;
  v_seats integer;
  v_count integer;
BEGIN
  SELECT table_id INTO v_table FROM public.online_table_players WHERE user_id = p_user AND active;
  IF v_table IS NOT NULL THEN
    RETURN v_table;
  END IF;

  SELECT t.id, coalesce((t.config->>'seats')::integer, 6) INTO v_table, v_seats
    FROM public.online_tables t
    WHERE t.code = p_code AND t.status = 'waiting'
    FOR UPDATE;
  IF v_table IS NULL THEN
    RETURN NULL;
  END IF;

  DELETE FROM public.online_table_players p
    WHERE p.table_id = v_table AND p.active AND p.seen_at < now() - make_interval(secs => p_stale_seconds);
  SELECT count(*) INTO v_count FROM public.online_table_players p WHERE p.table_id = v_table AND p.active;
  IF v_count >= v_seats THEN
    RETURN '00000000-0000-0000-0000-000000000000'::uuid;
  END IF;

  INSERT INTO public.online_table_players (table_id, user_id) VALUES (v_table, p_user);
  UPDATE public.online_tables SET version = version + 1, updated_at = now() WHERE id = v_table;
  RETURN v_table;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_friends_table(uuid, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_friends_table(uuid, text, integer) TO service_role;

-- ============================================================================================
-- 5. The full-length lobby character painted from a player's photo
-- ============================================================================================
ALTER TABLE public.profiles ADD COLUMN figure_path text;

-- ============================================================================================
-- 6. Permanent Player IDs, online status and friendships
-- ============================================================================================
-- A permanent public number for each player: eight digits, never reused, never changed.
CREATE FUNCTION public.new_player_id() RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v text;
BEGIN
  LOOP
    v := (10000000 + floor(random() * 90000000))::bigint::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE player_id = v);
  END LOOP;
  RETURN v;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.new_player_id() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.new_player_id() TO service_role;

ALTER TABLE public.profiles
  ADD COLUMN player_id text,
  ADD COLUMN last_seen_at timestamptz;
UPDATE public.profiles SET player_id = public.new_player_id() WHERE player_id IS NULL;
ALTER TABLE public.profiles ALTER COLUMN player_id SET DEFAULT public.new_player_id();
CREATE UNIQUE INDEX profiles_player_id_idx ON public.profiles (player_id);
CREATE INDEX profiles_name_search_idx ON public.profiles (lower(name) text_pattern_ops);

-- Friend requests and friendships. One row per pair of players, whoever asked first. Server-only.
CREATE TABLE public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> receiver_id)
);
CREATE UNIQUE INDEX friendships_pair_idx ON public.friendships (least(requester_id, receiver_id), greatest(requester_id, receiver_id));
CREATE INDEX friendships_requester_idx ON public.friendships (requester_id, status);
CREATE INDEX friendships_receiver_idx ON public.friendships (receiver_id, status);
REVOKE ALL ON public.friendships FROM anon, authenticated;
GRANT ALL ON public.friendships TO service_role;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
