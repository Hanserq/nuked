import { useState, useRef, useEffect } from "react";
import type { Item, Status } from "./history";
import { validMatch, type Match } from "./rank";
export function Finder({
  rows,
  marks,
  mark,
  hidden,
}: {
  rows: Item[];
  marks: Record<string, Status>;
  mark: (id: string, status: Status) => void;
  hidden: boolean;
}) {
  const [query, edit] = useState("");
  const [results, publish] = useState<(Match & { row: Item })[]>();
  const [error, tell] = useState("");
  const [busy, wait] = useState(false);
  const [context, toggle] = useState(false);
  const [index, move] = useState(0);
  const [reveal, show] = useState("");
  const worker = useRef<Worker | null>(null),
    timer = useRef(0);
  const pool = rows.filter((row) => !marks[row.id]);
  function stop() {
    clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current = null;
  }
  useEffect(() => stop, []);
  function run() {
    stop();
    publish(undefined);
    wait(true);
    tell("");
    move(0);
    show("");
    const texts = pool.map((row) => row.text.slice(0, 4000));
    const w = new Worker(new URL("./rank.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    function fail(message: string) {
      stop();
      wait(false);
      tell(message);
    }
    timer.current = window.setTimeout(
      () => fail("Timed out. Narrow the date range."),
      10000,
    );
    w.onerror = () => fail("Search unavailable. Use the phrase field instead.");
    w.onmessage = ({ data }) => {
      if (worker.current !== w) return;
      if (data.error) return fail(data.error);
      const matches: Match[] = data.matches;
      if (
        !Array.isArray(matches) ||
        matches.length > pool.length ||
        new Set(matches.map((m) => m?.index)).size !== matches.length ||
        !matches.every((m) => validMatch(m, texts))
      )
        return fail("Could not validate results.");
      publish(matches.map((m) => ({ ...m, row: pool[m.index] })));
      toggle(matches.length > 0 && matches.every((m) => m.context));
      stop();
      wait(false);
    };
    w.postMessage({ texts, query });
  }
  const remaining = results?.filter((m) => !marks[m.row.id]) ?? [];
  const list = remaining.filter((m) => m.context === context);
  const last = Math.max(0, Math.ceil(list.length / 4) - 1);
  const page = Math.min(index, last);
  return (
    <details
      className="access"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          stop();
          wait(false);
          publish(undefined);
          edit("");
          show("");
        }
      }}
    >
      <summary>Find by remembered words</summary>
      <p>
        Search {pool.length} undecided items in the current filters. Uses the
        first 4,000 characters of each item locally. More matching words rank
        higher, with rarer words breaking ties. No AI or cloud service.
      </p>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <input
          aria-label="Remembered words"
          maxLength={180}
          placeholder="Up to 12 words, any order"
          required
          value={query}
          disabled={busy}
          onChange={(e) => {
            edit(e.target.value);
            publish(undefined);
            tell("");
          }}
        />
        <button disabled={!pool.length || busy || !query.trim()}>
          Search locally
        </button>
        {busy && (
          <button
            type="button"
            onClick={() => {
              stop();
              wait(false);
            }}
          >
            Cancel
          </button>
        )}
      </form>
      <div role="alert">{error}</div>
      {results && (
        <>
          <div className="line">
            {[false, true].map((flag) => (
              <button
                key={String(flag)}
                aria-pressed={context === flag}
                onClick={() => {
                  toggle(flag);
                  move(0);
                  show("");
                }}
              >
                {flag ? "Check context" : "Word matches"}{" "}
                {remaining.filter((m) => m.context === flag).length}
              </button>
            ))}
          </div>
          <p>
            {context
              ? "Possible quotes, disagreement or sarcasm. Check the original meaning."
              : "A word match tells you nothing about intent."}
          </p>
          {!list.length && <p>No remaining matches in this group.</p>}
          {list
            .slice(page * 4, page * 4 + 4)
            .map(({ row, start, end, hits }) => (
              <article key={row.id}>
                <div>
                  <small>
                    {row.date} · r/{row.community} · {hits} matched
                  </small>
                  {hidden && reveal !== row.id ? (
                    <button onClick={() => show(row.id)}>Reveal match</button>
                  ) : (
                    <p>
                      {start > 60 ? "…" : ""}
                      {row.text.slice(Math.max(0, start - 60), start)}
                      <mark>{row.text.slice(start, end)}</mark>
                      {row.text.slice(end, end + 80)}
                      {row.text.length > end + 80 ? "…" : ""}
                    </p>
                  )}
                </div>
                <aside>
                  <button onClick={() => mark(row.id, "Keep")}>Protect</button>
                  <button onClick={() => mark(row.id, "Review")}>
                    Add to review
                  </button>
                </aside>
              </article>
            ))}
          {last > 0 && (
            <div className="line">
              <button disabled={page === 0} onClick={() => move(page - 1)}>
                Earlier matches
              </button>
              <button disabled={page === last} onClick={() => move(page + 1)}>
                More matches
              </button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
