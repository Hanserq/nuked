import Papa from "papaparse";
export type Item = {
  id: string;
  kind: "Post" | "Comment";
  date: string;
  text: string;
  community: string;
  url: string;
};
export type Status = "Keep" | "Review" | "Reported";
export const limit = 5 * 1024 * 1024;
export function parseHistory(data: string): Item[] {
  const { data: rows, errors } = Papa.parse<string[]>(data, {
    delimiter: ",",
    skipEmptyLines: true,
  });
  const keys = rows.shift()?.map((k) => k.trim().toLowerCase()) ?? [];
  const post = keys.includes("title");
  if (
    errors.length ||
    new Set(keys).size !== keys.length ||
    !["id", "date", "body", "permalink", "subreddit"].every((k) =>
      keys.includes(k),
    ) ||
    !rows.length ||
    rows.length > 20000
  )
    throw Error(
      "Expected Reddit posts.csv or comments.csv with 1–20,000 rows.",
    );
  const ids = new Set();
  return rows.map((row, i) => {
    const get = (key: string) => row[keys.indexOf(key)]?.trim() ?? "";
    const raw = get("id").replace(post ? /^t3_/ : /^t1_/, "");
    const id = (post ? "p" : "c") + raw;
    const path = get("permalink")
      .replace(/^https:\/\/(?:www\.|old\.)?reddit\.com/i, "")
      .split(/[?#]/)[0];
    const match = path.match(
      /^\/r\/([\w-]+)\/comments\/([a-z0-9]+)(?:\/[^/\\\s]*)?(?:\/([a-z0-9]+))?\/?$/i,
    );
    const date = get("date").slice(0, 10);
    const text = [get("title"), get("body")].filter(Boolean).join("\n");
    if (
      row.length !== keys.length ||
      !match ||
      match[1].toLowerCase() !== get("subreddit").toLowerCase() ||
      (post ? match[2] : match[3]) !== raw ||
      ids.has(id) ||
      !text ||
      text.length > 50000 ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw Error(
        "Unsupported or duplicate record at row " +
          (i + 2) +
          ". No changes made.",
      );
    ids.add(id);
    return {
      id,
      kind: post ? "Post" : "Comment",
      text,
      date,
      community: match[1],
      url:
        "https://www.reddit.com/r/" +
        match[1] +
        "/comments/" +
        match[2] +
        "/_/" +
        (post ? "" : raw + "/"),
    };
  });
}
