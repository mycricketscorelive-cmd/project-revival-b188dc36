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