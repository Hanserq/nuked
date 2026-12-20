export const idle = 300000;
export function deadlines(now) {
  return { until: now + idle, limit: now + 1800000 };
}
export function renew(session, now) {
  if (!session?.account || now >= session.until || now >= session.limit)
    return false;
  session.until = Math.min(now + idle, session.limit);
  return true;
}
