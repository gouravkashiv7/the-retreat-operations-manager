// Supabase injects the new keys as JSON ({"default": "sb_secret_..."}).
// The legacy keys are only a fallback until they are deactivated.
function namedKeys(variable: string): Record<string, string> {
  return JSON.parse(Deno.env.get(variable) || "{}");
}

function pickKey(variable: string, legacyVariable: string): string {
  const keys = namedKeys(variable);
  return (
    keys.default ?? Object.values(keys)[0] ?? Deno.env.get(legacyVariable) ?? ""
  );
}

export const getSecretKey = () =>
  pickKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

export const getPublicKey = () =>
  pickKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");

// True only for our own backend callers (booking trigger and cron job), which
// send a secret key. The legacy service role key is deliberately not accepted.
export function hasSecretKey(req: Request): boolean {
  const sent =
    req.headers.get("apikey") ||
    req.headers.get("Authorization")?.replace(/^Bearer /, "");
  if (!sent) return false;

  return Object.values(namedKeys("SUPABASE_SECRET_KEYS")).includes(sent);
}
