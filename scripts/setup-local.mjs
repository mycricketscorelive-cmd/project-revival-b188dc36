/**
 * Cross-platform local setup helper for Project Revival (Vault 40).
 * Prepares git-ignored .env.local files, opens browser logins with consent,
 * captures/saves Supabase & Expo keys, installs dependencies, and optionally starts the apps.
 */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SUPABASE_REF = "lmgzqklwapaydyugnyxo";
const EXPO_TOKENS_URL = "https://expo.dev/settings/access-tokens";
const CHECK_ONLY = process.argv.includes("--check");
const AUTO_RUN = process.argv.includes("--run");
const IS_TTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);

function run(command, args, { inherit = false, cwd = ROOT, timeout, input } = {}) {
  const isWinCmd = process.platform === "win32" && (command === "npm" || command === "npx");
  const bin = isWinCmd ? "cmd.exe" : command;
  const finalArgs = isWinCmd ? ["/c", command, ...args] : args;
  const result = spawnSync(bin, finalArgs, {
    cwd,
    stdio: inherit ? "inherit" : "pipe",
    encoding: "utf8",
    timeout,
    input,
  });
  return {
    ok: result.status === 0,
    stdout: (result.stdout ?? "").trim(),
    stderr: (result.stderr ?? "").trim(),
    missing: result.error?.code === "ENOENT",
  };
}

function openUrl(url) {
  if (process.platform === "win32") {
    return run("cmd.exe", ["/c", "start", "", url]).ok;
  }
  if (process.platform === "darwin") {
    return run("open", [url]).ok;
  }
  return run("xdg-open", [url]).ok;
}

function copyToClipboard(text) {
  if (process.platform === "win32") {
    return run("clip", [], { input: text }).ok;
  }
  if (process.platform === "darwin") {
    return run("pbcopy", [], { input: text }).ok;
  }
  return (
    run("xclip", ["-selection", "clipboard"], { input: text }).ok ||
    run("xsel", ["--clipboard", "--input"], { input: text }).ok
  );
}

function ensureEnvFile(exampleRel, targetRel) {
  const examplePath = path.join(ROOT, exampleRel);
  const targetPath = path.join(ROOT, targetRel);
  if (existsSync(targetPath)) {
    console.log(`[ok] ${targetRel} already exists`);
    return true;
  }
  if (!existsSync(examplePath)) {
    console.log(`[warn] Missing template ${exampleRel}`);
    return false;
  }
  if (CHECK_ONLY) {
    console.log(`[pending] Would copy ${exampleRel} -> ${targetRel}`);
    return false;
  }
  copyFileSync(examplePath, targetPath);
  console.log(`[created] ${targetRel} from ${exampleRel}`);
  return true;
}

