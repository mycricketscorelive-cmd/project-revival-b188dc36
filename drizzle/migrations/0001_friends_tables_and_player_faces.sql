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