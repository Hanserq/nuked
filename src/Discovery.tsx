import { useEffect, useState } from "react";
type Profile = { handle: string; name: string; url: string };
type Entry = {
  term: string;
  stamp: number;
  result: {
    site: string;
    link?: string;
    hint?: string;
    year?: string;
    kind?: string;
    status: string;
    profiles: Profile[];
  }[];
};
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
          <div className="line">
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
            <legend>Search automatically</legend>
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
            <legend>Open a separate Google search</legend>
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
              Matching handles appear first. Separate Google searches include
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
          <p>
            Only selected automatic sites receive your query now. Google gets it
            when you open a separate search.
          </p>
          <label>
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
      {error && <p role="alert">{error}</p>}
      {history.length > 0 && (
        <details>
          <summary>Saved searches ({history.length})</summary>
          {history.map((h, i) => (
            <button
              key={h.stamp + "-" + i}
              disabled={busy}
              onClick={() => {
                show(h);
                mark({});
              }}
            >
              {h.term} · {new Date(h.stamp).toLocaleDateString()}
            </button>
          ))}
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
        <div aria-live="polite">
          <button onClick={() => show(undefined)}>← Edit search</button>
          <h3>Possible matches for “{entry.term}”</h3>
          <p>
            {new Date(entry.stamp).toLocaleString()} · Up to eight per site. A
            name match alone cannot confirm identity.
          </p>
          <strong>
            {entry.result.reduce((n, r) => n + r.profiles.length, 0)}{" "}
            suggestions ·{" "}
            {
              entry.result.filter((r) => ["ok", "partial"].includes(r.status))
                .length
            }{" "}
            sites checked
          </strong>
          {entry.result.map(
            ({ site, status, profiles, link, hint, year, kind }) =>
              status === "manual" ? (
                <article key={site}>
                  <a
                    href={
                      link?.startsWith("https://www.google.com/search?q=")
                        ? link
                        : undefined
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Search {site} via Google ↗
                  </a>{" "}
                  · Not checked
                </article>
              ) : (
                <details
                  key={entry.stamp + site}
                  open={entry.result[0]?.site === site}
                >
                  <summary>
                    {site} ·{" "}
                    {status === "unavailable"
                      ? "Unavailable — try later"
                      : profiles.length +
                        " matches" +
                        (status === "partial" ? " · partial results" : "")}
                  </summary>
                  {status !== "unavailable" && profiles.length === 0 && (
                    <p>No public profiles matched this search.</p>
                  )}
                  {(year || kind) && (
                    <p>
                      Filtered by {year}{" "}
                      {kind === "org"
                        ? "organization"
                        : kind === "user"
                          ? "personal account"
                          : ""}
                    </p>
                  )}
                  {profiles.map((p) => (
                    <article key={p.url}>
                      <div className="line">
                        <a
                          href={
                            /^https:\/\/(github\.com\/|bsky\.app\/profile\/)[a-z0-9.-]+$/i.test(
                              p.url,
                            )
                              ? p.url
                              : undefined
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {p.name} @{p.handle} ↗
                        </a>
                        <button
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
                      <p>
                        {hint &&
                        p.handle.toLowerCase().includes(hint.toLowerCase())
                          ? "Username contains “" + hint + "”. "
                          : null}
                        {[p.name, p.handle].some(
                          (v) => v.toLowerCase() === entry.term.toLowerCase(),
                        )
                          ? "Exact name or handle match"
                          : site + " suggested this profile for your search."}
                      </p>
                      {choices[p.url] && (
                        <p>
                          Check that you’re signed in to this exact profile.{" "}
                          {site === "GitHub" ? (
                            <a
                              href="https://github.com/settings/profile"
                              target="_blank"
                              rel="noreferrer"
                            >
                              Edit your public profile and remove unwanted
                              details ↗
                            </a>
                          ) : (
                            <>
                              Open your Bluesky profile and use Edit Profile to
                              clear unwanted details.
                            </>
                          )}{" "}
                          Nuked makes no changes.
                        </p>
                      )}
                    </article>
                  ))}
                </details>
              ),
          )}
        </div>
      )}
    </section>
  );
}
