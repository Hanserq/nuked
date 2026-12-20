import { chromium } from "playwright-core";
import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";
import { randomUUID } from "node:crypto";
const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  undefined,
  "http://localhost:4174/api/google/callback",
);
const { codeChallenge } = await client.generateCodeVerifierAsync();
const url = client.generateAuthUrl({
  scope: ["https://www.googleapis.com/auth/youtube.readonly"],
  state: randomUUID(),
  code_challenge: codeChallenge,
  code_challenge_method: CodeChallengeMethod.S256,
  prompt: "select_account consent",
  access_type: "online",
});
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
try {
  const page = await browser.newPage({ locale: "en-US" });
  const response = await page
    .goto(url, { waitUntil: "domcontentloaded", timeout: 18000 })
    .catch(() => null);
  if (!response) {
    console.log("Google authorization endpoint unavailable");
    process.exitCode = 1;
  } else {
    await page.waitForTimeout(1000);
    const body = await page.locator("body").innerText();
    const error = body.match(
      /redirect_uri_mismatch|invalid_client|access_denied|deleted_client|invalid_request/i,
    );
    const ok =
      new URL(page.url()).hostname === "accounts.google.com" &&
      /Sign in[\s\S]*to continue to nuked/i.test(body);
    console.log({
      status: response.status(),
      googleSignInReached: ok,
      issue: error?.[0] || null,
    });
    if (!ok) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
