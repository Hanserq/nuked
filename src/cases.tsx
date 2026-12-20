import { downloadText, reminder } from "./review";
import { useState } from "react";
const providers = {
  Discord: {
    warning:
      "Check server ownership and transfer any servers you want to preserve before closing your account.",
    url: "https://support.discord.com/hc/en-us/articles/212500837-How-to-Delete-your-Discord-Account",
    access:
      "https://support.discord.com/hc/en-us/articles/360004027692-Requesting-a-Copy-of-your-Data",
  },
  X: {
    warning:
      "Download your archive before deactivation. Review the provider’s reactivation period and connected apps.",
    url: "https://help.x.com/en/managing-your-account/how-to-deactivate-x-account",
    access:
      "https://help.x.com/en/managing-your-account/how-to-download-your-x-archive",
  },
  Tinder: {
    warning:
      "Request your data first. Check subscription cancellation separately with the billing provider.",
    url: "https://www.help.tinder.com/hc/en-us/articles/6956972185229-Delete-your-Tinder-account",
    access:
      "https://www.help.tinder.com/hc/en-us/articles/115005626726-Requesting-a-copy-of-your-personal-data",
  },
  Reddit: {
    warning:
      "Posts and comments can remain after account deletion. Review them first.",
    url: "https://support.reddithelp.com/hc/en-us/articles/204579509-How-do-I-delete-my-account",
    access: "https://www.reddit.com/settings/data-request",
  },
  YouTube: {
    warning:
      "Channel deletion can permanently remove videos, comments, playlists and history. Check the channel carefully.",
    url: "https://support.google.com/youtube/answer/55759",
    access: "https://takeout.google.com/",
  },
};
const checks = [
  "I control this account and checked the active profile.",
  "I moved dependent logins and checked subscriptions, purchases and balances.",
  "I exported what I need and checked pending requests.",
  "I reviewed protected content and understand what could be lost.",
];
const stages = [
  "Draft",
  "Sent",
  "Acknowledged",
  "Needs information",
  "Partial",
  "Refused",
  "Confirmed by company",
  "Unresolved",
];
export type Case = {
  id: string;
  provider: keyof typeof providers;
  request: string;
  status: string;
  follow: string;
  events?: { status: string; when: number }[];
};
export function Cases({
  cases,
  setCases,
  protectedItems,
}: {
  cases: Case[];
  setCases: (v: Case[]) => void;
  protectedItems: number;
}) {
  const [provider, choose] = useState<keyof typeof providers>("Reddit");
  const [request, change] = useState("access");
  const [checked, set] = useState<string[]>([]);
  const info = providers[provider];
  const due = cases.filter(
    (c) => c.follow && new Date(c.follow + "T00:00:00").getTime() <= Date.now(),
  ).length;
  const draft =
    "To the " +
    provider +
    " privacy team, I am requesting " +
    ({
      access: "a copy of my personal data for this account",
      correction: "a correction to inaccurate information in my account",
      erasure: "the erasure of my personal data where applicable",
      restriction: "a restriction on processing of my personal data",
    }[request] ?? "a review of my account") +
    ". Please confirm receipt and explain how I can verify my identity securely.";

  return (
    <details className="access">
      <summary>
        Account closure &amp; privacy requests · {cases.length} tracked{" "}
        {due > 0 && " · " + due + " due"}
      </summary>
      <div className="line">
        <select
          aria-label="Service"
          value={provider}
          onChange={(e) => {
            choose(e.target.value as keyof typeof providers);
            set([]);
          }}
        >
          {Object.keys(providers).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Request"
          value={request}
          onChange={(e) => {
            change(e.target.value);
            set([]);
          }}
        >
          <option value="access">Get a copy</option>
          <option value="correction">Request correction</option>
          <option value="erasure">Request erasure</option>
          <option value="restriction">Restrict processing</option>
          <option value="closure">Close account or channel</option>
        </select>
      </div>
      {request === "closure" ? (
        <>
          <p>{info.warning}</p>
          {provider === "Reddit" && protectedItems > 0 && (
            <p role="alert">
              Check {protectedItems} kept items in your imported history before
              proceeding.
            </p>
          )}
          {checks.map((label) => (
            <label className="check" key={label}>
              <input
                type="checkbox"
                checked={checked.includes(label)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...checked, label]
                      : checked.filter((t) => t !== label),
                  )
                }
              />
              {label}
            </label>
          ))}
          {checked.length === checks.length && (
            <a href={info.url} target="_blank" rel="noreferrer">
              Read official closure instructions ↗
            </a>
          )}
        </>
      ) : (
        <>
          <p>
            Draft for {provider}. Use the official process for your region and
            supply identifying information only to the provider.
          </p>
          <blockquote>{draft}</blockquote>
          <button onClick={() => downloadText(draft, "privacy-request.txt")}>
            Download draft
          </button>
          {request === "access" && (
            <a href={info.access} target="_blank" rel="noreferrer">
              Open official export tool ↗
            </a>
          )}
        </>
      )}
      <p>
        Tracking is manual. No messages are sent. Choose a personal follow-up
        date and check here when you return. Save your review to retain cases.
      </p>
      <button
        disabled={request === "closure" && checked.length !== checks.length}
        onClick={() =>
          setCases([
            ...cases,
            {
              id: crypto.randomUUID(),
              provider,
              request,
              status: "Draft",
              follow: "",
              events: [{ when: Date.now(), status: "Draft" }],
            },
          ])
        }
      >
        Track request
      </button>
      {cases.map((c) => (
        <div className="line" key={c.id}>
          <strong>
            {c.provider} · {c.request}
          </strong>
          <select
            aria-label="Case status"
            value={c.status}
            onChange={(e) =>
              setCases(
                cases.map((x) =>
                  x.id === c.id
                    ? {
                        ...x,
                        status: e.target.value,
                        events: [
                          ...(x.events ?? []),
                          { when: Date.now(), status: e.target.value },
                        ].slice(-50),
                      }
                    : x,
                ),
              )
            }
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <label>
            Follow up{" "}
            <input
              type="date"
              value={c.follow}
              onChange={(e) =>
                setCases(
                  cases.map((x) =>
                    x.id === c.id ? { ...x, follow: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          {c.follow &&
            new Date(c.follow + "T00:00:00").getTime() <= Date.now() && (
              <strong>Follow up due</strong>
            )}
          {c.follow && (
            <button
              onClick={() =>
                downloadText(
                  reminder(c.follow, c.id),
                  "private-follow-up.ics",
                  "text/calendar",
                )
              }
            >
              Save calendar reminder
            </button>
          )}
          {c.events?.length && (
            <details>
              <summary>Timeline</summary>
              {c.events.map((event, i) => (
                <p key={i}>
                  {new Date(event.when).toLocaleString()} · {event.status}
                </p>
              ))}
            </details>
          )}
          <button
            onClick={() => {
              if (
                confirm(
                  "Remove this local request and its timeline? Downloaded reminders stay in your calendar.",
                )
              )
                setCases(cases.filter((x) => x.id !== c.id));
            }}
          >
            Remove case
          </button>
        </div>
      ))}
    </details>
  );
}
