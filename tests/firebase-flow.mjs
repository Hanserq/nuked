import { chromium } from "playwright-core";
import { createServer } from "vite";
import { readFileSync } from "node:fs";

import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { getDoc, doc, setDoc, deleteDoc } from "firebase/firestore";
const projectId = "demo-nuked";
if (
  process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8087" ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
)
  throw Error("Use the isolated emulators");
const env = await initializeTestEnvironment({
  projectId,
  firestore: { rules: readFileSync("firestore.rules", "utf8") },
});
const account = (uid) =>
  env
    .authenticatedContext(uid, {
      email_verified: true,
      firebase: { sign_in_provider: "google.com", identities: {} },
    })
    .firestore();
const owner = doc(account("owner"), "searchHistory/owner"),
  other = doc(account("other"), "searchHistory/owner");
await assertSucceeds(setDoc(owner, { history: [] }));
await assertFails(getDoc(other));
await assertFails(setDoc(other, { history: [] }));
await assertFails(deleteDoc(other));
await assertFails(setDoc(owner, { history: Array(11).fill({}) }));
await assertSucceeds(deleteDoc(owner));
await env.cleanup();
console.log("Firestore ownership and limit passed");
const config = {
  projectId,
  apiKey: "fake-test-key",
  appId: "test-app",
  authDomain: "demo-nuked.firebaseapp.com",
};
const vite = await createServer({
  envFile: false,
  server: { host: "127.0.0.1", port: 4191, strictPort: true },
  define: {
    "import.meta.env.VITE_FIREBASE_CONFIG": JSON.stringify(
      JSON.stringify(config),
    ),
    "import.meta.env.VITE_HOSTED": '"true"',
  },
  plugins: [
    {
      name: "test-firebase",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/Cloud.tsx"))
          return code
            .replace(
              'location.origin === "https://nuked-sepia.vercel.app"',
              'location.origin === "http://127.0.0.1:4191"',
            )
            .replace(
              "const auth = app ? getAuth(app) : null;",
              `
 import {connectAuthEmulator} from "firebase/auth";
 import {connectFirestoreEmulator} from "firebase/firestore/lite";
 const auth=getAuth(app);
 connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});
 connectFirestoreEmulator(getFirestore(app),"127.0.0.1",8087);
 `,
            );
      },
    },
  ],
});
await vite.listen();
const b = await chromium.launch({ channel: "chrome", chromiumSandbox: true });
try {
  const p = await b.newPage({ viewport: { width: 375, height: 800 } });
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => console.error(e.message.slice(0, 120)));
  await p.route("**/api/cloud", (r) =>
    r.fulfill({
      json: {
        term: "Fixture",
        stamp: Date.now(),
        result: [{ site: "GitHub", status: "ok", profiles: [] }],
      },
    }),
  );
  await p.goto("http://127.0.0.1:4191/#/workspace");
  async function popup() {
    const win = p.waitForEvent("popup");
    await p.getByText("Continue with Google", { exact: true }).click();
    const w = await win;
    await w.waitForURL("http://127.0.0.1:9099/**", { timeout: 6000 });
    return w;
  }
  const first = await popup();
  await first.close();
  await p.getByText(/closed before Nuked/).waitFor();
  const w = await popup();
  w.setDefaultTimeout(5000);
  await w.waitForLoadState("domcontentloaded");
  await w.getByText(/Add new account/i).click();
  await w.locator("#email-input").fill("fixture@example.com");
  await w.getByRole("button", { name: /Sign in with Google/i }).click();
  await p.getByText("Signed in with Google", { exact: true }).waitFor();
  await p.getByLabel("Name or username").fill("Fixture");
  await p.getByLabel("Save results to my account").check();
  await p.getByText("Find my profiles", { exact: true }).click();
  await p.getByText("Saved searches (1)").waitFor();
  await p.reload();
  await p.getByText("Saved searches (1)").click();
  p.once("dialog", (d) => d.accept());
  await p.getByText("Clear search history").click();
  await p.getByText("Saved searches (1)").waitFor({ state: "detached" });
  await p.getByText("Sign out", { exact: true }).click();
  await p.getByText("Continue with Google", { exact: true }).waitFor();
  console.log(
    "Popup close, retry, simulated Google login, private save, reload, clear and sign-out passed",
  );
  await p.goto("http://127.0.0.1:4191/?signin=redirect#/workspace");
  await p.getByText("Continue with Google", { exact: true }).click();
  await p.waitForURL("http://127.0.0.1:9099/**");
  await p.getByText(/Add new account/i).click();
  await p.locator("#email-input").fill("second@example.com");
  await p.getByRole("button", { name: /Sign in with Google/i }).click();
  await p.getByText("Signed in with Google", { exact: true }).waitFor();
  console.log("Simulated same-tab return passed");
} finally {
  await b.close();
  await vite.close();
}
