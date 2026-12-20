import test from "node:test";
import assert from "node:assert/strict";
import { parseHistory } from "../src/history.ts";
const csv =
  'id,permalink,date,ip,subreddit,body\na1,https://www.reddit.com/r/art/comments/b2/comment/a1/,2021-10-01 10:00:00 UTC,discard,art,"hello,\nworld"';
test("Reddit CSV keeps multiline text and omits IP", () => {
  const [item] = parseHistory(csv);
  assert.equal(item.text, "hello,\nworld");
  assert.ok(!JSON.stringify(item).includes("discard"));
  assert.equal(item.url, "https://www.reddit.com/r/art/comments/b2/_/a1/");
});
test("posts and comments have separate identifiers", () => {
  const post = csv
    .replace("body", "title,body")
    .replace("comment/a1/", "")
    .replace("a1,", "b2,")
    .replace('"hello', 'post,"hello');
  assert.equal(parseHistory(post)[0].id, "pb2");
});
test("reject foreign hosts, duplicate records, bad dates and mismatched IDs", () => {
  for (const bad of [
    csv.replace("reddit.com", "other.example"),
    csv + "\n" + csv.slice(csv.indexOf("\n") + 1),
    csv.replace("10-01", "02-31"),
    csv.replace("a1,", "a2,"),
  ])
    assert.throws(() => parseHistory(bad));
});
