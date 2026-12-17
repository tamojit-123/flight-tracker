const requests = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const MAX_ENTRIES = 10_000;

export function getClientIp(req) {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export const rateLimiter = {
  check(ip) {
    const now = Date.now();
    let entry = requests.get(ip);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + WINDOW_MS };
      // Re-insert so Map iteration order matches ascending resetAt for O(1) eviction
      requests.delete(ip);
      requests.set(ip, entry);
    }
    entry.count++;
    if (requests.size > MAX_ENTRIES) {
      const oldestKey = requests.keys().next().value;
      if (oldestKey !== undefined) {
        requests.delete(oldestKey);
      }
    }
    return entry.count <= MAX_REQUESTS;
  },

  getStatus(ip) {
    const entry = requests.get(ip);
    if (!entry) return { remaining: MAX_REQUESTS, resetAt: null };
    const now = Date.now();
    if (now > entry.resetAt) return { remaining: MAX_REQUESTS, resetAt: null };
    return {
      remaining: Math.max(0, MAX_REQUESTS - entry.count),
      resetAt: entry.resetAt,
    };
  },

  clear() {
    requests.clear();
  },
};