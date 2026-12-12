#!/usr/bin/env node

/**
 * Runs a command with this repo's Infisical secrets injected as environment
 * variables. Secrets are passed to the child process only and never written
 * to disk.
 *
 * Usage: node scripts/with-secrets.mjs <web|admin> -- <command...>
 * (from an app folder: node ../../scripts/with-secrets.mjs web -- next dev)
 *
 * Machine identity credentials come from the root `.env` (see `.env.example`).
 * Without them, it falls back to your own `infisical login` session.
 * In CI (CI=true) the secrets are already in the environment, so the command
 * runs as-is.
 */

import { execSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const rootDir = join(__dirname, "..");
const configPath = join(rootDir, ".infisical.json");

// target -> where its secrets live in Infisical, plus files the old `pull-secrets` wrote
const TARGETS = {
  web: { envVar: "WEB_INFISICAL_PATH", staleFiles: ["apps/web/.env.local"] },
  admin: { envVar: "ADMIN_INFISICAL_PATH", staleFiles: ["apps/admin/.env.local"] },
};
const DEFAULT_TARGET = undefined;

function fail(message) {
  console.error(`\n❌ ${message}`);
  process.exit(1);
}

function run(file, args, env) {
  const child = spawn(file, args, {
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
  }
  child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
  child.on("error", (error) => fail(`Failed to start ${file}: ${error.message}`));
}

function resolvePath(targetName) {
  const target = TARGETS[targetName];
  if (!target) {
    fail(`Unknown target "${targetName}". Expected one of: ${Object.keys(TARGETS).join(", ")}`);
  }
  const value = process.env[target.envVar];
  if (!value) fail(`${target.envVar} is not set. Add it to .env (see .env.example).`);

  for (const file of target.staleFiles) {
    if (existsSync(join(rootDir, file))) {
      console.warn(
        `⚠️  ${file} still exists. Secrets are now injected at runtime; delete it so stale values aren't used.`
      );
    }
  }
  return target.toPath ? target.toPath(value) : value;
}

// Returns a machine identity access token, or undefined when using a user session.
function authenticate() {
  const { INFISICAL_CLIENT_ID, INFISICAL_CLIENT_SECRET } = process.env;

  // 0. CHECK & INSTALL: Ensure Infisical CLI is installed
  try {
    execSync("infisical --version", { stdio: "ignore" });
  } catch {
    console.log("📦 Infisical CLI not found. Installing globally...");
    execSync("npm install -g @infisical/cli", { stdio: "inherit" });
    console.log("✅ Infisical CLI installed successfully");
  }

  // 1. INIT: Run 'infisical init' if config is missing
  if (!existsSync(configPath)) {
    console.log("🔧 Configuration missing. Running 'infisical init'...");
    execSync("infisical init", { cwd: rootDir, stdio: "inherit" });
  }

  // 2. AUTHENTICATE: Try Machine Auth first, fallback to User
  if (INFISICAL_CLIENT_ID && INFISICAL_CLIENT_SECRET) {
    try {
      // Use 'pipe' for stdio so we can catch errors silently without crashing
      return execSync(
        `infisical login --method=universal-auth --client-id="${INFISICAL_CLIENT_ID}" --client-secret="${INFISICAL_CLIENT_SECRET}" --silent --plain`,
        { encoding: "utf8", stdio: "pipe" }
      ).trim();
    } catch (error) {
      console.warn("⚠️ Machine Authentication failed. Falling back to User Login...", error);
    }
  }

  // If Machine Auth didn't run or failed, check User Session
  try {
    execSync("infisical secrets list --plain", { cwd: rootDir, stdio: "ignore" });
  } catch {
    console.log("🔑 User login required...");
    execSync("infisical login", { stdio: "inherit" });
  }
  return undefined;
}

// Try Env Var -> Then try reading .infisical.json
function getProjectId() {
  if (process.env.INFISICAL_PROJECT_ID) return process.env.INFISICAL_PROJECT_ID;
  if (!existsSync(configPath)) return undefined;
  try {
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    return config.workspaceId || config.projectId;
  } catch (e) {
    console.error("Error parsing .infisical.json:", e);
    return undefined;
  }
}

// Parse `[target] -- <command...>`
const argv = process.argv.slice(2);
const separator = argv.indexOf("--");
if (separator === -1 || separator === argv.length - 1) {
  fail("Usage: node scripts/with-secrets.mjs [target] -- <command...>");
}
const targetName = separator === 0 ? DEFAULT_TARGET : argv[0];
if (!targetName) fail(`Pass a target before --: ${Object.keys(TARGETS).join(", ")}`);
const command = argv.slice(separator + 1);

if (process.env.CI === "true") {
  // CI pulls secrets with infisical/secrets-action before this runs.
  run(command[0], command.slice(1), process.env);
} else {
  dotenv.config({ path: join(rootDir, ".env"), quiet: true });

  try {
    const infisicalPath = resolvePath(targetName);
    const token = authenticate();
    const projectId = getProjectId();

    // Keep the identity credentials out of the app's environment
    const env = { ...process.env };
    delete env.INFISICAL_CLIENT_ID;
    delete env.INFISICAL_CLIENT_SECRET;
    if (token) env.INFISICAL_TOKEN = token;

    const args = ["run", "--silent", "--env=dev", `--path=${infisicalPath}`];
    if (projectId) args.push(`--projectId=${projectId}`);

    console.log(`🔐 Injecting secrets from ${infisicalPath}`);
    run("infisical", [...args, "--", ...command], env);
  } catch (error) {
    fail(error.stdout?.toString() || error.message);
  }
}
