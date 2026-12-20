import * as oauth from "oauth4webapi";
const site = "https://mastodon.social";
const server = {
  issuer: site + "/",
  authorization_endpoint: site + "/oauth/authorize",
  token_endpoint: site + "/oauth/token",
  revocation_endpoint: site + "/oauth/revoke",
};
async function register(callback) {
  const res = await fetch(site + "/api/v1/apps", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(9000),
    body: new URLSearchParams({
      client_name: "Nuked local review",
      redirect_uris: callback,
      scopes: "profile",
    }),
  });
  if (!res.ok) throw Error();
  const { client_id, client_secret } = await res.json();
  if (!client_id || !client_secret) throw Error();
  return { client: { client_id }, auth: oauth.ClientSecretPost(client_secret) };
}
let registration;
export async function begin(callback) {
  registration ??= register(callback).catch((e) => {
    registration = null;
    throw e;
  });
  const { client } = await registration;
  const verifier = oauth.generateRandomCodeVerifier();
  const state = oauth.generateRandomState();
  const url = new URL(server.authorization_endpoint);
  url.search = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: callback,
    response_type: "code",
    scope: "profile",
    state,
    code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
  }).toString();
  return {
    url: url.href,
    pending: { state, verifier, callback, until: Date.now() + 120000 },
  };
}
export async function finish(url, pending) {
  const { client, auth } = await registration;
  const params = oauth.validateAuthResponse(server, client, url, pending.state);
  const response = await oauth.authorizationCodeGrantRequest(
    server,
    client,
    auth,
    params,
    pending.callback,
    pending.verifier,
    { signal: AbortSignal.timeout(10000) },
  );
  const tokens = await oauth.processAuthorizationCodeResponse(
    server,
    client,
    response,
  );
  let profile;
  let revoked = false;
  try {
    if (tokens.scope !== "profile" || tokens.token_type !== "bearer")
      throw Error();
    const result = await fetch(site + "/api/v1/accounts/verify_credentials", {
      headers: { Authorization: "Bearer " + tokens.access_token },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) throw Error();
    const { id, username, statuses_count } = await result.json();
    if (
      !/^\d+$/.test(id) ||
      !/^\w+$/.test(username) ||
      !Number.isSafeInteger(statuses_count)
    )
      throw Error();
    profile = {
      id,
      title: "@" + username + "@mastodon.social",
      count: statuses_count,
    };
  } finally {
    try {
      const res = await oauth.revocationRequest(
        server,
        client,
        auth,
        tokens.access_token,
        { signal: AbortSignal.timeout(5000) },
      );
      await oauth.processRevocationResponse(res);
      revoked = true;
    } catch {
      revoked = false;
    }
  }
  return { ...profile, mastodon: true, revoked };
}

// Only the profile established by the server callback can supply the account ID.
export async function publicPosts(profile, before, signal) {
  if (
    !profile?.mastodon ||
    !/^\d{1,30}$/.test(profile.id) ||
    !/^@\w+@mastodon\.social$/.test(profile.title)
  )
    throw Error("profile");
  const username = profile.title.split("@")[1];
  const url = new URL(site + "/api/v1/accounts/" + profile.id + "/statuses");
  url.search = new URLSearchParams({
    limit: "20",
    exclude_reblogs: "true",
    ...(before ? { max_id: before } : {}),
  });
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    redirect: "error",
  });
  if (!response.ok) throw Error("unavailable");
  const data = await response.json();
  if (!Array.isArray(data) || data.length > 20) throw Error("unavailable");
  const rows = new Map();
  let cursor;
  for (const r of data) {
    if (
      !/^\d{1,30}$/.test(r?.id) ||
      typeof r.id !== "string" ||
      (before && BigInt(r.id) >= BigInt(before))
    )
      continue;
    if (!cursor || BigInt(r.id) < BigInt(cursor)) cursor = r.id;
    if (
      r.visibility !== "public" ||
      r.reblog ||
      r.account?.id !== profile.id ||
      r.account.username !== username ||
      typeof r.content !== "string" ||
      !/^\d{4}-\d\d-\d\dT/.test(r.created_at)
    )
      continue;
    const content = r.content
      .slice(0, 10000)
      .replace(/<[^<>]{0,1024}>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    rows.set(r.id, {
      id: r.id,
      text: content || "Media post",
      url: site + "/@" + username + "/" + r.id,
      date: r.created_at.slice(0, 10),
      warning: !!(r.sensitive || r.spoiler_text),
      reply: !!r.in_reply_to_id,
    });
  }
  return {
    rows: [...rows.values()],
    next: data.length === 20 ? cursor : undefined,
    skipped: data.length - rows.size,
  };
}
