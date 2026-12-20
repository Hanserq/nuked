import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  chromiumSandbox: true,
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e));
  await p.goto("http://localhost:4174");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  for (const width of [1280, 375, 320]) {
    await p.setViewportSize({ width, height: 800 });
    for (const route of [
      "",
      "about",
      "privacy",
      "guide",
      "help",
      "terms",
      "install",
      "workspace",
    ]) {
      await p.goto("http://localhost:4174/#/" + route);
      await p.waitForTimeout(25);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        route + " " + width,
      );
    }
  }
  await p.getByRole("checkbox").check();
  await p.locator("[type=file]").setInputFiles({
    name: "comments.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'id,permalink,date,subreddit,body\na1,https://www.reddit.com/r/news/comments/a2/comment/a1/,2020-01-01,news,"past, history"',
    ),
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByText("Find by remembered words").click();
  await p.getByLabel("Remembered words").fill("history past");
  await click("Search locally");
  await p.getByText(/2 matched/).waitFor();
  await click("Protect");
  await p.getByText(/No remaining matches/).waitFor();
  await p.getByText("Find by remembered words").click();
  await click("Undo Keep");
  await p.getByLabel("Hide excerpts").check();
  assert.equal(await p.getByText("past, history").count(), 0);
  await click("Reveal excerpt");
  await p.getByText("past, history").waitFor();
  await p.getByText("Community, dates & personal information").click();
  await p.getByLabel("Exact community").selectOption("news");
  await p.getByLabel("Exclude phrase").fill("history");
  await p.getByText("No matching items here.").waitFor();
  await click("Clear filters");
  await click("Keep");
  await click("Undo Keep");
  await click("Review");
  await p.getByRole("button", { name: /Guide me through/ }).click();
  assert.equal(
    await p
      .getByRole("button", { name: "I removed this on Reddit" })
      .isEnabled(),
    false,
  );
  await click("Keep this item");
  await p.getByText(/Review receipts/).waitFor();
  await p.getByText("Compare with a newer export").click();
  p.once("dialog", (d) => d.accept());
  await p.getByLabel("Newer export").setInputFiles({
    name: "comments.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "id,permalink,date,subreddit,body\na1,https://www.reddit.com/r/news/comments/a2/comment/a1/,2020-01-01,news,updated",
    ),
  });
  await p.getByText("ca1 · Keep · Edited").waitFor();
  await click("Undo Keep");
  await click("Review");
  await click("Review 1");
  await click("I removed it");
  await click("Reported 1");
  await click("Undo Reported");
  await click("Reset");
  await click("Clear session");
  await click("Review photos");
  await p
    .getByLabel("Select photos")
    .setInputFiles(["public/192.png", "public/512.png"]);
  await p.getByRole("button", { name: "Review", exact: true }).first().click();
  await click("Keep entire album");
  await p.getByText("2 of 2 protected").waitFor();
  await click("Release album rule");
  await click("Undo Review");
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  p.once("dialog", (d) => d.accept());
  await click("Leave photos");
  await click("Manage requests without importing");
  await p.getByText(/Account closure & privacy requests/).click();
  await p.getByLabel("Service").selectOption("Discord");
  await p.getByLabel("Request", { exact: true }).selectOption("erasure");
  await click("Track request");
  await p.getByLabel("Follow up", { exact: false }).fill("2027-03-18");
  const download = p.waitForEvent("download");
  await click("Save calendar reminder");
  assert.equal((await download).suggestedFilename(), "private-follow-up.ics");
  await p.context().setOffline(true);
  await p.reload();
  await p.getByRole("checkbox").check();
  assert.deepEqual(errors, []);
  console.log(
    "Desktop and mobile routes, decisions, reset and offline shell passed",
  );
} finally {
  await browser.close();
}
