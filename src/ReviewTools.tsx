import { useState, useEffect, useRef } from "react";
import type { Item, Status } from "./history";
import {
  compare,
  shortlist,
  downloadText,
  type Receipt,
  type Outcome,
} from "./review";
type Props = { items: Item[]; marks: Record<string, Status> };
export function Guided({
  items,
  marks,
  offset,
  close,
  finish,
  hidden,
}: Props & {
  offset: number;
  hidden: boolean;
  close: () => void;
  finish: (receipt: Receipt) => void;
}) {
  const [batch] = useState(() => shortlist(items, marks, offset));
  const [lines, set] = useState<Receipt["lines"]>([]);
  const [opened, visit] = useState(false);
  const [visible, show] = useState(!hidden);
  const row = batch[lines.length];
  function decide(outcome: Outcome) {
    if (!row || marks[row.id] !== "Review") return;
    const next = [...lines, { id: row.id, outcome }];
    if (next.length === batch.length) {
      finish({ when: Date.now(), lines: next });
      return;
    }
    set(next);
    visit(false);
    show(!hidden);
  }
  return (
    <section className="info enter">
      <small>REDDIT / GUIDED REVIEW</small>
      <h1>Check the original</h1>
      <p role="status">
        Item {lines.length + 1} of {batch.length} · All filters paused.
        Decisions apply when this list finishes or you save and exit.
      </p>
      <progress max={batch.length} value={lines.length} />
      <div className="panel">
        <small>
          r/{row.community} · {row.date} · {row.kind}
        </small>
        {visible ? (
          <p className="original">{row.text}</p>
        ) : (
          <button onClick={() => show(true)}>Reveal excerpt</button>
        )}
        <a
          className="primary"
          href={row.url}
          target="_blank"
          rel="noreferrer"
          onClick={() => visit(true)}
        >
          Open original on Reddit ↗
        </a>
        <p>
          Verify the account and compare the text. Any removal happens on
          Reddit. Record only what you did.
        </p>
        <div className="line">
          <button onClick={() => decide("Kept")}>Keep this item</button>
          <button onClick={() => decide("Skipped")}>Skip</button>
          <button disabled={!opened} onClick={() => decide("Changed")}>
            Text changed
          </button>
          <button disabled={!opened} onClick={() => decide("Unavailable")}>
            Unavailable
          </button>
          <button disabled={!opened} onClick={() => decide("Reported removed")}>
            I removed this on Reddit
          </button>
        </div>
      </div>
      <div className="line">
        <button onClick={close}>Discard local draft</button>
        <button
          disabled={!lines.length}
          onClick={() => finish({ when: Date.now(), lines })}
        >
          Save and exit
        </button>
      </div>
    </section>
  );
}
export function Comparer({ items, marks }: Props) {
  const [rows, load] = useState<ReturnType<typeof compare>>([]);
  const [busy, wait] = useState(false);
  const [error, tell] = useState("");
  const [filter, choose] = useState("");
  const [page, move] = useState(0);
  const worker = useRef<Worker | null>(null);
  const timer = useRef(0);
  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
  }
  useEffect(() => cancel, []);
  function read(files: FileList) {
    if (
      !confirm(
        "Compare only exports from the same account. Do these files belong to the same Reddit account?",
      )
    )
      return;
    cancel();
    wait(true);
    tell("");
    load([]);
    move(0);
    choose("");
    const w = new Worker(new URL("./import.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    function stop(message: string) {
      cancel();
      wait(false);
      tell(message);
    }
    timer.current = window.setTimeout(
      () => stop("Comparison timed out."),
      10000,
    );
    w.onerror = () => stop("File unavailable.");
    w.onmessage = ({ data }) => {
      if (worker.current !== w) return;
      if (data.error) return stop(data.error);
      load(compare(items, marks, data.rows));
      stop("");
    };
    w.postMessage(Array.from(files));
  }
  const matched = rows.filter((x) => !filter || x.result === filter);
  return (
    <details className="access">
      <summary>Compare with a newer export</summary>
      <p>
        Check your labeled records against a later posts.csv or comments.csv.
        Files are compared locally by ID. Missing records do not prove deletion.
        No decisions are changed.
      </p>
      {busy ? (
        <button
          onClick={() => {
            cancel();
            wait(false);
          }}
        >
          Cancel comparison
        </button>
      ) : (
        <label className="primary upload">
          Compare files
          <input
            disabled={!Object.keys(marks).length}
            aria-label="Newer export"
            type="file"
            multiple
            accept=".csv"
            onChange={(e) => {
              if (e.target.files?.length) read(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      )}
      {!Object.keys(marks).length && <p>Mark an item first.</p>}
      <div role="alert">{error}</div>
      {rows.length > 0 && (
        <>
          <div className="line">
            <select
              aria-label="Comparison status"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                move(0);
              }}
            >
              <option value="">All {rows.length} decisions</option>
              {[...new Set(rows.map((r) => r.result))].map((s) => (
                <option key={s} value={s}>
                  {s} · {rows.filter((r) => r.result === s).length}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                downloadText(
                  JSON.stringify(
                    {
                      checked: new Date(),
                      source: "User-supplied export, unverified",
                      rows,
                    },
                    null,
                    2,
                  ),
                  "comparison.json",
                  "application/json",
                )
              }
            >
              Export comparison
            </button>
            <button onClick={() => load([])}>Clear comparison</button>
          </div>
          {matched.slice(page * 5, page * 5 + 5).map((r) => (
            <p key={r.id}>
              {r.id} · {r.mark} · <strong>{r.result}</strong>
            </p>
          ))}
          <div className="line">
            <button disabled={!page} onClick={() => move(page - 1)}>
              Previous results
            </button>
            <button
              disabled={(page + 1) * 5 >= matched.length}
              onClick={() => move(page + 1)}
            >
              Next results
            </button>
          </div>
        </>
      )}
    </details>
  );
}
