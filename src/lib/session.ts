const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4000";
const VALID_FOR_MS = 60_000;

export const SESSION_COOKIE = "cinescope_token";

// A page with ~250 posters fires ~250 image requests at once; they share one /auth/me call.
const checks = new Map<string, { checkedAt: number; valid: Promise<boolean> }>();

export function hasValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return Promise.resolve(false);

  const cached = checks.get(token);
  if (cached && Date.now() - cached.checkedAt < VALID_FOR_MS) return cached.valid;

  // ponytail: whole-map reset instead of LRU, entries only exist for real logins
  if (checks.size > 1000) checks.clear();

  const valid = fetch(`${BACKEND_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  }).then(
    (res) => res.ok,
    () => false,
  );
  checks.set(token, { checkedAt: Date.now(), valid });
  valid.then((ok) => {
    if (!ok) checks.delete(token);
  });
  return valid;
}
