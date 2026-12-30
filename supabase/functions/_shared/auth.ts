import { getPublicKey } from "./keys.ts";

// True only when the request carries the session of an admin or staff user.
// The public key alone is public, so it must not be enough to call these functions.
export async function isStaffRequest(req: Request): Promise<boolean> {
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: {
      Authorization: req.headers.get("Authorization") ?? "",
      apikey: getPublicKey(),
    },
  });
  if (!res.ok) return false;

  const user = await res.json();
  return ["admin", "staff"].includes(user?.app_metadata?.role);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
