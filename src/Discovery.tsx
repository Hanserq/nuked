import { useEffect, useState } from "react";
import {
  MapPin,
  Building2,
  Calendar,
  FolderGit2,
  Users,
  ExternalLink,
  Copy,
  Check,
  Search,
  AlertCircle,
} from "lucide-react";

type Profile = {
  handle: string;
  name: string;
  url: string;
  avatar?: string;
  bio?: string;
  location?: string;
  company?: string;
  joined?: string;
  repos?: number;
  followers?: number;
  accountType?: string;
  enriched?: boolean;
};

type SiteResult = {
  site: string;
  link?: string;
  query?: string;
  hint?: string;
  year?: string;
  kind?: string;
  status: string;
  detailsLimited?: boolean;
  profiles: Profile[];
};

type Entry = {
  term: string;
  stamp: number;
  result: SiteResult[];
};

function allowedAvatar(url: string | undefined, site: string) {
  if (!url) return "";
  if (site === "GitHub" && url.startsWith("https://avatars.githubusercontent.com/"))
    return url;
  if (site === "Bluesky" && url.startsWith("https://cdn.bsky.app/")) return url;
  return "";
}

function allowedProfileUrl(url: string) {
  return /^https:\/\/(github\.com\/|bsky\.app\/profile\/)[a-z0-9.-]+$/i.test(url)
    ? url
    : undefined;
}

function initialsOf(name: string, handle: string) {
  const source = (name || handle).trim().replace(/^@/, "");
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase() || "?";
}

function Avatar({
  src,
  name,
  handle,
  site,
}: {
  src?: string;
  name: string;
  handle: string;
  site: string;
}) {
  const [broken, setBroken] = useState(false);
  const safe = allowedAvatar(src, site);
  if (safe && !broken)
    return (
      <img
        className="avatar"
        src={safe}
        alt=""
        width={56}
        height={56}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    );
  return (
    <span className="avatar fallback" aria-hidden="true">
      {initialsOf(name, handle)}
    </span>
  );
}

function safeDecodeQuery(link: string | undefined) {
  if (!link?.startsWith("https://www.google.com/search?q=")) return "";
  try {
    return decodeURIComponent(
      link.replace("https://www.google.com/search?q=", ""),
    );
  } catch {
    return "";
  }
}

