# Moving Vault 40

Vault 40 is a TanStack Start server (`src/`) with a Supabase database, and an Expo phone app (`expo/`). This file
explains how to run it outside the Lovable project it was built in, and how every player keeps their name, seat
colour and coins.

## How players keep their data

Passwords and sign-in sessions cannot be moved between projects. Player data is moved by email instead:

1. `supabase/seed-migrated-profiles.sql` loads each player's email, name, seat colour and coins into
   `public.migrated_profiles`. Nobody can read that table through the API; only the server and the sign-up
   triggers can.
2. When someone creates an account in the new project (email and password, or Google) and **their email is
   confirmed**, the database gives them the matching row: their profile starts with the old name, seat colour and
   coins, and the row is marked `claimed_by` / `claimed_at`. Everyone else starts with 1,000 coins.
   - Google accounts arrive with a confirmed email, so they are restored at sign-up.
   - Email and password accounts are restored the moment they open the confirmation link.
3. Each row can be claimed once.

Keep **Confirm email** switched on in the new project's sign-in settings. With it off, anyone could sign up with
another player's address and take their coins.

### Refreshing the backup

The committed seed file has no rows: the database had no players when it was written. Right before you move, export
again. Inside Lovable, ask Lovable to "refresh supabase/seed-migrated-profiles.sql from the live database". On your
own Supabase project, run this in the SQL editor and save the output as the seed file:

```sql
SELECT format(
  'INSERT INTO public.migrated_profiles (email, name, avatar, coins, original_user_id) VALUES (%L, %L, %s, %s, %L) '
  || 'ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, avatar = EXCLUDED.avatar, coins = EXCLUDED.coins;',
  lower(u.email), p.name, p.avatar, p.coins, u.id)
FROM auth.users u JOIN public.profiles p ON p.id = u.id
WHERE u.email IS NOT NULL
ORDER BY u.created_at;
```

A refreshed seed file contains your players' email addresses. Do not commit it to a public repository.

## Path A: self-hosting (your own Supabase, Vite/Nitro, Expo EAS)

### 1. Database

1. Create a Supabase project.
2. In the SQL editor run `supabase/portable-schema.sql`, then `supabase/seed-migrated-profiles.sql`.
   Then, under Storage, create a private bucket named `avatars` (4 MB limit, JPEG/PNG/WebP): players' pictures are kept there, and only the server reads or writes it.
3. Authentication → Sign In / Providers: enable Email (keep Confirm email on) and Google.

### 2. Google sign-in

1. In Google Cloud Console create one OAuth client of type **Web application** with the Authorized redirect URI
   `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Enter its client ID and secret on the Google provider in Supabase.
3. Authentication → URL Configuration → Redirect URLs: add `<scheme>://oauth-callback`, where `<scheme>` is
   `expo.scheme` in `expo/app.json` (change the scheme to your own name first if you like).

The phone app's Google flow is `expo/lib/oauth.ts`. It uses Supabase's own OAuth flow whenever
`EXPO_PUBLIC_API_URL` is set. It works in device and store builds, not in a browser tab or Expo Go.

### 3. Server (`src/`)

1. Replace the build config: delete `vite.config.ts`, rename `vite.config.standard.ts` to `vite.config.ts`, and
   remove `@lovable.dev/vite-tanstack-config` from `package.json`.
2. Set these variables on your host (and in `.env` for local work):

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | the project's publishable (anon) key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the project's service role key; server only, never in the phone app |
   | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | the same URL and publishable key |
   | `AI_API_KEY` | key for an OpenAI-compatible API (the rules helper) |
   | `AI_MODEL` | model name; required with `AI_API_KEY` |
   | `AI_BASE_URL` | optional, default `https://api.openai.com/v1` |
   | `LOVABLE_API_KEY` | only inside Lovable: the AI portrait in the avatar workshop (`src/lib/faces.server.ts`) calls the Lovable AI Gateway through `@lovable.dev/ai-gateway`. Outside Lovable, replace the `editImage` call there with your image provider's edit API, or hide the portrait button |
   | `AI_API_STYLE` | optional: `responses` (default, `/responses`) or `chat` (`/chat/completions`) |
   | `AI_REASONING_EFFORT` | optional, sent only on the `responses` style |

3. `bun install`, then `bun run build`. Nitro builds for the host it detects, or a Node server; set
   `NITRO_PRESET` to pin one (`cloudflare-module` is what Lovable uses).

### 4. Phone app (`expo/`)

Set these in `expo/.env` or as EAS environment variables, then build with EAS:

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | your server's address, e.g. `https://api.example.com` |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |
| `EXPO_PUBLIC_BUILD_KIND` | optional label sent with each request (`store`, `device`, ...) |

`expo/metro.config.js` copies `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_BUILD_KIND` onto the
`EXPO_PUBLIC_LOVABLE_*` names that the generated client files read, so those files need no edits.

### 5. Optional clean-up after the export

These files are written by Lovable and are rewritten while the project lives there, so they are still in the
repository. Outside Lovable you can remove them:

- `src/integrations/lovable/`, `src/integrations/supabase/cron-auth.ts`,
  `src/integrations/supabase/auth-middleware.ts` (nothing imports them), then `@lovable.dev/cloud-auth-js` from
  the root `package.json`.
- `expo/integrations/lovable/`, the three lines marked `LOVABLE` in `expo/lib/oauth.ts`, then
  `@lovable.dev/cloud-auth-js` from `expo/package.json`.
- The "Connect Supabase in Lovable Cloud" hints inside `src/integrations/supabase/*`, `src/lib/api-route.ts` and
  `expo/integrations/supabase/client.ts` are only error text for missing variables.
- `expo/components/lovable-*` and `src/lib/lovable-error-reporting.ts` report errors to the Lovable editor and do
  nothing elsewhere.

## Path B: a new Lovable account

1. Import the repository into a new Lovable project and let Lovable enable Lovable Cloud.
2. Ask Lovable to apply `supabase/portable-schema.sql` as the database schema, then to load
   `supabase/seed-migrated-profiles.sql`. (If the import already applied the files under `drizzle/migrations/`,
   the schema is in place and only the seed is needed.)
3. Ask Lovable to turn on email and Google sign-in. Keep email confirmation on.
4. The rules helper works with no setup through the project's `LOVABLE_API_KEY`. To use your own provider instead,
   add `AI_API_KEY` and `AI_MODEL` (and optionally `AI_BASE_URL`) as secrets.
5. Leave `EXPO_PUBLIC_API_URL` unset: the phone app then uses Lovable's managed Google sign-in and the address
   Lovable provides.
6. Publish the project before making store builds.

Returning players sign up with the email they used before (or the same Google account). Once that email is
confirmed they see their old name, seat colour and coins.

## Phones that already have the app

An installed build keeps calling the server it was built for. Players reach the new home only through a new build
of the app, so ship an update before switching the old project off.
