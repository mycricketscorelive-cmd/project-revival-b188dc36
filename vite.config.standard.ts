// The same build without Lovable's config package, for self-hosting. Lovable keeps using vite.config.ts;
// after an export, replace vite.config.ts with this file (see MIGRATION.md).
//
// Nitro picks its target from NITRO_PRESET or the host it detects (Vercel, Netlify, Cloudflare); with neither it
// builds a Node server. Set NITRO_PRESET=cloudflare-module to keep the Cloudflare Workers target Lovable uses.
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

import { apiContractPlugin } from "./scripts/api-contract";

export default defineConfig({
  plugins: [
    apiContractPlugin(),
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    // src/server.ts wraps the bundled server entry with the app's error page.
    tanstackStart({ server: { entry: "server" } }),
    nitro(),
    viteReact(),
  ],
});
