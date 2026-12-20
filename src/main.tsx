import {Cloud} from "./Cloud";
import { Photos } from "./Photos";
import { Finder } from "./Finder";
import { Guided, Comparer } from "./ReviewTools";
import { downloadText, type Receipt } from "./review";
import { decide, record, type Change } from "./decisions";
import { Cases, type Case } from "./cases";
import { signals } from "./signals";
import { Access, Vault, type Snapshot, type Session } from "./access";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Menu,
  X,
  FileUp,
  ArrowUpRight,
  Download,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { Home, Info } from "./pages";
import type { Item, Status } from "./history";
import "./style.css";
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Offline installation unavailable"));
const route = () => location.hash.slice(2).split("/")[0] || "home";
function App() {
  const [page, set] = useState(route);
  const [menu, toggle] = useState(false);
  useEffect(() => {
    const change = () => {
      set(route());
      toggle(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = "Nuked · " + page.charAt(0).toUpperCase() + page.slice(1);
    document.querySelector("main")?.focus();
  }, [page]);
  return (
    <>
      <header>
        <a className="brand" href="#/">
          <img width="35" height="35" alt="" src="/192.png" />
          Nuked
        </a>
        <nav className={menu ? "show" : ""} onClick={() => toggle(false)}>
          {Object.entries({
            guide: "How it works",
            about: "About us",
            privacy: "Privacy",
            help: "Help",
            install: "Install",
          }).map(([id, label]) => (
            <a
              key={id}
              aria-current={page === id ? "page" : undefined}
              href={"#/" + id}
            >
              {label}
            </a>
          ))}
        </nav>
        <a className="primary" href="#/workspace">
          Workspace <ArrowUpRight size={17} />
        </a>
        <button
          className="menu"
          aria-label="Menu"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <main tabIndex={-1}>
        {page !== "workspace" && (
          <div key={page} className="enter">
            {page === "home" ? <Home /> : <Info page={page} />}
          </div>
        )}
        <div hidden={page !== "workspace"}>
          <Cloud><Access>
            {(session) => (
              <Workspace key={session?.account ?? "guest"} session={session} />
            )}
          </Access></Cloud>
        </div>
      </main>
      <footer>
        <span>© Nuked</span>
        <a href="#/about">About</a>
        <a href="#/privacy">Privacy</a>
        <a href="#/terms">Terms</a>
        <a href="#/help">Help</a>
      </footer>
    </>
  );
}
function Workspace({ session }: { session: Session | null }) {
  const [photos, viewPhotos] = useState(false);
  const [initial, init] = useState<Snapshot>();
  useEffect(
    () => () => {
      worker.current?.terminate();
      window.clearTimeout(timer.current);
    },
    [],
  );
  function restore(snapshot: Snapshot) {
    init(snapshot);
    load(snapshot.items);
  }
  useEffect(() => {
    if (!initial) return;
    const t = window.setTimeout(
      () => {
        load([]);
        init(undefined);
      },
      Math.max(0, initial.expires - Date.now()),
    );
    return () => window.clearTimeout(t);
  }, [initial]);
  const [items, load] = useState<Item[]>([]);
  const [own, confirmOwn] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const worker = useRef<Worker | null>(null);
  const timer = useRef(0);
  function stop() {
    window.clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current = null;
    wait(false);
  }
  function read(files: FileList) {
    stop();
    fail("");
    wait(true);
    const w = new Worker(new URL("./import.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    timer.current = window.setTimeout(() => {
      stop();
      fail("Import timed out. Try a smaller file.");
    }, 10000);
    w.onerror = () => {
      stop();
      fail("Cannot read files. Try again.");
    };
    w.onmessage = ({ data }) => {
      if (worker.current !== w) return;
      stop();
      if (data.error) fail(data.error);
      else
        restore({
          items: data.rows,
          marks: {},
          expires: Date.now() + 7 * 86400000,
        });
    };
    w.postMessage(Array.from(files));
  }
  if (photos) return <Photos leave={() => viewPhotos(false)} />;
  if (initial && !items.length)
    return (
      <section className="info">
        <h1>My requests</h1>
        <Cases
          cases={initial.cases ?? []}
          setCases={(cases) => init({ ...initial, cases })}
          protectedItems={0}
        />
        {session && (
          <Vault session={session} value={initial} restore={restore} />
        )}
        <button
          onClick={() => {
            if (confirm("Leave requests and clear unsaved changes?"))
              init(undefined);
          }}
        >
          Leave requests
        </button>
      </section>
    );
  if (items.length)
    return (
      <Library
        items={items}
        session={session}
        initial={initial!}
        clear={() => {
          load([]);
          init(undefined);
          confirmOwn(false);
        }}
      />
    );
  return (
    <section className="info enter">
      {session && !busy && <Vault session={session} restore={restore} />}
      <small>WORKSPACE / REDDIT</small>
      <h1>Bring your history.</h1>
      <div className="line">
        <button disabled={busy} onClick={() => viewPhotos(true)}>
          Review photos
        </button>
        <button
          disabled={busy}
          onClick={() =>
            restore({
              items: [],
              marks: {},
              cases: [],
              expires: Date.now() + 7 * 86400000,
            })
          }
        >
          Manage requests without importing
        </button>
      </div>
      <p>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://www.reddit.com/settings/data-request"
        >
          Request your Reddit data ↗
        </a>
        , unzip it and select one or both files from the same account.
      </p>
      <div className="panel">
        <FileUp size={35} />
        <h2>posts.csv &amp; comments.csv</h2>
        <p>UTF-8 · Up to 5 MB and 20,000 rows per file</p>
        <label>
          <input
            type="checkbox"
            disabled={busy}
            checked={own}
            onChange={(e) => confirmOwn(e.target.checked)}
          />{" "}
          These are my own records.
        </label>
        {busy ? (
          <button onClick={stop}>Cancel import</button>
        ) : (
          <label className={"primary upload " + (!own ? "disabled" : "")}>
            Choose files
            <input
              type="file"
              multiple
              accept=".csv"
              disabled={!own}
              onChange={(e) => {
                if (e.target.files?.length) read(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
        <div role="alert">{error}</div>
      </div>
      <p className="hint">
        <ShieldCheck /> Files stay local. Reloading clears unsaved changes.
      </p>
    </section>
  );
}
function Library({
  items,
  clear,
  session,
  initial,
}: {
  items: Item[];
  clear: () => void;
  session: Session | null;
  initial: Snapshot;
}) {
  const [marks, save] = useState<Record<string, Status>>(initial.marks);
  const [guided, guide] = useState(false);
  const [receipts, archive] = useState<Receipt[]>(initial.receipts ?? []);
  const pendingCount = Object.values(marks).filter(
    (x) => x === "Review",
  ).length;
  const [reviewOffset, setGroup] = useState(0);
  const offset = reviewOffset < pendingCount ? reviewOffset : 0;
  function clearFilters() {
    filterSensitive(false);
    setCommunity("");
    omit("");
    setFrom("");
    setThrough("");
    choose("");
    type("");
    search("");
    move(0);
    select("All");
  }
  function finish(receipt: Receipt) {
    let current = marks,
      changes = history;
    for (const status of ["Keep", "Reported"] as const) {
      const ids = receipt.lines
        .filter(
          (x) =>
            x.outcome === (status === "Keep" ? "Kept" : "Reported removed"),
        )
        .map((x) => x.id);
      const result = decide(current, ids, status);
      if (result.event.ids.length) {
        current = result.marks;
        changes = record(changes, result.event);
      }
    }
    save(current);
    log(changes);
    archive([receipt, ...receipts].slice(0, 30));
    guide(false);
  }
  const [cases, setCases] = useState<Case[]>(initial.cases ?? []);
  const [community, setCommunity] = useState("");
  const [hidden, conceal] = useState(false);
  const [exclude, omit] = useState("");
  const [sensitive, filterSensitive] = useState(false);
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [tab, select] = useState("All");
  const [query, search] = useState("");
  const [year, choose] = useState("");
  const [kind, type] = useState("");
  const [index, move] = useState(0);
  const [expanded, expand] = useState("");
  const [reset, ask] = useState(false);
  const found = items.filter(
    (r) =>
      (!sensitive || (!marks[r.id] && signals(r.text).length > 0)) &&
      (!community || r.community.toLowerCase() === community) &&
      (!exclude.trim() ||
        !r.text.toLowerCase().includes(exclude.trim().toLowerCase())) &&
      (!from || r.date >= from) &&
      (!through || r.date <= through) &&
      (!kind || r.kind === kind) &&
      r.date.startsWith(year) &&
      (r.text + " " + r.community)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const group = (t: string) =>
    t === "All" ? found : found.filter((r) => marks[r.id] === t);
  const list = group(tab);
  const last = Math.max(0, Math.ceil(list.length / 5) - 1),
    page = Math.min(index, last);
  const [history, log] = useState<Change[]>(initial.history ?? []);
  const eligible = list
    .filter((r) => !marks[r.id] || marks[r.id] === "Review")
    .map((r) => r.id);
  function apply(ids: string[], status?: Status) {
    const result = decide(marks, ids, status);
    if (!result.event.ids.length) return;
    save(result.marks);
    log(record(history, result.event));
  }
  function mark(id: string, status?: Status) {
    apply([id], status);
  }
  function protect() {
    const pending = eligible.filter((id) => marks[id] === "Review").length;
    if (
      confirm(
        "Keep " +
          eligible.length +
          " matching items across all pages? This removes " +
          pending +
          " from Review. Nothing changes on Reddit.",
      )
    )
      apply(eligible, "Keep");
  }
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            created: new Date(),
            source: "Reddit · self-reported decisions only",
            decisions: Object.entries(marks),
            recentChanges: history,
            receipts,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "nuked-report.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  if (guided)
    return (
      <Guided
        offset={offset}
        items={items}
        marks={marks}
        close={() => guide(false)}
        finish={finish}
        hidden={hidden}
      />
    );
  return (
    <section className="library enter">
      <div className="line">
        <small>REDDIT / {items.length} IMPORTED</small>
        <button
          disabled={
            !Object.keys(marks).length && !history.length && !receipts.length
          }
          onClick={download}
        >
          <Download size={16} />
          Report
        </button>
        <button onClick={() => ask(true)}>Reset</button>
      </div>
      {reset && (
        <div role="alert" className="panel">
          Clear all imported history and choices from this session? Reddit is
          unaffected. <button onClick={() => ask(false)}>Cancel</button>
          <button onClick={clear}>Clear session</button>
        </div>
      )}
      <h1>My history</h1>
      <div className="overview">
        <div>
          <small>COVERAGE</small>
          <strong>
            {items[items.length - 1].date} – {items[0].date}
          </strong>
        </div>
        {["Post", "Comment"].map((k) => (
          <button
            key={k}
            onClick={() => {
              clearFilters();
              type(k);
            }}
          >
            {items.filter((i) => i.kind === k).length} {k.toLowerCase()}s
          </button>
        ))}
      </div>
      {pendingCount > 0 && (
        <div className="line">
          {pendingCount > 50 && (
            <label>
              Review group{" "}
              <select
                value={offset}
                onChange={(e) => setGroup(Number(e.target.value))}
              >
                {Array.from(
                  { length: Math.ceil(pendingCount / 50) },
                  (_, i) => (
                    <option key={i} value={i * 50}>
                      {i * 50 + 1}–{Math.min(pendingCount, i * 50 + 50)} of{" "}
                      {pendingCount}
                    </option>
                  ),
                )}
              </select>
            </label>
          )}
          <button
            className="primary"
            onClick={() => {
              guide(true);
              window.scrollTo(0, 0);
            }}
          >
            Guide me through {Math.min(pendingCount - offset, 50)}{" "}
            {pendingCount - offset === 1 ? "item" : "items"}
          </button>
          <span>From the full Review list</span>
        </div>
      )}
      {receipts.length > 0 && (
        <details className="access">
          <summary>Review receipts · {receipts.length}</summary>
          <p>
            Up to 30 local lists. Outcomes are self-reported and remain separate
            from later changes.
          </p>
          {receipts.map((r) => (
            <details key={r.when}>
              <summary>
                {new Date(r.when).toLocaleString()} · {r.lines.length} items
              </summary>
              {r.lines.map((l) => (
                <p key={l.id}>
                  {l.id} · {l.outcome}
                </p>
              ))}
              <button
                onClick={() =>
                  downloadText(
                    JSON.stringify(
                      { source: "Self-reported · Reddit", ...r },
                      null,
                      2,
                    ),
                    "receipt.json",
                    "application/json",
                  )
                }
              >
                Download receipt
              </button>
            </details>
          ))}
        </details>
      )}
      <Comparer key={history[0]?.when ?? 0} items={items} marks={marks} />
      {session && (
        <Vault
          session={session}
          value={{ ...initial, marks, cases, history, receipts }}
          restore={() => {}}
        />
      )}
      <Cases
        cases={cases}
        setCases={setCases}
        protectedItems={Object.values(marks).filter((x) => x === "Keep").length}
      />
      <details className="access">
        <summary>Community, dates &amp; personal information</summary>
        <div className="line">
          <select
            aria-label="Exact community"
            value={community}
            onChange={(e) => {
              setCommunity(e.target.value);
              move(0);
            }}
          >
            <option value="">All communities</option>
            {[...new Set(items.map((r) => r.community.toLowerCase()))]
              .sort()
              .map((name) => (
                <option value={name} key={name}>
                  r/{name}
                </option>
              ))}
          </select>
          <input
            aria-label="Exclude phrase"
            type="search"
            placeholder="Exclude a phrase"
            value={exclude}
            onChange={(e) => {
              omit(e.target.value);
              move(0);
            }}
          />
        </div>
        <p>
          Use Keep all to protect matching records in this import. Exclusions
          only hide results.
        </p>
        <div className="line">
          <label>
            From{" "}
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                move(0);
              }}
            />
          </label>
          <label>
            Through{" "}
            <input
              type="date"
              value={through}
              onChange={(e) => {
                setThrough(e.target.value);
                move(0);
              }}
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={sensitive}
            onChange={(e) => {
              filterSensitive(e.target.checked);
              move(0);
              select("All");
            }}
          />
          Find possible contact or location details in undecided items
        </label>
        <p>
          Local text patterns can miss details or match unrelated numbers.
          Review each result yourself.
        </p>
      </details>
      <div className="filters">
        <input
          type="search"
          aria-label="Search"
          placeholder="Phrase or community"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          <option value="">All years</option>
          {[...new Set(items.map((r) => r.date.slice(0, 4)))].map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label="Type"
          value={kind}
          onChange={(e) => {
            type(e.target.value);
            move(0);
          }}
        >
          <option value="">All types</option>
          <option>Comment</option>
          <option>Post</option>
        </select>
      </div>
      <Finder
        key={JSON.stringify([
          sensitive,
          community,
          exclude,
          from,
          through,
          kind,
          year,
          query,
          hidden,
          tab,
        ])}
        rows={list}
        marks={marks}
        mark={mark}
        hidden={hidden}
      />
      <div className="tabs">
        {["All", "Review", "Keep", "Reported"].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => {
              select(t);
              if (t !== "All") filterSensitive(false);
              move(0);
            }}
          >
            {t} {group(t).length}
          </button>
        ))}
      </div>
      <p className="hint">
        {tab === "Review"
          ? "Check the account and remove manually on Reddit. Mark only actions you completed."
          : tab === "Reported"
            ? "Self-reported removals. Reddit has not verified them."
            : "Keep excludes items from Review. Reloading clears unsaved decisions. Reports include IDs, decisions and recent timestamps."}
      </p>
      <div className="line">
        <button onClick={protect} disabled={!eligible.length}>
          Keep all {eligible.length} eligible matches
        </button>
        <button onClick={clearFilters}>Clear filters</button>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={hidden}
          onChange={(e) => {
            conceal(e.target.checked);
            expand("");
          }}
        />
        Hide excerpts
      </label>
      {community && <p>Only r/{community}</p>}
      {from && through && from > through && (
        <p role="alert">Choose an end date on or after the start date.</p>
      )}
      {history.length > 0 && (
        <details className="access">
          <summary>Recent decisions · {history.length} changes</summary>
          <p>
            The report includes up to 200 recent changes or 50,000 affected IDs.
            These are local decisions only.
          </p>
          {history.slice(0, 5).map((entry, i) => (
            <p key={i}>
              {new Date(entry.when).toLocaleString()} · {entry.status} ·{" "}
              {entry.ids.length} {entry.ids.length === 1 ? "item" : "items"}
            </p>
          ))}
        </details>
      )}
      {!list.length && <p>No matching items here.</p>}
      {list.slice(page * 5, page * 5 + 5).map((r) => (
        <article key={r.id}>
          <div>
            <small>
              r/{r.community} · {r.date} · {r.kind}
            </small>
            <p>
              {sensitive && (
                <strong>
                  {signals(r.text).join(" · ")}
                  <br />
                </strong>
              )}
              {expanded === r.id
                ? r.text
                : hidden
                  ? null
                  : r.text.slice(0, 150)}
              {(hidden || r.text.length > 150) && (
                <button onClick={() => expand(expanded === r.id ? "" : r.id)}>
                  {hidden
                    ? expanded === r.id
                      ? "Hide excerpt"
                      : "Reveal excerpt"
                    : expanded === r.id
                      ? "Less"
                      : "… More"}
                </button>
              )}
            </p>
          </div>
          <aside>
            {marks[r.id] === "Reported" && (
              <a href={r.url} target="_blank" rel="noreferrer">
                Recheck original ↗
              </a>
            )}
            {marks[r.id] === "Review" && tab === "Review" && (
              <>
                <a href={r.url} target="_blank" rel="noreferrer">
                  Open original ↗
                </a>
                <button onClick={() => mark(r.id, "Reported")}>
                  I removed it
                </button>
              </>
            )}
            {marks[r.id] && (
              <button onClick={() => mark(r.id)}>Undo {marks[r.id]}</button>
            )}
            {!marks[r.id] && (
              <button onClick={() => mark(r.id, "Review")}>Review</button>
            )}
            {(!marks[r.id] || marks[r.id] === "Review") && (
              <button onClick={() => mark(r.id, "Keep")}>Keep</button>
            )}
          </aside>
        </article>
      ))}
      <div className="line">
        <span aria-live="polite">
          {list.length} results · Page {page + 1} of {last + 1}
        </span>
        <button
          aria-label="Previous"
          disabled={!page}
          onClick={() => move(page - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Next"
          disabled={page === last}
          onClick={() => move(page + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
