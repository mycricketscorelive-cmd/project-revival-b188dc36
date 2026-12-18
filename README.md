# Project Revival

Imported website: https://github.com/mycricketscorelive-cmd/project-revival.git

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/02ec6c24-6ca9-4000-b320-509c21a42461).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js (`>=20`) and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm run setup
```

`npm run setup` checks Git/GitHub CLI auth, creates git-ignored `.env.local` and `expo/.env.local` from the `.example` templates, can open browser logins (GitHub, Supabase, Expo) with your consent to capture and save keys into `.env.local`, optionally copies `.env.local` to your clipboard for another PC, and installs root + `expo/` dependencies without dirtying lockfiles. (Use `npm run setup -- --check` for a read-only status check, or `npm run setup -- --run` to start both servers right after.)

To run both the API backend (`http://localhost:8080`) and the Vault 40 Expo app (`http://localhost:8081`) locally without overwriting Lovable's tracked `.env`:

```sh
npm run dev:local
npm --prefix expo run dev -- --port 8081
```