function readEnvValue(filePath, key) {
  if (!existsSync(filePath)) return "";
  const match = readFileSync(filePath, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
  if (!match) return "";
  return match[1].trim().replace(/^["']|["']$/g, "");
}

function setEnvValue(filePath, key, value, { quoted = true } = {}) {
  const content = readFileSync(filePath, "utf8");
  const formatted = quoted ? JSON.stringify(value) : value;
  const line = `${key}=${formatted}`;
  const commentedOrSet = new RegExp(`^(?:#\\s*)?${key}=.*$`, "m");
  const updated = commentedOrSet.test(content)
    ? content.replace(commentedOrSet, line)
    : `${content.trimEnd()}\n${line}\n`;
  writeFileSync(filePath, updated, "utf8");
}

function syncExpoEnv() {
  const rootEnv = path.join(ROOT, ".env.local");
  const expoEnv = path.join(ROOT, "expo", ".env.local");
  if (!existsSync(rootEnv) || !existsSync(expoEnv)) return;

  const url = readEnvValue(rootEnv, "SUPABASE_URL");
  const pubKey = readEnvValue(rootEnv, "SUPABASE_PUBLISHABLE_KEY");
  if (url && readEnvValue(expoEnv, "EXPO_PUBLIC_SUPABASE_URL") !== url) {
    setEnvValue(expoEnv, "EXPO_PUBLIC_SUPABASE_URL", url, { quoted: false });
  }
  if (pubKey && readEnvValue(expoEnv, "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY") !== pubKey) {
    setEnvValue(expoEnv, "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY", pubKey, { quoted: false });
  }
}

async function promptLine(rl, question) {
  const answer = await rl.question(question);
  return answer.trim();
}

async function setupGit(rl) {
  const name = run("git", ["config", "user.name"]).stdout;
  const email = run("git", ["config", "user.email"]).stdout;
  if (name && email) {
    console.log(`[ok] Git identity: ${name} <${email}>`);
  } else if (!CHECK_ONLY && IS_TTY) {
    const newName = name || (await promptLine(rl, "Git user.name (Enter to skip): "));
    const newEmail = email || (await promptLine(rl, "Git user.email (Enter to skip): "));
    if (newName) run("git", ["config", "--global", "user.name", newName]);
    if (newEmail) run("git", ["config", "--global", "user.email", newEmail]);
  } else {
    console.log("[pending] Git user.name / user.email not set");
  }

  const ghStatus = run("gh", ["auth", "status"]);
  if (ghStatus.missing) {
    console.log("[info] GitHub CLI (`gh`) not installed; using Git credential manager/SSH");
  } else if (ghStatus.ok) {
    console.log("[ok] GitHub CLI (`gh`) authenticated");
  } else if (!CHECK_ONLY && IS_TTY) {
    const choice = await promptLine(
      rl,
      "GitHub CLI is not logged in. Open browser login (`gh auth login --web`) now? (y/N): ",
    );
    if (choice.toLowerCase() === "y") {
      run("gh", ["auth", "login", "--web", "--git-protocol", "https"], { inherit: true });
    }
  } else {
    console.log("[pending] GitHub CLI not logged in (run: gh auth login --web)");
  }
}

function fetchSupabaseSecretKey(projectRef) {
  const res = run("npx", [
    "--yes",
    "supabase@latest",
    "projects",
    "api-keys",
    `--remote=${projectRef}`,
    "--reveal",
    "--output",
    "json",
  ]);
  if (!res.ok || !res.stdout) return null;
  try {
    const keys = JSON.parse(res.stdout);
    if (!Array.isArray(keys)) return null;
    const secret =
      keys.find((k) => k?.type === "secret" && k?.api_key) ??
      keys.find((k) => k?.name === "service_role" && k?.api_key);
    return typeof secret?.api_key === "string" ? secret.api_key : null;
  } catch {
    return null;
  }
}

async function setupSupabaseKey(rl) {
  const envLocalPath = path.join(ROOT, ".env.local");
  if (!existsSync(envLocalPath)) return;

  const projectRef = readEnvValue(envLocalPath, "SUPABASE_PROJECT_ID") || DEFAULT_SUPABASE_REF;
  const keysUrl = `https://supabase.com/dashboard/project/${projectRef}/settings/api-keys`;
  const existing = readEnvValue(envLocalPath, "SUPABASE_SERVICE_ROLE_KEY");
  if (existing) {
    console.log("[ok] SUPABASE_SERVICE_ROLE_KEY is set in .env.local");
    return;
  }

  console.log("[pending] SUPABASE_SERVICE_ROLE_KEY is empty in .env.local");
  console.log(`          Dashboard URL: ${keysUrl}`);
  if (CHECK_ONLY || !IS_TTY) return;

  console.log("Choose how to add SUPABASE_SERVICE_ROLE_KEY:");
  console.log("  1) Login with Supabase CLI (opens browser) and auto-save key");
  console.log("  2) Open Supabase API Keys page in browser and paste key here");
  console.log("  3) Skip for now");
  const mode = await promptLine(rl, "Select [1/2/3] (default 3): ");

  if (mode === "1") {
    const login = run("npx", ["--yes", "supabase@latest", "login"], { inherit: true });
    if (login.ok) {
      const key = fetchSupabaseSecretKey(projectRef);
      if (key) {
        setEnvValue(envLocalPath, "SUPABASE_SERVICE_ROLE_KEY", key);
        console.log("[ok] Retrieved and saved SUPABASE_SERVICE_ROLE_KEY to .env.local");
        return;
      }
      console.log("[warn] Could not read secret key via CLI; falling back to browser.");
    }
  }

  if (mode === "1" || mode === "2") {
    openUrl(keysUrl);
    const key = await promptLine(rl, "Paste SUPABASE_SERVICE_ROLE_KEY (or press Enter to skip): ");
    if (key) {
      setEnvValue(envLocalPath, "SUPABASE_SERVICE_ROLE_KEY", key);
      console.log("[ok] Saved SUPABASE_SERVICE_ROLE_KEY to .env.local");
    }
  }
}

async function setupAiKey(rl) {
  const envLocalPath = path.join(ROOT, ".env.local");
  if (!existsSync(envLocalPath)) return;
  const existing = readEnvValue(envLocalPath, "AI_API_KEY");
  if (existing) {
    console.log("[ok] AI_API_KEY is set in .env.local");
    return;
  }
  if (CHECK_ONLY || !IS_TTY) return;

  const key = await promptLine(rl, "Optional AI_API_KEY for /ask rules helper (Enter to skip): ");
  if (!key) return;
  setEnvValue(envLocalPath, "AI_API_KEY", key);
  const model = await promptLine(rl, "AI_MODEL name (e.g. gpt-4o-mini, Enter to skip): ");
  if (model) setEnvValue(envLocalPath, "AI_MODEL", model);
  console.log("[ok] Saved AI settings to .env.local");
}

async function setupExpoAuth(rl) {
  const whoami = run("npx", ["--yes", "eas-cli@latest", "whoami"], { timeout: 10000 });
  if (whoami.ok && whoami.stdout) {
    console.log(`[ok] EAS CLI authenticated as: ${whoami.stdout}`);
    return;
  }
  if (CHECK_ONLY || !IS_TTY) {
    console.log("[pending] EAS CLI not logged in (run: npx eas-cli@latest login)");
    return;
  }
  const choice = await promptLine(
    rl,
    "EAS CLI is not logged in. Login via browser (`npx eas-cli@latest login`) now? (Y/n): ",
  );
  if (choice.toLowerCase() !== "n") {
    run("npx", ["--yes", "eas-cli@latest", "login"], {
      inherit: true,
      cwd: path.join(ROOT, "expo"),
    });
  }
  const tokenPrompt = await promptLine(
    rl,
    "Open Expo Access Tokens page to create an EXPO_TOKEN for CI/other machines? (y/N): ",
  );
  if (tokenPrompt.toLowerCase() === "y") {
    openUrl(EXPO_TOKENS_URL);
    const token = await promptLine(rl, "Paste EXPO_TOKEN to save in .env.local (Enter to skip): ");
    if (token) {
      setEnvValue(path.join(ROOT, ".env.local"), "EXPO_TOKEN", token);
      console.log("[ok] Saved EXPO_TOKEN to .env.local");
    }
  }
}

function installDependencies() {
  const targets = [
    { label: "root", dir: ROOT, args: ["install", "--no-package-lock"] },
    {
      label: "expo",
      dir: path.join(ROOT, "expo"),
      args: ["install", "--legacy-peer-deps", "--no-package-lock"],
    },
  ];
  for (const target of targets) {
    if (existsSync(path.join(target.dir, "node_modules"))) {
      console.log(`[ok] ${target.label}/node_modules installed`);
      continue;
    }
    if (CHECK_ONLY) {
      console.log(`[pending] Missing ${target.label}/node_modules`);
      continue;
    }
    console.log(`[install] Installing ${target.label} dependencies...`);
    const res = run("npm", target.args, { inherit: true, cwd: target.dir });
    if (!res.ok) throw new Error(`Failed installing ${target.label} dependencies`);
  }
}

async function offerClipboardBackup(rl) {
  const envLocalPath = path.join(ROOT, ".env.local");
  if (CHECK_ONLY || !IS_TTY || !existsSync(envLocalPath)) return;
  const copyChoice = await promptLine(
    rl,
    "Copy .env.local contents to clipboard so you can save/transfer it to another PC? (y/N): ",
  );
  if (copyChoice.toLowerCase() === "y") {
    const ok = copyToClipboard(readFileSync(envLocalPath, "utf8"));
    console.log(ok ? "[ok] Copied .env.local to clipboard" : "[warn] Could not access clipboard");
  }
}

function startDevServers() {
  console.log("\nStarting backend (http://localhost:8080) and Expo web (http://localhost:8081)...");
  const spawnCmd = (args, cwd) => {
    const isWin = process.platform === "win32";
    return spawn(isWin ? "cmd.exe" : "npm", isWin ? ["/c", "npm", ...args] : args, {
      cwd,
      stdio: "inherit",
    });
  };
  const api = spawnCmd(["run", "dev:local"], ROOT);
  const expo = spawnCmd(["--prefix", "expo", "run", "dev", "--", "--port", "8081"], ROOT);
  const shutdown = () => {
    api.kill();
    expo.kill();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function main() {
  const rl =
    IS_TTY && !CHECK_ONLY
      ? createInterface({ input: process.stdin, output: process.stdout })
      : null;
  let shouldRun = AUTO_RUN;
  try {
    console.log(
      CHECK_ONLY ? "Checking Vault 40 local setup...\n" : "Setting up Vault 40 locally...\n",
    );
    await setupGit(rl);
    ensureEnvFile(".env.local.example", ".env.local");
    ensureEnvFile("expo/.env.local.example", "expo/.env.local");
    syncExpoEnv();
    await setupSupabaseKey(rl);
    await setupAiKey(rl);
    await setupExpoAuth(rl);
    installDependencies();
    await offerClipboardBackup(rl);
    if (!CHECK_ONLY && !shouldRun && IS_TTY) {
      const startAnswer = await promptLine(rl, "Start backend and Expo servers now? (y/N): ");
      shouldRun = startAnswer.toLowerCase() === "y";
    }
  } finally {
    rl?.close();
  }

  if (shouldRun) {
    startDevServers();
    return;
  }
  console.log("\nDone! Start the backend and app with:");
  console.log("  npm run dev:local");
  console.log("  npm --prefix expo run dev -- --port 8081");
  console.log("  (or: npm run setup -- --run)");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
