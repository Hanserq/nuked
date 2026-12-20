import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { query, options, discover } from "./discovery.mjs";

const projectId = "nuked-app";
const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
  { timeoutDuration: 4500 },
);

export async function cloud(token, data, keySet = keys, request = fetch) {
  if (typeof token !== "string" || !token || token.length > 8192)
    return [401, {}];
  let user;
  try {
    const { payload } = await jwtVerify(token, keySet, {
      issuer: "https://securetoken.google.com/" + projectId,
      audience: projectId,
      algorithms: ["RS256"],
      requiredClaims: ["sub", "exp", "iat", "auth_time"],
      clockTolerance: 30,
    });
    user = payload;
  } catch (e) {
    if (e instanceof errors.JWKSTimeout || !(e instanceof errors.JOSEError))
      return [503, {}];
    return [401, {}];
  }
  const now = Date.now() / 1000;
  if (
    typeof user.sub !== "string" ||
    !user.sub ||
    user.sub.length > 128 ||
    user.aud !== projectId ||
    !Number.isFinite(user.iat) ||
    user.iat > now + 30 ||
    !Number.isFinite(user.auth_time) ||
    user.auth_time > now + 30
  )
    return [401, {}];
  if (
    user.email_verified !== true ||
    user.firebase?.sign_in_provider !== "google.com" ||
    user.sub !== data?.account
  )
    return [403, {}];
  const term = query(data.term),
    settings = options(data);
  if (!term) return [400, { field: "term" }];
  if (!settings) return [400, { field: "options" }];
  return [
    200,
    {
      term,
      stamp: Date.now(),
      result: await discover(term, request, settings),
    },
  ];
}
