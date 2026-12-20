import {
  ArrowUpRight,
  ArrowRight,
  BookmarkCheck,
  Search,
  MessageCircle,
  ShieldCheck,
  FileText,
  Feather,
} from "lucide-react";
export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <small>PUBLIC PROFILE SEARCH</small>
          <h1>
            Find your
            <br />
            public profiles<span>.</span>
          </h1>
          <p>
            Search GitHub and Bluesky by name or username. Check which profiles are yours and see how to update them.
          </p>
          <a className="primary" href="#/workspace">
            Find my profiles <ArrowRight />
          </a>
          <div className="hint">
            <ShieldCheck size={18} /> Google sign-in · Read-only search
          </div>
        </div>
        <div className="art" aria-hidden="true">
          <div className="orbit" />
          <div className="orbit second" />
          <div className="paper back" />
          <div className="paper">
            <MessageCircle size={50} fill="currentColor" />
            <i />
            <i />
            <i />
            <i />
            <b>✳</b>
          </div>
          <div className="seal">
            <BookmarkCheck size={55} />
          </div>
          <Feather className="feather" size={50} />
          <em>✦</em>
        </div>
      </section>
      <div className="steps">
        {(
          [
            [FileText, "Sign in", "Continue with Google."],
            [Search, "Find profiles", "Search by name or handle."],
            [
              BookmarkCheck,
              "Choose what stays",
              "Keep it or revisit the original.",
            ],
          ] as const
        ).map(([Icon, title, desc], i) => (
          <a key={i} href={["#/workspace", "#/guide", "#/privacy"][i]}>
            <Icon />
            <div>
              <strong>{String(title)}</strong>
              <p>{String(desc)}</p>
            </div>
            <ArrowUpRight />
          </a>
        ))}
      </div>
    </>
  );
}
const copy = {
  about: [
    "Why we built Nuked",
    "People change faster than their online histories.",
    "A joke from school, a public reply or an old location can carry a different meaning years later. We want people to be able to find those moments without reading every thread again.",
    "You decide what stays",
    "A family story and an outdated opinion might share the same words. That’s why every decision starts with the original text. You can leave with everything intact.",
    "How we measure success",
    "You know what you reviewed, which memories you protected and what still needs your attention.",
  ],
  privacy: [
    "Privacy & security",
    "Your files stay in this browser.",
    "Public searches send your name or handle to GitHub and Bluesky. Optional history saves the last ten searches and profile matches in Firebase for Google accounts or on the local server for passkey accounts until cleared, separate from your encrypted vault. Nuked reads selected files in a local worker. It discards unused columns, including IP addresses. The sign-in server stores a random account ID and passkey verification data. Optional YouTube access uses a temporary Google token on the server to read channel details. Uploads and liked videos are requested separately, held in memory and excluded from encrypted snapshots. Mastodon registers a local OAuth app, checks your profile and attempts token revocation. If requested, the server also fetches public posts for the verified Mastodon profile. Photo previews stay on this device. Check permissions at the provider if verification fails. A web host can still receive normal page requests and network metadata.",
    "What persists",
    "The installed app caches static files for offline use. History stays in memory unless you save an encrypted browser snapshot. Each account has five save slots. Copies expire seven days after intake. Save changes before the session locks after five idle minutes or thirty minutes total. Cleanup runs when Nuked is open. Reset the workspace before leaving a shared device. Downloads, screenshots, browser history and original exports remain outside Nuked’s control.",
    "Where trust changes",
    "Opening an original takes you to Reddit under your current login. Verify the account and content before acting. Keep is a local label and cannot prevent changes on Reddit.",
  ],
  guide: [
    "How it works",
    "Start with a copy of your Reddit data.",
    "Request your data in Reddit settings. Unzip the download on your device. Choose posts.csv and comments.csv together, or just one. Use files from one account per session.",
    "Review a smaller set",
    "Search for a phrase, community or year. Mark an item Keep to exclude it from Review. Undo Keep before adding it to your list. Every count refers to imported records only.",
    "Check the source",
    "Open each original from Review. On Reddit check the account, open the item menu and choose an action. Return here to record a removal yourself. Nuked cannot verify it or restore deleted content.",
  ],
  install: [
    "Install Nuked",
    "Keep your workspace one tap away.",
    "Open this website over HTTPS in a supported browser. Installation saves the app shell. Reopening the app starts a new session if the old one was closed.",
    "iPhone or iPad",
    "In Safari, use Share, then Add to Home Screen. Choose Open as Web App if offered.",
    "Android or desktop",
    "Open Chrome’s menu and choose Install app or Add to Home screen. Load once online before working offline. Opening originals needs internet access.",
  ],
  terms: [
    "Terms of use",
    "Review only your own history.",
    "Only use files you have the right to access. Nuked cannot verify ownership of an offline export. Do not use it to investigate another person.",
    "Check before removing",
    "Exports can be incomplete or outdated. Review originals and save anything important first. Provider actions can be irreversible and copies may remain elsewhere.",
    "Limits",
    "This independent tool is unaffiliated with Reddit. It provides no guarantee of discovery, removal or recovery. Your provider’s rules apply when you visit its website.",
  ],
  help: [
    "Help center",
    "Answers for your review session.",
    "Can I use a ZIP? Extract it first. Only UTF-8 Reddit CSV files up to 5 MB and 20,000 rows each are supported. A missing column or unsupported link stops the entire import.",
    "Can I review other services?",
    "Guided review includes all items marked Review, even outside your filters. Compare a newer export to spot edits. Missing items do not prove deletion. Request drafts and calendar reminders are downloads you control. Only Reddit exports support local search. You can switch accounts by clearing your workspace first.",
    "Where did my decisions go?",
    "Reloading or closing can clear this session. Sign in before importing to save an encrypted copy, or download a report before leaving. It lists identifiers, choices and recent decision times without the original text.",
  ],
};
export function Info({ page }: { page: string }) {
  const [title, intro, body, h2, p, h3, p2] =
    copy[page as keyof typeof copy] ?? copy.help;
  return (
    <section className="info">
      <small>NUKED / {page.toUpperCase()}</small>
      <h1>{title}</h1>
      <h2>{intro}</h2>
      <p>{body}</p>
      <h2>{h2}</h2>
      <p>{p}</p>
      <h2>{h3}</h2>
      <p>{p2}</p>
      {page === "help" && (
        <p>
          <a
            href="https://www.youtube.com/feed/history/comment_history"
            target="_blank"
            rel="noreferrer"
          >
            YouTube comment history ↗
          </a>{" "}
          ·{" "}
          <a
            href="https://support.reddithelp.com/hc/en-us/articles/360043483071-How-do-I-delete-a-post"
            target="_blank"
            rel="noreferrer"
          >
            Reddit removal guide ↗
          </a>
        </p>
      )}
      <a className="primary" href="#/workspace">
        Open workspace <ArrowRight />
      </a>
    </section>
  );
}