function ManualCard({ item }: { item: SiteResult }) {
  const [copied, setCopied] = useState(false);
  const safeLink = item.link?.startsWith("https://www.google.com/search?q=")
    ? item.link
    : undefined;
  const displayQuery = item.query || safeDecodeQuery(safeLink);
  async function copyQuery() {
    if (!displayQuery || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(displayQuery);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="manualCard">
      <div className="manualHead">
        <strong>{item.site}</strong>
        <span className="pill muted">Google search</span>
      </div>
      {displayQuery && <code className="queryPreview">{displayQuery}</code>}
      <div className="cardActions">
        {safeLink && (
          <a
            className="btnLink"
            href={safeLink}
            target="_blank"
            rel="noreferrer"
          >
            Search Google <ExternalLink size={14} />
          </a>
        )}
        {displayQuery && (
          <button type="button" onClick={copyQuery}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy query"}
          </button>
        )}
      </div>
    </div>
  );
}

export function Discovery({
  account,
  cloud = false,
  request,
}: {
  account: string;
  cloud?: boolean;
  request: (path: string, data: unknown) => Promise<any>;
}) {
  const [history, list] = useState<Entry[]>([]),
    [entry, show] = useState<Entry>(),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [save, remember] = useState(false);
  const [choices, mark] = useState<Record<string, string>>({});
  const [filterSite, setFilterSite] = useState("All");

  async function load(clear = false) {
    const response = await request("search-history", { account, clear });
    list(response.history);
  }
  useEffect(() => {
    load().catch(() => warn("Could not load saved searches."));
  }, [account]);

  async function run(form: FormData) {
    const term = String(form.get("term")).trim().replace(/^@/, "");
    if (term.length < 2) {
      warn("Enter at least 2 characters after removing @.");
      return;
    }
    const sites = form.getAll("sites");
    if (!sites.length) {
      warn("Choose at least one platform.");
      return;
    }

    setBusy(true);
    warn("");
    show(undefined);
    mark({});
    setFilterSite("All");
    try {
      const result: Entry = await request("discover", {
        account,
        term,
        save,
        sites,
        year: form.get("year"),
        kind: form.get("kind"),
        hint: form.get("hint"),
      });
      show(result);
      if ("saveFailed" in result && result.saveFailed)
        warn("Results loaded, but Firebase could not save this search.");
      else if ("saveSkipped" in result && result.saveSkipped)
        warn("Sites were unavailable, so this search was not saved.");
      else if (save)
        await load().catch(() => warn("Could not refresh your history."));
    } catch (e) {
      const code = (e as { status?: number })?.status;
      warn(
        code === 401 || code === 403
          ? "Your sign-in could not be verified. Sign out and sign back in."
          : code === 429
            ? "Too many searches. Wait a few seconds and retry."
            : code === 400
              ? (e as { field?: string }).field === "term"
                ? "Enter a name or username using letters or numbers."
                : "Check the optional clues, or leave them blank."
              : code && code >= 500
                ? "Nuked’s search service is unavailable. Your entries are still here. Try again shortly."
                : "Could not reach search. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const autoResults = entry?.result.filter((r) => r.status !== "manual") ?? [];
  const manualResults = entry?.result.filter((r) => r.status === "manual") ?? [];
  const totalProfiles = autoResults.reduce((n, r) => n + r.profiles.length, 0);
  const checkedCount = autoResults.filter((r) =>
    ["ok", "partial"].includes(r.status),
  ).length;

  const visibleAuto =
    filterSite === "All"
      ? autoResults
      : filterSite === "Manual"
        ? []
        : autoResults.filter((r) => r.site === filterSite);
  const showManual =
    manualResults.length > 0 &&
    (filterSite === "All" || filterSite === "Manual");

  return (
    <section className="discovery">
      <div hidden={!!entry}>
        <small>PUBLIC PROFILE SEARCH</small>
        <h2>Where do you appear?</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(new FormData(e.currentTarget));
          }}
        >
          <div className="searchBox">
            <Search size={18} aria-hidden="true" />
            <input
              required
              name="term"
              aria-label="Name or username"
              minLength={2}
              maxLength={70}
              placeholder="Your name or username"
              autoComplete="off"
            />
          </div>
          <fieldset disabled={busy}>
            <legend>
              Search automatically <span className="pill ok">Live preview</span>
            </legend>
            {["GitHub", "Bluesky"].map((site) => (
              <label key={site}>
                <input
                  type="checkbox"
                  name="sites"
                  value={site}
                  defaultChecked
                />{" "}
                {site}
              </label>
            ))}
          </fieldset>
          <fieldset disabled={busy}>
            <legend>
              Generate Google search links{" "}
              <span className="pill muted">Manual check</span>
            </legend>
            <p className="fieldNote">
              These platforms block automatic lookups without logging in. Nuked
              builds ready-made Google searches so you can check each one
              yourself.
            </p>
            {[
              "Facebook",
              "Instagram",
              "Snapchat",
              "YouTube",
              "X",
              "TikTok",
            ].map((site) => (
              <label key={site}>
                <input type="checkbox" name="sites" value={site} /> {site}
              </label>
            ))}
          </fieldset>
          <details>
            <summary>More clues (optional)</summary>
            <label>
              Old username, initials or numbers
              <input name="hint" maxLength={50} placeholder="e.g. rk7" />
            </label>
            <p>
              Matching handles appear first. Manual Google searches include
              this clue.
            </p>
            <label>
              Year joined GitHub (optional)
              <input
                name="year"
                type="number"
                min="1990"
                max={new Date().getFullYear()}
              />
            </label>
            <label>
              GitHub account type (optional)
              <select name="kind">
                <option value="">Any</option>
                <option value="user">Personal</option>
                <option value="org">Organization</option>
              </select>
            </label>
          </details>
          <div className="line">
            <button className="primary" disabled={busy}>
              {busy ? "Searching…" : "Find my profiles"}
            </button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={save}
              onChange={(e) => remember(e.target.checked)}
            />{" "}
            Save results to my account
          </label>
          {save && (
            <p>
              {cloud ? "Firebase" : "The local server"} keeps your last ten
              saved searches outside the encrypted vault. Your review choices
              last only for this search.
            </p>
          )}
        </form>
      </div>
      {error && (
        <p role="alert" className="alertBanner">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      {history.length > 0 && (
        <details>
          <summary>Saved searches ({history.length})</summary>
          <div className="historyList">
            {history.map((h, i) => (
              <button
                key={h.stamp + "-" + i}
                disabled={busy}
                onClick={() => {
                  show(h);
                  mark({});
                  setFilterSite("All");
                }}
              >
                {h.term} · {new Date(h.stamp).toLocaleDateString()}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm("Erase all saved public searches for this account?"))
                void load(true)
                  .then(() => show(undefined))
                  .catch(() => warn("Could not clear history."));
            }}
          >
            Clear search history
          </button>
        </details>
      )}
      {entry && (
        <div className="resultsView" aria-live="polite">
          <div className="line">
            <button
              onClick={() => {
                show(undefined);
                setFilterSite("All");
              }}
            >
              ← Edit search
            </button>
            <span className="mutedText">
              {new Date(entry.stamp).toLocaleString()}
            </span>
          </div>
          <h3>Possible matches for “{entry.term}”</h3>
          <div className="statsRow">
            <div className="statCard">
              <strong>{totalProfiles}</strong>
              <span>{totalProfiles === 1 ? "Profile found" : "Profiles found"}</span>
            </div>
            <div className="statCard">
              <strong>{checkedCount}</strong>
              <span>Auto-searched</span>
            </div>
            <div className="statCard">
              <strong>{manualResults.length}</strong>
              <span>Manual links</span>
            </div>
          </div>
          <p className="identityNote">
            Up to 8 matches per site. A matching name or photo is never proof of
            identity—open the profile to confirm before making changes.
          </p>
          {entry.result.length > 1 && (
            <div className="filterPills" role="tablist" aria-label="Filter results">
              <button
                type="button"
                aria-pressed={filterSite === "All"}
                onClick={() => setFilterSite("All")}
              >
                All ({entry.result.length})
              </button>
              {autoResults.map((r) => (
                <button
                  key={r.site}
                  type="button"
                  aria-pressed={filterSite === r.site}
                  onClick={() => setFilterSite(r.site)}
                >
                  {r.site} ({r.status === "unavailable" ? "!" : r.profiles.length})
                </button>
              ))}
              {manualResults.length > 0 && (
                <button
                  type="button"
                  aria-pressed={filterSite === "Manual"}
                  onClick={() => setFilterSite("Manual")}
                >
                  Manual ({manualResults.length})
                </button>
              )}
            </div>
          )}

          {visibleAuto.map(
            ({ site, status, profiles, hint, year, kind, detailsLimited }) => (
              <section key={entry.stamp + site} className="siteSection">
                <div className="siteHead">
                  <h4>{site}</h4>
                  <span
                    className={
                      "pill " + (status === "unavailable" ? "warn" : "ok")
                    }
                  >
                    {status === "unavailable"
                      ? "Unavailable — try later"
                      : profiles.length +
                        (profiles.length === 1 ? " match" : " matches") +
                        (status === "partial" ? " · partial" : "")}
                  </span>
                </div>
                {(year || kind) && (
                  <p className="mutedText">
                    Filtered by {year}{" "}
                    {kind === "org"
                      ? "organization"
                      : kind === "user"
                        ? "personal account"
                        : ""}
                  </p>
                )}
                {detailsLimited && (
                  <p className="rateNote">
                    <AlertCircle size={15} /> Extra GitHub details (name,
                    location, bio) are temporarily rate-limited—open each
                    profile to view full info.
                  </p>
                )}
                {status !== "unavailable" && profiles.length === 0 && (
                  <p className="emptyNote">
                    No public profiles matched this search on {site}.
                  </p>
                )}
                {profiles.length > 0 && (
                  <div className="profileGrid">
                    {profiles.map((p) => {
                      const safeUrl = allowedProfileUrl(p.url);
                      const hintHit =
                        !!hint &&
                        p.handle.toLowerCase().includes(hint.toLowerCase());
                      const exactHit = [p.name, p.handle].some(
                        (v) =>
                          v && v.toLowerCase() === entry.term.toLowerCase(),
                      );
                      const displayName = p.name || "@" + p.handle;
                      return (
                        <div className="profileCard" key={p.url}>
                          <div className="profileTop">
                            <Avatar
                              src={p.avatar}
                              name={p.name}
                              handle={p.handle}
                              site={site}
                            />
                            <div className="profileId">
                              <div className="profileNameRow">
                                <strong>{displayName}</strong>
                                {site === "GitHub" && p.accountType && (
                                  <span className="pill muted">
                                    {p.accountType === "org"
                                      ? "Org"
                                      : "Personal"}
                                  </span>
                                )}
                              </div>
                              <span className="profileHandle">@{p.handle}</span>
                            </div>
                          </div>
                          {p.bio && <p className="profileBio">{p.bio}</p>}
                          <div className="profileMeta">
                            {p.location ? (
                              <span>
                                <MapPin size={14} /> {p.location}
                              </span>
                            ) : (
                              site === "GitHub" &&
                              p.enriched && (
                                <span className="mutedText">
                                  <MapPin size={14} /> Location not public
                                </span>
                              )
                            )}
                            {p.company && (
                              <span>
                                <Building2 size={14} /> {p.company}
                              </span>
                            )}
                            {p.joined && (
                              <span>
                                <Calendar size={14} /> Joined {p.joined}
                              </span>
                            )}
                            {typeof p.repos === "number" && (
                              <span>
                                <FolderGit2 size={14} /> {p.repos}{" "}
                                {p.repos === 1 ? "repo" : "repos"}
                              </span>
                            )}
                            {typeof p.followers === "number" && (
                              <span>
                                <Users size={14} />{" "}
                                {p.followers.toLocaleString()} followers
                              </span>
                            )}
                          </div>
                          {(hintHit || exactHit) && (
                            <div className="matchTags">
                              {exactHit && (
                                <span className="pill ok">Exact match</span>
                              )}
                              {hintHit && (
                                <span className="pill ok">
                                  Handle includes “{hint}”
                                </span>
                              )}
                            </div>
                          )}
                          <div className="cardActions">
                            {safeUrl && (
                              <a
                                className="btnLink"
                                href={safeUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                View profile <ExternalLink size={14} />
                              </a>
                            )}
                            <button
                              type="button"
                              aria-pressed={!!choices[p.url]}
                              onClick={() =>
                                mark({
                                  ...choices,
                                  [p.url]: choices[p.url] ? "" : "mine",
                                })
                              }
                            >
                              {choices[p.url] ? "Undo" : "This is me"}
                            </button>
                          </div>
                          {choices[p.url] && (
                            <p className="guidanceBox">
                              Check that you’re signed in to this exact profile.{" "}
                              {site === "GitHub" ? (
                                <a
                                  href="https://github.com/settings/profile"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Edit your public GitHub profile ↗
                                </a>
                              ) : (
                                "Open your Bluesky profile and use Edit Profile to remove unwanted details."
                              )}{" "}
                              Nuked makes no changes.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ),
          )}

          {showManual && (
            <section className="siteSection">
              <div className="siteHead">
                <h4>Manual checks via Google</h4>
                <span className="pill muted">
                  {manualResults.length}{" "}
                  {manualResults.length === 1 ? "site" : "sites"}
                </span>
              </div>
              <p className="fieldNote">
                Facebook, Instagram, Snapchat, YouTube, X, and TikTok block
                automatic searches without logging in. Open these links to
                search each site yourself.
              </p>
              <div className="manualGrid">
                {manualResults.map((item) => (
                  <ManualCard key={item.site} item={item} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
