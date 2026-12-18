-- Vault 40: backup of every player's email, name, seat colour and coins, for moving to another project.
-- Run it after supabase/portable-schema.sql. Each player gets these values back when they create an account
-- with the same email in the new project and that email is confirmed.
--
-- Exported 2026-12-18 from the live database: it held no accounts and no profiles, so there are no rows yet.
-- Refresh this file right before you move, once real players exist (MIGRATION.md, "Refreshing the backup").
-- It will then contain players' email addresses: keep it out of any public copy of the repository.
--
-- Row format:
-- INSERT INTO public.migrated_profiles (email, name, avatar, coins, original_user_id) VALUES
--   ('player@example.com', 'Name', 0, 1000, '00000000-0000-0000-0000-000000000000')
-- ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, avatar = EXCLUDED.avatar, coins = EXCLUDED.coins;

SELECT 'no players to restore yet' AS seed_migrated_profiles;
