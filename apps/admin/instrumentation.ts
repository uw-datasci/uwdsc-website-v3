/**
 * Env vars the server can't run without. Checked once when the server starts,
 * so a missing secret fails `pnpm dev` or the deploy right away instead of on
 * the first request that reads it. Vars with a fallback in code (RESEND_FROM_EMAIL,
 * DISCORD_INVITE_URL, SUPPORT_DISCORD_WEBHOOK_URL, NEXUS_BOT_INTERNAL_TOKEN,
 * RAFT_*) are not listed.
 */
const REQUIRED_ENV = [
  "DATABASE_URL",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "NEXT_PUBLIC_APP_URL",
  "GITHUB_TOKEN",
  "FOUNDRY_WORKFLOW_ID",
  "RESEND_API_KEY",
  "RESEND_CAMPAIGN_SEGMENT_ID",
  "RESEND_WEBHOOK_SECRET",
] as const;

function validateEnv() {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}

/**
 * Runs once per server process, before any request is handled.
 *
 * Raft reads its configuration lazily - every `process.env` access lives inside
 * `RaftClient.getInstance()`, which is only reached the first time an error is
 * reported. That makes this hook early enough to derive the SDK's environment
 * contract instead of duplicating it in the secret store.
 *
 * `RAFT_DATABASE_URL` is the same DSN as `DATABASE_URL` for this app, so it is
 * derived rather than stored twice (one secret to rotate, no drift). `??=` means
 * an explicitly provided value still wins, so Raft can be pointed at a separate
 * database later without a code change.
 */
export function register() {
  // Raft is Node-only (it opens a pg pool); never run this on the edge runtime.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // `next build` loads the app without runtime secrets; only check a running server.
  if (process.env.NEXT_PHASE !== "phase-production-build") validateEnv();

  process.env.RAFT_APP_NAME ??= "admin";
  process.env.RAFT_DATABASE_URL ??= process.env.DATABASE_URL;

  // Raft degrades silently to console-only when no DSN is resolved, which in
  // production means errors vanish. Make that loud instead.
  if (process.env.NODE_ENV === "production" && !process.env.RAFT_DATABASE_URL) {
    console.warn("[raft] neither RAFT_DATABASE_URL nor DATABASE_URL is set");
  }
}
