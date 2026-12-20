import { useState, useEffect, useRef } from "react";
type Post = {
  id: string;
  text: string;
  date: string;
  url: string;
  warning: boolean;
  reply: boolean;
};
export function PublicPosts({ account }: { account: string }) {
  const [rows, save] = useState<Post[]>();
  const [more, next] = useState(false);
  const [skipped, skip] = useState(0);
  const [query, search] = useState("");
  const [filter, choose] = useState("All");
  const [marks, mark] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false);
  const [note, tell] = useState("");
  const [index, move] = useState(0);
  const [open, show] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function read() {
    const control = new AbortController();
    abort.current = control;
    tell("");
    wait(true);
    try {
      const response = await fetch("/api/public-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, more: !!rows }),
        signal: control.signal,
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (control.signal.aborted) return;
      save([
        ...new Map<string, Post>(
          [...(rows ?? []), ...data.rows].map((r) => [r.id, r]),
        ).values(),
      ]);
      next(data.more);
      skip(skipped + data.skipped);
    } catch {
      if (!control.signal.aborted)
        tell(
          "Public history is unavailable. You can still use Mastodon directly.",
        );
    } finally {
      wait(false);
    }
  }
  const visible = (rows ?? []).filter(
    (r) =>
      (filter === "All" ||
        filter === marks[r.id] ||
        (filter === "Replies" && r.reply)) &&
      r.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const last = Math.max(0, Math.ceil(visible.length / 4) - 1),
    page = Math.min(index, last);
  return (
    <section className="videoList">
      <p>
        Read up to 20 public posts at a time from this verified profile. Boosts
        and private messages are excluded. Choices last until disconnect or
        lock.
      </p>
      {busy ? (
        <p role="status">Loading posts…</p>
      ) : (
        (!rows || more) && (
          <button onClick={read}>
            {rows ? "Load older posts" : "Review my public posts"}
          </button>
        )
      )}
      <div role="status">{note}</div>
      {rows && (
        <>
          <div className="line">
            <input
              type="search"
              aria-label="Search public posts"
              placeholder="Search loaded posts"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
            <select
              aria-label="Public post filter"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                move(0);
              }}
            >
              {["All", "Replies", "Keep", "Review"].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <p>
            {visible.length} matches in {rows.length} loaded · {skipped}{" "}
            excluded from returned pages. Older posts may be unavailable.
          </p>
          {visible.slice(page * 4, page * 4 + 4).map((r) => (
            <article key={r.id}>
              <div>
                <small>
                  {r.date} · {r.reply ? "Reply" : "Post"}
                </small>
                {(!r.warning || open === r.id) && (
                  <p>{open === r.id ? r.text : r.text.slice(0, 180)}</p>
                )}
                {(r.warning || r.text.length > 180) && (
                  <button onClick={() => show(open === r.id ? "" : r.id)}>
                    {open === r.id
                      ? "Collapse"
                      : r.warning
                        ? "Reveal flagged post"
                        : "Read more"}
                  </button>
                )}
              </div>
              <aside>
                {marks[r.id] === "Review" && (
                  <a href={r.url} target="_blank" rel="noreferrer">
                    Open original ↗
                  </a>
                )}
                {marks[r.id] ? (
                  <button onClick={() => mark({ ...marks, [r.id]: "" })}>
                    Undo {marks[r.id]}
                  </button>
                ) : (
                  ["Keep", "Review"].map((m) => (
                    <button
                      key={m}
                      onClick={() => mark({ ...marks, [r.id]: m })}
                    >
                      {m}
                    </button>
                  ))
                )}
              </aside>
            </article>
          ))}
          <div className="line">
            <button disabled={!page} onClick={() => move(page - 1)}>
              Previous
            </button>
            <button disabled={page === last} onClick={() => move(page + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
