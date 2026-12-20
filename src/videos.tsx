import { useState } from "react";
type Video = { id: string; title: string; date: string };
type Kind = "uploads" | "likes";
export function Videos({
  account,
  channel,
  uploadsOnly,
  failed,
}: {
  account: string;
  channel: string;
  uploadsOnly?: boolean;
  failed: (reason: string) => void;
}) {
  const [kind, choose] = useState<Kind>();
  const [rows, save] = useState<Video[]>([]);
  const [query, search] = useState("");
  const [more, next] = useState(false);
  const [skipped, skip] = useState(0);
  const [working, wait] = useState(false);
  const [page, move] = useState(0);
  const [filter, filterBy] = useState("All");
  const [marks, set] = useState<Record<string, string>>({});
  async function read(source: Kind, append = false) {
    wait(true);
    try {
      const response = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, channel, kind: source, more: append }),
        signal: AbortSignal.timeout(11500),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.failed) {
        failed(data.reason);
        return;
      }
      const combined: Video[] = append ? [...rows, ...data.rows] : data.rows;
      save(Array.from(new Map(combined.map((row) => [row.id, row])).values()));
      skip((append ? skipped : 0) + data.skipped);
      next(data.more);
      choose(source);
      if (!append) {
        move(0);
        search("");
        filterBy("All");
      }
    } catch {
      failed("unavailable");
    } finally {
      wait(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      r.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All" || marks[kind + r.id] === filter),
  );
  const last = Math.max(0, Math.ceil(visible.length / 5) - 1);
  const current = Math.min(page, last);
  return (
    <section className="videoList">
      <p>
        Confirm this is your channel before loading activity. Each request reads
        up to 25 items. Keep and Review apply to this session only.
      </p>
      <div className="line">
        <button
          disabled={working}
          aria-pressed={kind === "uploads"}
          onClick={() => read("uploads")}
        >
          My uploads
        </button>
        {!uploadsOnly && (
          <button
            disabled={working}
            aria-pressed={kind === "likes"}
            onClick={() => read("likes")}
          >
            Liked videos
          </button>
        )}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://www.youtube.com/feed/history/comment_history"
        >
          Comment history ↗
        </a>
      </div>
      {working && (
        <p role="status">Checking the channel and loading activity…</p>
      )}
      {kind && (
        <>
          <p>
            {kind === "likes"
              ? "Current likes · Dates show video publication, not when you liked them."
              : "Upload playlist · Dates reflect playlist entries. Public video count may differ."}{" "}
            {rows.length} loaded · {skipped} unavailable on returned pages.
          </p>
          <div className="line">
            <input
              type="search"
              aria-label="Search video titles"
              placeholder="Search loaded titles"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
            <select
              aria-label="Video decision"
              value={filter}
              onChange={(e) => {
                filterBy(e.target.value);
                move(0);
              }}
            >
              <option>All</option>
              <option>Keep</option>
              <option>Review</option>
            </select>
          </div>
          {visible.slice(current * 5, current * 5 + 5).map((row) => {
            const key = kind + row.id;
            return (
              <article key={key}>
                <div>
                  <small>{row.date}</small>
                  <p>{row.title}</p>
                </div>
                <aside>
                  {marks[key] === "Review" && (
                    <a
                      href={"https://www.youtube.com/watch?v=" + row.id}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open video ↗
                    </a>
                  )}
                  {marks[key] ? (
                    <button onClick={() => set({ ...marks, [key]: "" })}>
                      Undo {marks[key]}
                    </button>
                  ) : (
                    ["Keep", "Review"].map((label) => (
                      <button
                        key={label}
                        onClick={() => set({ ...marks, [key]: label })}
                      >
                        {label}
                      </button>
                    ))
                  )}
                </aside>
              </article>
            );
          })}
          <div className="line">
            <span>
              {visible.length} matches · {current + 1}/{last + 1}
            </span>
            <button disabled={!current} onClick={() => move(current - 1)}>
              Previous
            </button>
            <button
              disabled={current === last}
              onClick={() => move(current + 1)}
            >
              Next
            </button>
            {more && (
              <button disabled={working} onClick={() => read(kind, true)}>
                Load more
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
