<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
- City tables are server-authoritative: `src/lib/online-tables.server.ts` is the only reader and writer of `online_tables` (hidden tiles and deck), through the admin client with a user id the route verified, and returns each seat only its own view; online coins change only in the `save_online_table` database function. Why: a player must never be able to read another seat's tiles or set their own balance.
- Online table flow is pure functions in `expo/lib/game/online.ts` and city settings in `expo/lib/game/cities.ts`, imported by the server by relative path and tested by `bun test`; code under `expo/lib/game/` and `expo/lib/name.ts` must also pass the root's stricter typecheck. Why: one copy of the rules for phone and server.
- The phone polls its table once a second through the generated client and sends moves as operations; tables advance lazily on each call from timestamps, with a version check on save. Why: no long-running server process is available.
- The phone's saved state (`expo/lib/store.ts`) is kept per signed-in account and reset on sign-out; table sounds are synthesized in `expo/lib/sound.ts` through `react-native-audio-api` behind the optional-module check, with no audio files. Why: one player's name or settings must never show for the next, and sound must not crash a build without the module.
- `expo/components/game/TableView.tsx` draws both practice and city tables from a `Match` with the player in seat 0. Why: one table UI.
- The rules helper (`askRules`) answers from the brief in `src/lib/rules-guide.server.ts`, which is built from the engine's constants, with a plain streaming `fetch` to an OpenAI-compatible API chosen by `AI_*` variables, falling back to the Lovable AI Gateway with `LOVABLE_API_KEY`; no AI SDK dependency; signed-in players only. Why: answers must match the tables, each question is a paid model call, and the user wants the server to run outside Lovable.
- Every new table revokes the default `anon` and `authenticated` grants before granting the narrow ones it needs. Why: Lovable Cloud grants full table access by default, so a column-level grant alone leaves every column writable.
- Friends tables are ordinary server-run tables stored under the city id `friends`, with an invite code and the host's setup on the row; the host is whoever has been seated longest and only they can deal. Why: one table engine and one ledger for cities and friends.
- Players' pictures live in the private `avatars` bucket, touched only by `src/lib/faces.server.ts` through the admin client; other players get day-long signed links, and AI portraits (Lovable AI Gateway SDK) are capped per player per day there. Why: pictures are personal and every portrait is a paid model call.
- Portability (user decision): Lovable-generated files stay untouched; portable equivalents sit beside them (`vite.config.standard.ts`, `expo/lib/oauth.ts`, `supabase/portable-schema.sql`, env aliases in `expo/metro.config.js`) and `MIGRATION.md` lists what to delete after an export. Screens call Google sign-in only through `expo/lib/oauth.ts`. Why: the app must keep working here and run unchanged on a self-hosted Supabase.
- `supabase/portable-schema.sql` is the files in `drizzle/migrations/` concatenated in order: regenerate it after every migration. Carried-over player data is claimed from `public.migrated_profiles` only by a confirmed email, in the `auth.users` triggers. Why: an unconfirmed sign-up must not take another player's coins.
- Local setup & running outside Lovable: run `npm run setup` (`scripts/setup-local.mjs`, or `--check` for read-only status) to bootstrap git-ignored `.env.local` / `expo/.env.local`, GitHub/EAS auth, and `node_modules` without modifying tracked `.env` or `bun.lock`. Start the local backend with `npm run dev:local` (`http://localhost:8080`, loads `.env` then `.env.local`) and the phone app with `npm --prefix expo run dev -- --port 8081` (`http://localhost:8081`). Why: keeps local development working across machines without interfering with Lovable Cloud sync.
