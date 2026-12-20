import {
  selectChannel,
  verifyChannel,
  listVideos,
  scope,
} from "../youtube.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const id = "UC" + "a".repeat(22);
const playlist = "UU" + "a".repeat(22);
const tokens = { scope, access_token: "ephemeral" };
const signal = new AbortController().signal;
const channel = {
  id,
  snippet: { title: "test" },
  statistics: { videoCount: "2" },
  contentDetails: { relatedPlaylists: { uploads: playlist } },
};
function provider(t, values) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, "https://www.googleapis.com");
    assert.equal(options.headers.Authorization, "Bearer ephemeral");
    assert.equal(options.redirect, "error");
    assert.equal(options.method, undefined);
    calls.push(url);
    const value = values.shift();
    return value instanceof Response ? value : Response.json(value);
  });
  return calls;
}
test("YouTube binds uploads to the verified channel and discards foreign records", async (t) => {
  const video = {
    snippet: {
      title: "Post",
      resourceId: { videoId: "abcdefghijk" },
      videoOwnerChannelId: id,
    },
  };
  const calls = provider(t, [
    { items: [channel] },
    { items: [channel] },
    {
      items: [
        video,
        { snippet: { ...video.snippet, videoOwnerChannelId: "other" } },
      ],
      nextPageToken: "second",
    },
  ]);
  const grant = await verifyChannel(tokens, signal);
  assert.equal(grant.profile.id, id);
  const page = await listVideos(grant, "uploads", undefined, signal);
  assert.equal(calls[0].searchParams.get("mine"), "true");
  assert.equal(calls[2].searchParams.get("playlistId"), playlist);
  assert.equal(page.rows.length, 1);
  assert.equal(page.skipped, 1);
  assert.equal(page.next, "second");
});
test("likes query uses authenticated rating and supplied server cursor", async (t) => {
  const calls = provider(t, [
    { items: [channel] },
    { items: [{ id: "abcdefghijk", snippet: { title: "Liked" } }] },
  ]);
  const result = await listVideos(
    { profile: { id }, access: "ephemeral" },
    "likes",
    "second",
    signal,
  );
  assert.equal(calls[1].searchParams.get("myRating"), "like");
  assert.equal(calls[1].searchParams.get("pageToken"), "second");
  assert.equal(result.rows[0].title, "Liked");
});
test("reject extra scopes, duplicate channels, changed identities and expired access", async (t) => {
  const calls = provider(t, [
    { items: [channel, channel] },
    { items: [channel] },
    new Response(null, { status: 401 }),
  ]);
  await assert.rejects(
    verifyChannel({ ...tokens, scope: scope + " other" }, signal),
    /scope/,
  );
  await assert.rejects(verifyChannel(tokens, signal), /invalidProfile/);
  await assert.rejects(
    listVideos(
      { profile: { id: "other" }, access: "ephemeral" },
      "likes",
      undefined,
      signal,
    ),
    /channel/,
  );
  await assert.rejects(verifyChannel(tokens, signal), /revoked/);
  assert.equal(calls.length, 3);
});
test("missing optional metadata is separate from missing identity", async (t) => {
  provider(t, [{ items: [{ id }] }, { items: [] }, { items: [{}] }]);
  const grant = await verifyChannel(tokens, signal);
  assert.equal(grant.profile.count, null);
  assert.equal(grant.profile.id, id);
  await assert.rejects(verifyChannel(tokens, signal), /noChannel/);
  await assert.rejects(verifyChannel(tokens, signal), /invalidProfile/);
});
test("multiple channels require one verified choice and restrict account-wide likes", async (t) => {
  const second = {
    ...channel,
    id: "UC" + "b".repeat(22),
    contentDetails: { relatedPlaylists: { uploads: "UU" + "b".repeat(22) } },
  };
  const data = { items: [channel, second] };
  const calls = provider(t, [data, data, data, { items: [] }]);
  const grant = await verifyChannel(tokens, signal);
  assert.equal(grant.profile, undefined);
  await assert.rejects(listVideos(grant, "uploads", null, signal), /channel/);
  assert.equal(selectChannel(grant, "foreign"), false);
  assert.equal(selectChannel(grant, second.id), true);
  assert.equal(selectChannel(grant, id), false);
  await assert.rejects(listVideos(grant, "likes", null, signal), /channel/);
  await listVideos(grant, "uploads", null, signal);
  assert.equal(
    calls.at(-1).searchParams.get("playlistId"),
    second.contentDetails.relatedPlaylists.uploads,
  );
});
