export function query(value) {
  if (typeof value !== "string") return null;
  const q = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’_-]{1,69}$/u.test(q) ? q : null;
}
export const platforms = {
  Facebook: "facebook.com",
  Instagram: "instagram.com",
  Snapchat: "snapchat.com",
  YouTube: "youtube.com",
  X: "x.com",
  TikTok: "tiktok.com",
};
export function options(data) {
  const allowed = ["GitHub", "Bluesky", ...Object.keys(platforms)];
  const { sites, year = "", kind = "", hint = "" } = data;
  if (
    !Array.isArray(sites) ||
    !sites.length ||
    sites.length > allowed.length ||
    !sites.every((site) => allowed.includes(site))
  )
    return null;
  if (
    year !== "" &&
    (!/^\d{4}$/.test(year) || +year < 1990 || +year > new Date().getFullYear())
  )
    return null;
  if (
    !["", "user", "org"].includes(kind) ||
    typeof hint !== "string" ||
    !/^([\p{L}\p{M}\p{N} ._-]{0,50})$/u.test(hint)
  )
    return null;
  return {
    sites: [...new Set(sites)],
    year,
    kind,
    hint: hint.trim().replace(/ +/g, ""),
  };
}

const profileCache = new Map();
const CACHE_TTL = 10 * 60 * 1000;
const CACHE_MAX = 200;

function cleanText(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/gu, " ").slice(0, max);
}

function safeImageUrl(value, prefix) {
  if (typeof value !== "string" || value.length > 500) return "";
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return "";
    return parsed.href.startsWith(prefix) ? parsed.href : "";
  } catch {
    return "";
  }
}

function countOrNull(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100000000
    ? value
    : null;
}

async function fetchGitHubProfile(handle, request) {
  const key = handle.toLowerCase();
  if (request === fetch) {
    const hit = profileCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL) return { detail: hit.detail };
  }
  try {
    const res = await request(
      "https://api.github.com/users/" + encodeURIComponent(handle),
      {
        redirect: "error",
        signal: AbortSignal.timeout(3500),
        headers: {
          "User-Agent": "Nuked-profile-review",
          Accept: "application/vnd.github+json",
        },
      },
    );
    if (res.status === 403 || res.status === 429) return { limited: true };
    if (!res.ok) return { detail: null };
    const d = await res.json();
    const detail = {
      name: cleanText(d.name, 100),
      bio: cleanText(d.bio, 180),
      location: cleanText(d.location, 80),
      company: cleanText(d.company, 80),
      joined:
        typeof d.created_at === "string" && /^\d{4}-\d{2}-\d{2}/.test(d.created_at)
          ? d.created_at.slice(0, 4)
          : "",
      avatar: safeImageUrl(d.avatar_url, "https://avatars.githubusercontent.com/"),
      accountType: d.type === "Organization" ? "org" : "user",
      enriched: true,
    };
    const repos = countOrNull(d.public_repos);
    const followers = countOrNull(d.followers);
    if (repos !== null) detail.repos = repos;
    if (followers !== null) detail.followers = followers;
    if (request === fetch) {
      if (profileCache.size >= CACHE_MAX) {
        const oldest = profileCache.keys().next().value;
        profileCache.delete(oldest);
      }
      profileCache.set(key, { at: Date.now(), detail });
    }
    return { detail };
  } catch {
    return { detail: null };
  }
}

export async function discover(
  q,
  request = fetch,
  { sites, year, kind, hint },
) {
  const qualifiers =
    (year ? " created:" + year : "") + (kind ? " type:" + kind : "");

  const sources = [
    [
      "GitHub",
      "https://api.github.com/search/users?per_page=8&q=" +
        encodeURIComponent('"' + q + '" in:fullname,login' + qualifiers),
    ],
    [
      "Bluesky",
      "https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?limit=8&q=" +
        encodeURIComponent(q),
    ],
  ];
  return Promise.all(
    sources
      .filter(([site]) => sites.includes(site))
      .map(async ([site, url]) => {
        try {
          const res = await request(url, {
            redirect: "error",
            signal: AbortSignal.timeout(6500),
            headers: {
              "User-Agent": "Nuked-profile-review",
              Accept: "application/json",
            },
          });
          if (!res.ok) throw Error();
          const body = await res.json(),
            git = site === "GitHub";
          const rows = git ? body.items : body.actors;
          if (!Array.isArray(rows)) throw Error();
          let profiles = rows.slice(0, 8).flatMap((row) => {
            const handle = git ? row.login : row.handle;
            if (
              typeof handle !== "string" ||
              !(git ? /^[a-z0-9-]{1,39}$/i : /^[a-z0-9.-]{3,253}$/i).test(
                handle,
              ) ||
              handle.startsWith(".") ||
              handle.includes("..")
            )
              return [];
            if (git) {
              return [
                {
                  handle,
                  name: "",
                  url: "https://github.com/" + handle,
                  avatar: safeImageUrl(
                    row.avatar_url,
                    "https://avatars.githubusercontent.com/",
                  ),
                  accountType: row.type === "Organization" ? "org" : "user",
                  bio: "",
                  location: "",
                  company: "",
                  joined: "",
                  enriched: false,
                },
              ];
            }
            return [
              {
                handle,
                name: cleanText(row.displayName, 100),
                url: "https://bsky.app/profile/" + handle,
                avatar: safeImageUrl(row.avatar, "https://cdn.bsky.app/"),
                bio: cleanText(row.description, 180),
                location: "",
                company: "",
                joined: "",
                accountType: "user",
                enriched: true,
              },
            ];
          });
          if (hint)
            profiles.sort(
              (a, b) =>
                Number(b.handle.toLowerCase().includes(hint.toLowerCase())) -
                Number(a.handle.toLowerCase().includes(hint.toLowerCase())),
            );
          let detailsLimited = false;
          if (git && profiles.length) {
            const enriched = await Promise.all(
              profiles.map(async (profile) => {
                const { detail, limited } = await fetchGitHubProfile(
                  profile.handle,
                  request,
                );
                if (limited) detailsLimited = true;
                if (!detail) return profile;
                return {
                  ...profile,
                  ...detail,
                  avatar: detail.avatar || profile.avatar,
                };
              }),
            );
            profiles = enriched;
          }
          return {
            hint,
            year: git ? year : "",
            kind: git ? kind : "",
            site,
            profiles,
            detailsLimited,
            status:
              body.incomplete_results || rows.length !== profiles.length
                ? "partial"
                : "ok",
          };
        } catch {
          return { site, profiles: [], status: "unavailable" };
        }
      })
      .concat(
        sites
          .filter((site) => Object.hasOwn(platforms, site))
          .map((site) => {
            const searchQuery =
              "site:" +
              platforms[site] +
              " " +
              (q.includes(" ") ? '"' + q + '"' : q) +
              (hint ? " " + hint : "");
            return Promise.resolve({
              site,
              status: "manual",
              profiles: [],
              query: searchQuery,
              link:
                "https://www.google.com/search?q=" +
                encodeURIComponent(searchQuery),
            });
          }),
      ),
  );
}
