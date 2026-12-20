import test from "node:test";
import assert from "node:assert/strict";
import { begin, finish } from "../mastodon.mjs";
test("profile connection uses PKCE, verifies the account and revokes the token", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://mastodon.social");
    requests.push(url.pathname);
    switch (url.pathname) {
      case "/api/v1/apps":
        return Response.json({
          client_id: "local-test",
          client_secret: "test-only",
        });
      case "/oauth/token":
        return Response.json({
          access_token: "test",
          token_type: "Bearer",
          scope: "profile",
        });
      case "/api/v1/accounts/verify_credentials":
        return Response.json({
          id: "22",
          username: "tester",
          statuses_count: 5,
        });
      case "/oauth/revoke":
        return Response.json({});
      default:
        throw Error();
    }
  });
  const callback = "http://localhost:4174/api/mastodon/callback";
  const { url, pending } = await begin(callback);
  assert.equal(new URL(url).searchParams.get("code_challenge_method"), "S256");
  await assert.rejects(
    finish(new URL(callback + "?code=test&state=other"), pending),
  );
  const profile = await finish(
    new URL(callback + "?code=test&state=" + pending.state),
    pending,
  );
  assert.equal(profile.count, 5);
  assert.equal(profile.revoked, true);
  assert.equal(requests.length, 4);
});
import { publicPosts } from "../mastodon.mjs";
test("status list uses a verified numeric id, no token, and skips boosts, other authors and non-public posts", async (t) => {
  const profile = { mastodon: true, id: "7", title: "@me@mastodon.social" };
  const post = {
    id: "9",
    account: { id: "7", username: "me" },
    visibility: "public",
    created_at: "2021-01-01T00:00:00Z",
    content: "<p>One &amp; two</p>",
    url: "https://example.org",
  };
  let total = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    total++;
    assert.equal(url.origin, "https://mastodon.social");
    assert.equal(url.pathname, "/api/v1/accounts/7/statuses");
    assert.equal(options.headers, undefined);
    return Response.json([
      post,
      post,
      { ...post, id: "8", visibility: "direct" },
      { ...post, id: "6", reblog: {} },
      { ...post, id: "4", account: { id: "8", username: "foreign" } },
    ]);
  });
  const signal = new AbortController().signal;
  await assert.rejects(
    publicPosts({ ...profile, id: "../4" }, undefined, signal),
  );
  const result = await publicPosts(profile, undefined, signal);
  assert.equal(total, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].url, "https://mastodon.social/@me/9");
  assert.equal(result.rows[0].text, "One & two");
});
