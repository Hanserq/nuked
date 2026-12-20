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
          const profiles = rows.slice(0, 8).flatMap((row) => {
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
            return [
              {
                handle,
                name:
                  !git && typeof row.displayName === "string"
                    ? row.displayName.slice(0, 100)
                    : "",
                url:
                  (git ? "https://github.com/" : "https://bsky.app/profile/") +
                  handle,
              },
            ];
          });
          if (hint)
            profiles.sort(
              (a, b) =>
                Number(b.handle.toLowerCase().includes(hint.toLowerCase())) -
                Number(a.handle.toLowerCase().includes(hint.toLowerCase())),
            );
          return {
            hint,
            year: git ? year : "",
            kind: git ? kind : "",
            site,
            profiles,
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
          .map((site) =>
            Promise.resolve({
              site,
              status: "manual",
              profiles: [],
              link:
                "https://www.google.com/search?q=" +
                encodeURIComponent(
                  "site:" +
                    platforms[site] +
                    " " +
                    q +
                    (hint ? " " + hint : ""),
                ),
            }),
          ),
      ),
  );
}
