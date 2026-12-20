export const scope = "https://www.googleapis.com/auth/youtube.readonly";
async function read(access, resource, params, signal) {
  const url = new URL("https://www.googleapis.com/youtube/v3/" + resource);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + access },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    redirect: "error",
  });
  if (!response.ok) {
    const reason = await response.json().catch(() => null);
    const disabled =
      reason?.error?.errors?.[0]?.reason === "accessNotConfigured" ||
      reason?.error?.details?.some((d) => d.reason === "SERVICE_DISABLED");
    throw new Error(
      disabled
        ? "disabled"
        : response.status === 401
          ? "revoked"
          : "unavailable",
    );
  }
  return response.json();
}
async function mine(access, signal) {
  const data = await read(
    access,
    "channels",
    {
      part: "snippet,statistics,contentDetails",
      mine: "true",
      maxResults: "50",
      fields:
        "nextPageToken,items(id,snippet/title,statistics/videoCount,contentDetails/relatedPlaylists/uploads)",
    },
    signal,
  );
  if (data.items != null && !Array.isArray(data.items))
    throw Error("invalidProfile");
  const channels = new Map();
  for (const c of data.items ?? []) {
    if (typeof c?.id !== "string" || !/^UC[\w-]{22}$/.test(c.id))
      throw Error("invalidProfile");
    if (channels.has(c.id)) throw Error("invalidProfile");
    const title =
      typeof c.snippet?.title === "string" && c.snippet.title.trim()
        ? c.snippet.title
        : "YouTube channel";
    const count = /^\d+$/.test(c.statistics?.videoCount)
      ? String(c.statistics.videoCount)
      : null;
    channels.set(c.id, {
      profile: { id: c.id, title, count },
      uploads: c.contentDetails?.relatedPlaylists?.uploads,
    });
  }
  if (!channels.size)
    throw Error(data.nextPageToken ? "invalidProfile" : "noChannel");
  return { channels, partial: Boolean(data.nextPageToken) };
}
export async function verifyChannel(tokens, signal) {
  if (tokens.scope !== scope || !tokens.access_token) throw Error("scope");
  const { channels, partial } = await mine(tokens.access_token, signal);
  const choices = Array.from(channels.values(), (c) => c.profile);
  const multiple = partial || choices.length > 1;
  return {
    access: tokens.access_token,
    choices,
    partial,
    profile: multiple ? undefined : choices[0],
  };
}
export function selectChannel(grant, id) {
  if (!grant || grant.profile) return false;
  const profile = grant.choices.find((p) => p.id === id);
  if (!profile) return false;
  grant.profile = { ...profile, uploadsOnly: true };
  return true;
}
export async function listVideos(grant, kind, cursor, signal) {
  if (!["uploads", "likes"].includes(kind)) throw Error("invalid");
  if (!grant?.profile) throw Error("channel");
  const { channels, partial } = await mine(grant.access, signal);
  const selected = channels.get(grant.profile.id);
  if (!selected) throw Error("channel");
  const { profile, uploads } = selected;
  const own = kind === "uploads";
  if (!own && (grant.profile.uploadsOnly || partial || channels.size !== 1))
    throw Error("channel");
  if (own && !/^UU[\w-]{22}$/.test(uploads)) throw Error("unavailable");
  const result = await read(
    grant.access,
    own ? "playlistItems" : "videos",
    {
      part: "snippet",
      maxResults: "25",
      ...(cursor ? { pageToken: cursor } : {}),
      ...(own
        ? {
            playlistId: uploads,
            fields:
              "nextPageToken,items(snippet(title,resourceId/videoId,videoOwnerChannelId,publishedAt))",
          }
        : {
            myRating: "like",
            fields: "nextPageToken,items(id,snippet(title,publishedAt))",
          }),
    },
    signal,
  );
  if (!Array.isArray(result.items)) throw Error("unavailable");
  const rows = [];
  for (const item of result.items) {
    const snippet = item.snippet;
    const id = own ? snippet?.resourceId?.videoId : item.id;
    if (
      !/^[\w-]{11}$/.test(id) ||
      typeof snippet?.title !== "string" ||
      (own && snippet.videoOwnerChannelId !== profile.id)
    )
      continue;
    rows.push({
      id,
      title: snippet.title,
      date: snippet.publishedAt?.slice(0, 10) ?? "",
    });
  }
  return {
    rows,
    skipped: result.items.length - rows.length,
    next: result.nextPageToken,
  };
}
