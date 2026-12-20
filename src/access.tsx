import {Discovery} from "./Discovery";
import { PublicPosts } from "./PublicPosts";
import { Videos } from "./videos";
const messages: Record<string, string> = {
  denied:
    "Google declined access or consent was cancelled. Start again with your approved tester account.",
  disabled:
    "Enable YouTube Data API v3 in the Google Cloud project and reconnect.",
  scope:
    "Google did not grant the exact read-only permission. Check the grant before retrying.",
  channel: "The active YouTube channel changed. Activity access was stopped.",
  noChannel:
    "Google authorized access but returned no YouTube channel. You can use the history links below without connecting again.",
  invalidProfile:
    "Google authorized access but did not provide a usable channel ID. No activity was loaded.",
  revoked: "Access expired or was revoked. Reconnect to continue.",
  unavailable:
    "The provider could not return this list. Check connectivity and quota before reconnecting.",
  authorization:
    "Authorization was cancelled or failed. Check the client credentials and OAuth test users.",
};
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { get, del, createStore, update,keys,delMany } from "idb-keyval";
import { seal, openBox, type Box } from "./vault";
import type { Item, Status } from "./history";
export type Session = { account: string; until: number; configured: boolean };
type Channel = {
  uploadsOnly?: boolean;
  mastodon?: boolean;
  revoked?: boolean;
  title: string;
  id: string;
  count: string;
};
export type Snapshot = { slot?:number;
  receipts?: import("./review").Receipt[];
  history?: import("./decisions").Change[];
  cases?: import("./cases").Case[];
  items: Item[];
  marks: Record<string, Status>;
  expires: number;
};
const store = createStore("nuked-local", "vaults");
export async function api(path: string, data: unknown = {}) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error();
  return response.json();
}
async function purge() {
  await store(
    "readwrite",
    (s) =>
      new Promise<void>((resolve, reject) => {
        const req = s.openCursor();
        req.onerror = () => reject();
        req.onsuccess = () => {
          const c = req.result;
          if (!c) {
            resolve();
            return;
          }
          if (c.value.expires <= Date.now()) c.delete();
          c.continue();
        };
      }),
  );
}
export function Access({
  children,
}: {
  children: (session: Session | null) => ReactNode;
}) {
  const [session, set] = useState<Session | null>(null);
  const [note, tell] = useState("");
  const [remaining, count] = useState(300);
  const [working, busy] = useState(false);
  const [choices, offer] = useState<Channel[]>([]);
  const [channel, show] = useState<Channel>();
  const [providerName, providerLabel] = useState("");
  const [waiting, poll] = useState(false);
  const [generation, bump] = useState(0);
  const active = useRef(0);
  useEffect(() => {
    if (!session) return;
    const ch = new BroadcastChannel("nuked-lock");
    ch.onmessage = () => {
      active.current++;
      set(null);
      show(undefined);
      offer([]);
      poll(false);
      tell("Session changed in another tab.");
      bump((x) => x + 1);
    };
    return () => ch.close();
  }, [session]);
  function invalidateOthers() {
    const c = new BroadcastChannel("nuked-lock");
    c.postMessage("lock");
    c.close();
  }
  function lock() {
    active.current++;
    set(null);
    show(undefined);
    offer([]);
    poll(false);
    tell("Workspace locked. Unsaved changes were cleared.");
    bump((x) => x + 1);
    if (session) invalidateOthers();
    if (session)
      void api("logout", { account: session.account }).catch(() => {});
  }
  useEffect(() => {
    const clean = () => void purge().catch(() => {});
    clean();
    const t = setInterval(clean, 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let last = Date.now();
    function check() {
      if (session)
        count(Math.max(0, Math.ceil((session.until - Date.now()) / 1000)));
      if (
        Date.now() - last >= 300000 ||
        (session && Date.now() >= session.until)
      )
        lock();
    }
    let pending = false;
    function reset(event: Event) {
      if (!event.isTrusted || document.hidden) return;
      check();
      last = Date.now();
      if (
        !session ||
        pending ||
        session.until <= last ||
        session.until - last > 285000
      )
        return;
      pending = true;
      const generation = active.current;
      void api("activity", { account: session.account })
        .then((result) => {
          if (
            generation === active.current &&
            Date.now() < session.until &&
            Number.isFinite(result.until)
          )
            set((current) =>
              current === session
                ? { ...session, until: result.until }
                : current,
            );
        })
        .catch(() => {})
        .finally(() => {
          pending = false;
        });
    }
    const tick = setInterval(check, 1000);
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    window.addEventListener("wheel", reset, { passive: true });
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(tick);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
      window.removeEventListener("wheel", reset);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session, generation]);
  async function auth(create: boolean) {
    invalidateOthers();
    const id = ++active.current;
    busy(true);
    tell("");
    try {
      const optionsJSON = await api(create ? "register" : "login");
      const credential = create
        ? await startRegistration({ optionsJSON })
        : await startAuthentication({ optionsJSON });
      if (active.current !== id) return;
      const result = await api("verify", credential);
      if (id === active.current) {
        count(300);
        set(result);
      }
    } catch {
      tell(
        "Passkey unavailable or cancelled. Use the local Nuked server and a supported authenticator.",
      );
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    if (!session || !waiting) return;
    let done = false;
    let checking = false;
    const checkResult = async () => {
      if (done || checking) return;
      checking = true;
      try {
        const result = await api("result", { account: session.account });
        if (done) return;
        if (result.choices) {
          offer(result.choices);
          poll(false);
          tell(
            result.partial
              ? "Choose from the first 50 channels."
              : "Choose which channel to review.",
          );
        }
        if (result.channel) {
          show(result.channel);
          poll(false);
          tell(
            result.channel.mastodon
              ? "Mastodon profile verified."
              : "YouTube connected. Google confirmed the channel above.",
          );
        }
        if (result.failed) {
          poll(false);
          tell(
            messages[result.reason] ??
              "Verification failed or cancelled. Check provider permissions before retrying.",
          );
        }
      } catch {
        if (!done) {
          tell("Could not reach Nuked. Retrying while the connection is open.");
        }
      } finally {
        checking = false;
      }
    };
    void checkResult();
    const timer = setInterval(checkResult, 2000);
    window.addEventListener("focus", checkResult);
    document.addEventListener("visibilitychange", checkResult);
    const timeout = setTimeout(() => {
      poll(false);
      tell("Connection timed out. Close the old provider tab and start again.");
    }, 120000);
    return () => {
      done = true;
      window.removeEventListener("focus", checkResult);
      document.removeEventListener("visibilitychange", checkResult);
      clearTimeout(timeout);
      clearInterval(timer);
    };
  }, [session?.account, waiting]);
  async function connect(provider: string) {
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      tell("Allow pop-ups for provider sign-in.");
      return;
    }
    popup.opener = null;
    const id = active.current;
    try {
      const result = await api(provider, { account: session?.account });
      if (active.current !== id) {
        popup.close();
        return;
      }
      popup.location.replace(result.url);
      poll(true);
      providerLabel(provider);
      tell("Finish in the provider tab, then return here.");
    } catch {
      popup.close();
      tell("Connection unavailable.");
    }
  }
  return (
    <>
      <section className="access">
        <div className="line">
          {session ? (
            <>
              <strong>
                Signed in · {session.account.slice(0, 8)} ·{" "}
                {Math.floor(remaining / 60)}:
                {String(remaining % 60).padStart(2, "0")}
              </strong>
              <button onClick={lock}>Lock & sign out</button>
            </>
          ) : (
            <>
              <strong>Private workspace</strong>
              <button disabled={working} onClick={() => auth(false)}>
                Sign in
              </button>
              <button disabled={working} onClick={() => auth(true)}>
                Create passkey
              </button>
            </>
          )}
        </div>
        {session && remaining <= 60 && (
          <p role="alert">
            Under one minute left. Save any work you want to keep.
          </p>
        )}
        {session && <Discovery key={session.account} account={session.account} request={api}/>}
        {session ? (
          <details><summary>Connected accounts</summary>
            <p>
              Locks after five minutes idle or 30 minutes total. Save changes
              before it locks. YouTube reads your channel name and public video
              count through this server. Mastodon registers a local app on
              mastodon.social, reads your profile and requests token revocation.
            </p>
            {choices.length > 0 && (
              <div>
                <h3>Choose a YouTube channel</h3>
                {choices.map((c) => (
                  <button
                    key={c.id}
                    disabled={working}
                    onClick={async () => {
                      const id = active.current;
                      busy(true);
                      try {
                        const result = await api("select-channel", {
                          account: session.account,
                          channel: c.id,
                        });
                        if (id === active.current) {
                          offer([]);
                          show(result.channel);
                          tell(
                            "Channel selected. Only its uploads can be reviewed.",
                          );
                        }
                      } catch {
                        if (id === active.current)
                          tell("Selection unavailable. Check your session.");
                      } finally {
                        busy(false);
                      }
                    }}
                  >
                    {c.title} · {c.id}
                  </button>
                ))}
              </div>
            )}
            {channel ? (
              <p>
                {channel.title} · {channel.id} ·{" "}
                {channel.count ?? "Unavailable"}{" "}
                {channel.mastodon ? "statuses" : "public videos"}
                {channel.mastodon &&
                  (channel.revoked
                    ? " · Token revoked"
                    : " · Check and revoke access in Mastodon settings.")}
              </p>
            ) : null}
            {channel?.mastodon && <PublicPosts account={session.account} />}
            {channel && !channel.mastodon && (
              <Videos
                account={session.account}
                channel={channel.id}
                uploadsOnly={channel.uploadsOnly}
                failed={(reason) => {
                  show(undefined);
                  offer([]);
                  tell(messages[reason] ?? messages.unavailable);
                  void api("disconnect", { account: session.account }).catch(
                    () => {},
                  );
                }}
              />
            )}
            {waiting && providerName === "google" && (
              <p>
                If Google shows 403, check that you chose the exact email listed
                in Google Cloud under Audience → Test users. Cancel here and
                start a fresh connection after changing the tester list.
              </p>
            )}
            {channel || waiting || choices.length > 0 ? (
              <button
                onClick={() => {
                  show(undefined);
                  offer([]);
                  poll(false);
                  tell(
                    "Cleared locally. Check provider permissions to revoke outstanding access.",
                  );
                  void api("disconnect", { account: session.account }).catch(
                    () => {},
                  );
                }}
              >
                {waiting ? "Cancel connection" : "Disconnect"}
              </button>
            ) : (
              <div className="line">
                <button onClick={() => connect("mastodon")}>
                  Connect Mastodon · Profile
                </button>
                {session.configured ? (
                  <button onClick={() => connect("google")}>
                    Connect YouTube · Read only
                  </button>
                ) : (
                  <p>
                    YouTube requires Google OAuth configuration on the server.
                  </p>
                )}{" "}
              </div>
            )}
            <a
              href="https://www.youtube.com/feed/history/comment_history"
              rel="noreferrer"
              target="_blank"
            >
              YouTube comment history ↗
            </a>
            {" · "}
            <a
              href="https://www.youtube.com/playlist?list=LL"
              rel="noreferrer"
              target="_blank"
            >
              Likes on YouTube ↗
            </a>
            {" · "}
            <a
              href="https://mastodon.social/oauth/authorized_applications"
              target="_blank"
              rel="noreferrer"
            >
              Mastodon permissions ↗
            </a>{" "}
            ·{" "}
            <a
              href="https://myaccount.google.com/connections"
              rel="noreferrer"
              target="_blank"
            >
              Manage Google permissions ↗
            </a>
          </details>
        ) : (
          <p>
            Sign in to find public profiles on GitHub and Bluesky. New here? Create a passkey. Signing in clears guest imports. Sign in first to save a review.
            Guest imports clear after five minutes idle or on reload.
          </p>
        )}
        <div role="status">{note}</div>
      </section>
      <div key={generation}>{children(session)}</div>
    </>
  );
}
export function Vault({
  session,
  value,
  restore,
}: {
  session: Session;
  value?: Snapshot;
  restore: (v: Snapshot) => void;
}) {
  const [note, tell] = useState("");
  const [busy, wait] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { account } = session;
 const [slot,pick]=useState(value?.slot??1)
 const [stored,slots]=useState<number[]>([])
 const slotId=(n:number)=>n===1?account:account+"."+n
 const names=[1,2,3,4,5]
 const binding=slotId(slot)
 function inventory(){
 void keys(store).then(keys=>slots(names.filter(n=>keys.includes(slotId(n))))).catch(()=>tell("Local storage is unavailable."))
 }
 useEffect(inventory,[account])

  async function run(mode: string) {
    const el = form.current!;
    const pass = new FormData(el).get("password") as string;
    if (
      mode === "all" && !confirm("Erase all five encrypted slots for this sign-in on this browser? This cannot be undone. Open records and downloads are unaffected."))return; if(mode === "erase" &&
      !confirm("Erase this encrypted copy? Any open records stay in memory.")
    )
      return;
    if (mode === "save" && pass !== new FormData(el).get("again")) {
      tell("Passphrases differ.");
      return;
    }
    el.reset();
    wait(true);
    tell("");
    try {
      const current = await api("session");
      if (current.account !== account || Date.now() >= session.until)
        throw Error();
      if(!form.current)return
 if(mode==="all"){
 await delMany(names.map(slotId),store)
 tell("All local slots erased. Clear any open review separately.")
 return
 }
 if (mode === "erase") {
        await del(binding, store);
        tell("Local copy erased.");
        return;
      }
      const old = await get<Box>(binding, store);
      if (mode === "save" && value) {
        if (old) {
          await openBox(binding, pass, old);
          if (
            !confirm(
              "Replace your previous encrypted snapshot with the current review?",
            )
          )
            return;
        }
        const box = await seal(binding, pass, {...value,slot}, value.expires);
        if (!form.current || Date.now() >= session.until) return;
        await update<Box>(
          binding,
          (existing) => {
            if (existing?.iv.toString() !== old?.iv.toString()) throw Error();
            return box;
          },
          store,
        );
        tell(
          "Saved on this device until " +
            new Date(value.expires).toLocaleString() +
            ". Save again after changes.",
        );
      } else {
        if (!old) {
          tell("No saved review on this device.");
          return;
        }
        const snapshot = await openBox(binding, pass, old);
        if (form.current && Date.now() < session.until) restore({...snapshot,slot});
      }
    } catch {
      tell(
        "Vault unavailable. Check your passphrase, browser storage and sign-in.",
      );
    } finally {
      inventory();wait(false);
    }
  }
  return (
    <details className="access">
      <summary>
        Encrypted vault · {value ? "Save review" : "Restore review"}
      </summary>
      <p>
        Five independent slots per login in this browser. Each expires seven days after
        import. Use a unique passphrase of 16+ characters. There is no password
        recovery.
      </p>
      <label>Storage slot{" "}<select value={slot} disabled={busy} onChange={e=>{form.current?.reset();tell("");pick(Number(e.target.value))}}>{names.map(n=><option value={n} key={n}>Slot {n} · {stored.includes(n)?"Saved":"Empty"}</option>)}</select></label>
 <form
        ref={form}
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          void run(value ? "save" : "restore");
        }}
      >
        <input
          required
          type="password"
          minLength={16}
          placeholder="Vault passphrase"
          name="password"
          autoComplete="off"
        />
        {value && (
          <input
            required
            type="password"
            placeholder="Repeat passphrase"
            name="again"
            autoComplete="off"
          />
        )}
        <button disabled={busy}>
          {value ? "Save encrypted copy" : "Unlock review"}
        </button>
        <button type="button" disabled={busy} onClick={() => run("erase")}>
          Erase copy
        </button>
      </form>
      {stored.length>1&&<button type="button" disabled={busy} onClick={()=>run("all")}>Erase all saved slots</button>}
 <div role="status">{note}</div>
    </details>
  );
}
