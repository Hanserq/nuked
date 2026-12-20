import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { query, options, discover } from "../discovery.mjs";
const projectId = "nuked-app";
export async function cloud(token, data) {
  let user;
  try {
    const app = getApps()[0] ?? initializeApp({ projectId });
    user = await getAuth(app).verifyIdToken(token);
  } catch {
    return [401, {}];
  }
  if (
    !user.email_verified ||
    user.firebase.sign_in_provider !== "google.com" ||
    user.uid !== data?.account
  )
    return [403, {}];
  const term = query(data.term),
    settings = options(data);
  if (!term || !settings) return [400, {}];
  return [
    200,
    { term, stamp: Date.now(), result: await discover(term, fetch, settings) },
  ];
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "POST" ||
    !req.headers.authorization?.startsWith("Bearer ")
  )
    return res.status(401).json({});
  const [code, result] = await cloud(
    req.headers.authorization.slice(7),
    req.body,
  );
  return res.status(code).json(result);
}
