import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
const origin = "http://localhost:4176";
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    PORT: "4176",
    NUKED_TEST: "1",
    GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-only",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
  const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) => console.error(e.message));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(origin + "/#/workspace");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Create passkey");
  await page.getByText(/Signed in ·/).waitFor();
  if(process.env.LIVE_SEARCH){
    await page.getByLabel("Name or username").fill("bluesky")
    await page.getByLabel("Save results to my account").check()
    await click("Find my profiles")
    await page.getByText(/Possible matches for/).waitFor({timeout:12000})
    console.log(await page.locator(".discovery summary").allTextContents())
    await page.getByRole("button",{name:"This is me"}).first().waitFor()
    await page.getByText("Saved searches (1)").click()
    page.once("dialog",d=>d.accept())
    await click("Clear search history")
    await page.getByText("Saved searches (1)").waitFor({state:"detached"})
  }
  await page.getByText("Connected accounts",{exact:true}).click()
  await page.getByText("Connect YouTube · Read only").waitFor();
  const oauth = await page.evaluate(async () => {
    const call = async (path, body) =>
      fetch("/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const { account } = await (await call("session", {})).json();
    const result = await (await call("google", { account })).json();
    const url = new URL(result.url);
    const wrong = await fetch("/api/google/callback?state=wrong");
    const denied = await fetch(
      "/api/google/callback?error=access_denied&state=" +
        url.searchParams.get("state"),
    );
    const replay = await fetch(
      "/api/google/callback?error=access_denied&state=" +
        url.searchParams.get("state"),
    );
    const status = await (await call("result", { account })).json();
    const videos = await call("videos", { account, kind: "likes" });
    return [
      url.hostname,
      url.searchParams.get("code_challenge_method"),
      url.searchParams.get("redirect_uri"),
      wrong.status,
      denied.status,
      replay.status,
      status.failed,
      (await (await call("result", { account })).json()).reason,
      (await denied.text()).includes("Connection failed"),
      videos.status,
    ];
  });
  assert.deepEqual(oauth, [
    "accounts.google.com",
    "S256",
    origin + "/api/google/callback",
    403,
    200,
    403,
    true,
    "denied",
    true,
    403,
  ]);
  // Exercise the view independently of live user consent. No Google traffic.
  await page.route("**/api/google", (r) =>
    r.fulfill({ json: { url: origin + "/connected.html" } }),
  );
  await page.route("**/api/result", (r) =>
    r.fulfill({
      json: {
        channel: {
          id: "UC" + "x".repeat(22),
          title: "Test channel",
          count: "5",
        },
      },
    }),
  );
  await page.route("**/api/videos", (r) => {
    const { kind, more } = r.request().postDataJSON();
    return r.fulfill({
      json: {
        rows: [
          {
            id: more ? "abcdefg1234" : "abcd1234567",
            title: kind + (more ? " second" : " first"),
            date: "2021-01-02",
          },
        ],
        more: !more,
        skipped: 0,
      },
    });
  });
  await click("Connect YouTube · Read only");
  await click("My uploads");
  await page.getByText("uploads first").waitFor();
  await click("Keep");
  await click("Load more");
  await page.getByText("uploads second").waitFor();
  await page.getByLabel("Video decision").selectOption("Keep");
  assert.equal(await page.locator(".videoList article").count(), 1);
  await click("Liked videos");
  await page.getByText("likes first").waitFor();
  await click("Review");
  await page.getByRole("link", { name: /Open video/ }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("Disconnect");
  assert.equal(await page.locator(".videoList").count(), 0);
  const options = [
    { id: "UC" + "a".repeat(22), title: "Personal" },
    { id: "UC" + "b".repeat(22), title: "Studio" },
  ];
  await page.route("**/api/result", (r) =>
    r.fulfill({ json: { choices: options } }),
  );
  await page.route("**/api/select-channel", (r) =>
    r.fulfill({ json: { channel: { ...options[1], uploadsOnly: true } } }),
  );
  await click("Connect YouTube · Read only");
  await page.getByRole("button", { name: /Studio · UC/ }).click();
  await page.getByText("My uploads").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Liked videos" }).count(),
    0,
  );
  await click("Disconnect");
  await page.unrouteAll();
  await page.route("**/api/mastodon", (r) =>
    r.fulfill({ json: { url: origin + "/connected.html" } }),
  );
  await page.route("**/api/result", (r) =>
    r.fulfill({
      json: {
        channel: {
          id: "7",
          mastodon: true,
          title: "@me@mastodon.social",
          count: 4,
          revoked: true,
        },
      },
    }),
  );
  await page.route("**/api/public-posts", (r) =>
    r.fulfill({
      json: {
        rows: [
          {
            id: "5",
            warning: true,
            text: "Flagged sample",
            date: "2020-05-01",
            url: "https://mastodon.social/@me/5",
          },
        ],
        skipped: 0,
        more: false,
      },
    }),
  );
  await click("Connect Mastodon · Profile");
  await click("Review my public posts");
  await page.getByText("Reveal flagged post").waitFor();
  assert.equal(await page.getByText("Flagged sample").count(), 0);
  await click("Reveal flagged post");
  await page.getByText("Flagged sample").waitFor();
  await click("Keep");
  await page.getByLabel("Public post filter").selectOption("Review");
  await page.getByText(/0 matches in 1 loaded/).waitFor();
  await click("Disconnect");
  await page.unrouteAll();
  await page.getByLabel("These are my own records.").check();
  await page.locator("[type=file]").setInputFiles({
    name: "comments.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "id,permalink,date,subreddit,body\na1,https://www.reddit.com/r/news/comments/a2/comment/a1/,2020-01-01,news,test history",
    ),
  });
  await click("Keep");
  await page.getByText(/Account closure & privacy requests/).click();
  await click("Track request");
  await page.getByLabel("Case status").selectOption("Sent");
  await page.getByText(/Account closure & privacy requests/).click();
  await page.locator("summary").filter({ hasText: "Encrypted vault" }).click();
  await page.getByLabel("Storage slot").selectOption("2")
  const pass = "test-only temporary phrase";
  await page.locator("[name=password]").fill(pass);
  await page.locator("[name=again]").fill(pass);
  await click("Save encrypted copy");
  await page.getByText(/Saved on this device/).waitFor();
  await click("Lock & sign out");
  await click("Sign in");
  await page.locator("summary").filter({ hasText: "Encrypted vault" }).click();
  await page.locator("[name=password]").fill(pass)
 await click("Unlock review")
 await page.getByText("No saved review on this device.").waitFor()
 await page.getByLabel("Storage slot").selectOption("2")
 await page.locator("[name=password]").fill("unrelated temporary phrase");
  await click("Unlock review");
  await page.getByText(/Vault unavailable/).waitFor();
  await page.locator("[name=password]").fill(pass);
  await click("Unlock review");
  await page.getByText("Undo Keep").waitFor();
  await page.getByText(/Account closure & privacy requests/).click();
  assert.equal(await page.getByLabel("Case status").inputValue(), "Sent");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.locator("summary").filter({ hasText: "Encrypted vault" }).click();
  page.once("dialog", (d) => d.accept());
  await click("Erase copy");
  await page.getByText(/Local copy erased/).waitFor();
  console.log(
    "Passkey, lock, login, vault, restored Keep and local erasure passed",
  );
} finally {
  await browser?.close();
  server.kill();
}
