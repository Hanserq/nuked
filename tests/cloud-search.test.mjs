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
    let calls = 0;
    const [status, entry] = await cloud(jwt, data, publicKey, async (url) => {
      calls++;
      assert.equal(new URL(url).hostname, "api.github.com");
      return Response.json({
        items: [{ login: "test" }, { login: "TestPerson07" }],
      });
    });
    assert.equal(status, 200);
    assert.equal(calls, 1);
    assert.equal(
      entry.result[0].profiles[0].handle,
      data.hint ? "TestPerson07" : "test",
    );
    assert.equal(entry.result.filter((r) => r.status === "manual").length, 3);
  }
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
