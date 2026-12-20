import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import handler from "../api/cloud.mjs";
import { cloud } from "../cloud-search.mjs";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const fixture = {
  account: "fixture",
  term: "Test Person",
  sites: ["GitHub", "Instagram", "Snapchat", "Facebook"],
};
function token(overrides = {}) {
  return new SignJWT({
    email_verified: true,
    sub: "fixture",
    firebase: { sign_in_provider: "google.com" },
    auth_time: Math.floor(Date.now() / 1000),
    aud: "nuked-app",
    iss: "https://securetoken.google.com/nuked-app",
    ...overrides,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("1m")
    .sign(privateKey);
}
test("Web handler rejects requests without a sign-in instead of crashing", async () => {
  const res = await handler.fetch(
    new Request("https://example.org/api/cloud", { method: "POST" }),
  );
  assert.equal(res.status, 401);
  assert.match(res.headers.get("cache-control"), /no-store/);
});
test("signed search works with no optional clues and with spaced usernames", async () => {
  const jwt = await token();
  for (const data of [
    fixture,
    { ...fixture, kind: "user", year: "", hint: "Test Person 07" },
  ]) {
    let searchCalls = 0;
    let detailCalls = 0;
    const [status, entry] = await cloud(jwt, data, publicKey, async (url) => {
      const parsed = new URL(url);
      assert.equal(parsed.hostname, "api.github.com");
      if (parsed.pathname === "/search/users") {
        searchCalls++;
        return Response.json({
          items: [
            {
              login: "test",
              avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
              type: "User",
            },
            {
              login: "TestPerson07",
              avatar_url: "https://evil.example/a.png",
              type: "Organization",
            },
          ],
        });
      }
      detailCalls++;
      return Response.json({
        name: "Test Display",
        bio: "Hello world",
        location: "Mumbai, India",
        company: "Example Co",
        created_at: "2020-05-01T00:00:00Z",
        public_repos: 12,
        followers: 34,
        type: parsed.pathname.endsWith("TestPerson07") ? "Organization" : "User",
        avatar_url: "https://avatars.githubusercontent.com/u/2?v=4",
      });
    });
    assert.equal(status, 200);
    assert.equal(searchCalls, 1);
    assert.equal(detailCalls, 2);
    const first = entry.result[0].profiles[0];
    assert.equal(first.handle, data.hint ? "TestPerson07" : "test");
    assert.equal(first.name, "Test Display");
    assert.equal(first.location, "Mumbai, India");
    assert.equal(first.company, "Example Co");
    assert.equal(first.joined, "2020");
    assert.equal(first.repos, 12);
    assert.equal(first.followers, 34);
    assert.equal(first.avatar, "https://avatars.githubusercontent.com/u/2?v=4");
    assert.equal(entry.result.filter((r) => r.status === "manual").length, 3);
    assert.ok(
      entry.result
        .filter((r) => r.status === "manual")
        .every((r) => r.query.includes('"Test Person"')),
    );
  }
});
test("flags rate-limited GitHub profile enrichment while keeping search results", async () => {
  const jwt = await token();
  const [status, entry] = await cloud(
    jwt,
    { account: "fixture", term: "Test Person", sites: ["GitHub"] },
    publicKey,
    async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname === "/search/users")
        return Response.json({
          items: [
            {
              login: "limiteduser",
              avatar_url: "https://avatars.githubusercontent.com/u/9?v=4",
              type: "User",
            },
          ],
        });
      return new Response("", { status: 403 });
    },
  );
  assert.equal(status, 200);
  assert.equal(entry.result[0].detailsLimited, true);
  assert.equal(entry.result[0].profiles[0].handle, "limiteduser");
  assert.equal(
    entry.result[0].profiles[0].avatar,
    "https://avatars.githubusercontent.com/u/9?v=4",
  );
  assert.equal(entry.result[0].profiles[0].enriched, false);
});
test("captures Bluesky avatars and bios while rejecting untrusted image hosts", async () => {
  const jwt = await token();
  const [status, entry] = await cloud(
    jwt,
    { account: "fixture", term: "Alice", sites: ["Bluesky"] },
    publicKey,
    async () =>
      Response.json({
        actors: [
          {
            handle: "alice.bsky.social",
            displayName: "Alice Example",
            avatar: "https://cdn.bsky.app/img/avatar/plain/did:plc:abc/cid",
            description: "Designer in Berlin",
          },
          {
            handle: "bad.bsky.social",
            displayName: "Bad",
            avatar: "https://tracker.example/pixel.png",
          },
        ],
      }),
  );
  assert.equal(status, 200);
  const [first, second] = entry.result[0].profiles;
  assert.equal(
    first.avatar,
    "https://cdn.bsky.app/img/avatar/plain/did:plc:abc/cid",
  );
  assert.equal(first.bio, "Designer in Berlin");
  assert.equal(second.avatar, "");
});
test("requires verified Google identity for the correct account and project", async () => {
  for (const claims of [
    { sub: "someone-else" },
    { email_verified: false },
    { aud: "other" },
    { iss: "other" },
    { firebase: { sign_in_provider: "password" } },
    { auth_time: Date.now() },
  ]) {
    const [code] = await cloud(await token(claims), fixture, publicKey, () => {
      throw Error();
    });
    assert.ok([401, 403].includes(code));
  }
  const other = await generateKeyPair("RS256");
  assert.equal((await cloud(await token(), fixture, other.publicKey))[0], 401);
});
test("accepts minor clock skew on freshly issued tokens", async () => {
  const ahead = Math.floor(Date.now() / 1000) + 10;
  const jwt = await new SignJWT({
    email_verified: true,
    sub: "fixture",
    firebase: { sign_in_provider: "google.com" },
    auth_time: ahead,
    iat: ahead,
    exp: ahead + 60,
    aud: "nuked-app",
    iss: "https://securetoken.google.com/nuked-app",
  })
    .setProtectedHeader({ alg: "RS256" })
    .sign(privateKey);
  const [status] = await cloud(jwt, fixture, publicKey, async () =>
    Response.json({ items: [] }),
  );
  assert.equal(status, 200);
});
