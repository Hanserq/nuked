import { selectChannel as bindChannel } from "./youtube.mjs";
import * as mastodon from "./mastodon.mjs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";

process.umask(0o077);
const port = Number(process.env.PORT || 4174);
const origin = new URL("http://localhost:" + port);
const rpID = origin.hostname;
const dbDir = process.env.NUKED_TEST === "1" ? null : "private";
if (dbDir) mkdirSync(dbDir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(dbDir ? "private/login.sqlite" : ":memory:");
db.exec(
  "CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, credential TEXT UNIQUE, publicKey BLOB, counter INTEGER)",
);
import {discover,query,options} from "./discovery.mjs";
db.exec("CREATE TABLE IF NOT EXISTS searches(account TEXT, stamp INTEGER, term TEXT, result TEXT, PRIMARY KEY(account, stamp))")
const sessions = new Map();
const token = () => randomBytes(32).toString("base64url");
import { deadlines, renew } from "./session.mjs";
import { scope, verifyChannel, listVideos } from "./youtube.mjs";
const callback = origin.origin + "/api/google/callback";
const configured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);
const google = () =>
  new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    callback,
  );
const headers = Object.fromEntries(
  readFileSync("public/_headers", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => [
      line.trim().split(":")[0],
      line.slice(line.indexOf(":") + 1).trim(),
    ]),
);
function expire() {
  for (const [id, s] of sessions) if (s.until <= Date.now()) endSession(id);
}
setInterval(expire, 15000).unref();
function start(res, account) {
  const id = token(),
    s = { account, ...deadlines(Date.now()) };
  sessions.set(id, s);
  res.setHeader(
    "Set-Cookie",
    "nuked" +
      port +
      "=" +
      id +
      "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
      (account ? 1800 : 300),
  );
  return s;
}
function release(s) {
  s?.controller?.abort();
  if (s) {
    delete s.grant;
    delete s.posts;
    delete s.oauth;
    delete s.connection;
    delete s.result;
    delete s.controller;
  }
}
function endSession(sid) {
  release(sessions.get(sid));
  sessions.delete(sid);
}
function issue(error) {
  return [
    "denied",
    "disabled",
    "scope",
    "channel",
    "noChannel",
    "invalidProfile",
    "revoked",
    "unavailable",
  ].includes(error?.message)
    ? error.message
    : "authorization";
}
let windowEnd = 0,
  attempts = 0;
createServer(async (req, res) => {
  function send(value, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }
  try {
    for (const [key, value] of Object.entries(headers))
      res.setHeader(key, value);
    res.setHeader("Cache-Control", "no-store");
    if (
      req.headers.host !== origin.host ||
      !req.url.startsWith("/") ||
      req.url.startsWith("//")
    )
      return send({}, 403);
    const url = new URL(req.url, origin),
      path = url.pathname;
    if (path === "/return.js" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/javascript" });
      return res.end("setTimeout(()=>window.close(),1200)");
    }
    if (path === "/return.css" && req.method === "GET") {
      res.setHeader("Content-Type", "text/css");
      return res.end(readFileSync("dist/return.css"));
    }
    if (path === "/connected.html" && req.method === "GET") {
      expire();
      const cookie = req.headers.cookie
        ?.split("; ")
        .find((x) => x.startsWith("nuked" + port + "="))
        ?.split("=")[1];
      const result = sessions.get(cookie)?.result;
      const status = result?.channel
        ? "Connected"
        : result?.choices
          ? "Choose a channel in Nuked"
          : result?.reason === "noChannel"
            ? "No YouTube channel returned"
            : result?.failed
              ? "Connection failed"
              : "No active connection result";
      const message = result?.channel
        ? "Return to your original Nuked tab to review the verified profile."
        : result?.choices
          ? "Google authorized access. Select a channel in the original workspace."
          : result?.reason === "noChannel"
            ? "Google authorized access but returned no channel. You can still open YouTube history from Nuked."
            : result?.reason === "invalidProfile"
              ? "Google authorized access but the channel identifier could not be verified. No activity was read."
              : "Return to the original Nuked tab for details.";
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(
        `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/return.css"><title>Nuked · ${status}</title><main><img width="50" height="50" src="/192.png" alt="Nuked"><h1>${status}</h1><p>${message}</p><p>You can close this tab.</p></main>${result?.channel || result?.choices ? '<script src="/return.js"></script>' : ""}</html>`,
      );
    }
    if (!path.startsWith("/api/")) {
      if (
        req.method !== "GET" ||
        !/^\/(?:connected\.html|index\.html|sw\.js|manifest\.webmanifest|192\.png|512\.png|assets\/[\w.-]+\.(?:js|css))?$/.test(
          path,
        )
      )
        return send({}, 404);
      const file = path === "/" ? "/index.html" : path;
      res.setHeader(
        "Content-Type",
        {
          css: "text/css",
          js: "text/javascript",
          html: "text/html",
          webmanifest: "application/manifest+json",
          png: "image/png",
        }[file.split(".").pop()],
      );
      return res.end(readFileSync("dist" + file));
    }
    expire();
    const sid = req.headers.cookie
      ?.split("; ")
      .find((x) => x.startsWith("nuked" + port + "="))
      ?.split("=")[1];
    const s = sessions.get(sid);
    if (path === "/api/mastodon/callback" && req.method === "GET") {
      const pending = s?.oauth;
      if (
        !pending?.callback ||
        url.searchParams.get("state") !== pending.state ||
        pending.until < Date.now()
      )
        return send({}, 403);
      delete s.oauth;
      try {
        const channel = await mastodon.finish(url, pending);
        if (s.connection === pending.state && sessions.get(sid) === s)
          s.result = { channel };
      } catch {
        if (s.connection === pending.state) s.result = { failed: true };
      }
      res.writeHead(303, { Location: "/connected.html" });
      return res.end();
    }
    if (path === "/api/google/callback" && req.method === "GET") {
      const pending = s?.oauth;
      if (
        !pending ||
        pending.callback ||
        url.searchParams.get("state") !== pending.state ||
        pending.until < Date.now()
      )
        return send({}, 403);
      delete s.oauth;
      try {
        if (url.searchParams.get("error") === "access_denied")
          throw Error("denied");
        const code = url.searchParams.get("code");
        if (
          !code ||
          (url.searchParams.get("iss") &&
            !["https://accounts.google.com", "accounts.google.com"].includes(
              url.searchParams.get("iss"),
            ))
        )
          throw Error();
        const controller = s.controller;
        const { tokens } = await google().getToken({
          code,
          codeVerifier: pending.verifier,
        });
        if (controller.signal.aborted || s.until <= Date.now()) throw Error();
        const grant = await verifyChannel(tokens, controller.signal);
        if (
          s.connection === pending.state &&
          sessions.get(sid) === s &&
          s.until > Date.now()
        ) {
          s.grant = grant;
          s.result = grant.profile
            ? { channel: grant.profile }
            : { choices: grant.choices, partial: grant.partial };
        }
      } catch (error) {
        if (s.connection === pending.state)
          s.result = { failed: true, reason: issue(error) };
      }
      res.writeHead(303, { Location: "/connected.html" });
      return res.end();
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin.origin ||
      req.headers["content-type"] !== "application/json"
    )
      return send({}, 403);
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 32768) return send({}, 413);
    }
    const data = JSON.parse(raw);
    if(path==="/api/cloud"){
      const {cloud}=await import("./cloud-search.mjs")
      const [code,body]=await cloud(req.headers.authorization?.slice(7),data)
      return send(body,code)
    }
    if (path === "/api/activity") {
      if (
        sessions.get(sid) !== s ||
        !s ||
        s.account !== data.account ||
        !renew(s, Date.now())
      )
        return send({}, 401);
      return send({ until: s.until });
    }
    if (path === "/api/session")
      return send({ account: s?.account, configured, until: s?.until });
    if (path === "/api/logout") {
      if (s?.account === data.account) endSession(sid);
      return send({});
    }
    if (path === "/api/register" || path === "/api/login") {
      if (Date.now() > windowEnd) {
        attempts = 0;
        windowEnd = Date.now() + 60000;
      }
      if (++attempts > 30) return send({}, 429);
      endSession(sid);
      const pending = start(res);
      const id = token();
      const options =
        path === "/api/register"
          ? await generateRegistrationOptions({
              rpName: "Nuked",
              rpID,
              userName: "Nuked " + id.slice(0, 8),
              userID: Buffer.from(id, "base64url"),
              attestationType: "none",
              authenticatorSelection: {
                residentKey: "required",
                userVerification: "required",
              },
            })
          : await generateAuthenticationOptions({
              rpID,
              userVerification: "required",
            });
      pending.flow = {
        path,
        id,
        challenge: options.challenge,
        until: Date.now() + 90000,
      };
      return send(options);
    }
    if (path === "/api/verify" && s?.flow) {
      const flow = s.flow;
      delete s.flow;
      if (Date.now() > flow.until) return send({}, 401);
      const options = {
        response: data,
        expectedChallenge: flow.challenge,
        expectedOrigin: origin.origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      };
      let id = flow.id;
      if (flow.path === "/api/register") {
        const result = await verifyRegistrationResponse(options);
        if (!result.verified || sessions.get(sid) !== s) throw Error();
        const c = result.registrationInfo.credential;
        db.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(
          id,
          c.id,
          c.publicKey,
          c.counter,
        );
      } else {
        const row = db
          .prepare("SELECT * FROM accounts WHERE credential=?")
          .get(data.id);
        if (!row || row.id !== data.response.userHandle) throw Error();
        const result = await verifyAuthenticationResponse({
          ...options,
          credential: {
            id: row.credential,
            publicKey: row.publicKey,
            counter: row.counter,
          },
        });
        if (!result.verified || sessions.get(sid) !== s) throw Error();
        id = row.id;
        if (
          !db
            .prepare("UPDATE accounts SET counter=? WHERE id=? AND counter=?")
            .run(result.authenticationInfo.newCounter, id, row.counter).changes
        )
          throw Error();
      }
      endSession(sid);
      const next = start(res, id);
      return send({ account: id, until: next.until, configured });
    }
    if (!s?.account || data.account !== s.account) return send({}, 401);
    if(path==="/api/search-history" || path==="/api/discover"){
      if(sessions.get(sid)!==s || Date.now()>=s.until)return send({},401)
      if(path==="/api/search-history"){
        if(data.clear===true)db.prepare("DELETE FROM searches WHERE account=?").run(s.account)
        return send({history:db.prepare("SELECT stamp,term,result FROM searches WHERE account=? ORDER BY stamp DESC LIMIT 10").all(s.account).map(r=>({...r,result:JSON.parse(r.result)}))})
      }
      const term=query(data.term)
      const settings=options(data)
      if(!term||!settings)return send({},400)
      if(s.searching || Date.now()<s.nextSearch)return send({},429)
      s.searching=true
      s.nextSearch=Date.now()+3000
      try{
        const result=await discover(term,fetch,settings)
        if(sessions.get(sid)!==s||Date.now()>=s.until)return send({},401)
        const stamp=Date.now()
        if(data.save===true&&result.some(r=>r.status!=="unavailable")){
          db.prepare("INSERT INTO searches VALUES(?,?,?,?)").run(s.account,stamp,term,JSON.stringify(result))
          db.prepare("DELETE FROM searches WHERE account=? AND stamp NOT IN (SELECT stamp FROM searches WHERE account=? ORDER BY stamp DESC LIMIT 10)").run(s.account,s.account)
        }
        return send({term,stamp,result})
      }finally{s.searching=false}
    }
    if (path === "/api/select-channel") {
      if (!bindChannel(s.grant, data.channel)) return send({}, 403);
      s.result = { channel: s.grant.profile };
      return send(s.result);
    }
    if (path === "/api/videos") {
      const grant = s.grant;
      const kind = data.kind;
      if (
        !grant?.profile ||
        grant.profile.id !== data.channel ||
        !["uploads", "likes"].includes(kind) ||
        grant.busy
      )
        return send({}, 403);
      if (data.more && (!grant.next || grant.kind !== kind))
        return send({}, 400);
      grant.busy = true;
      try {
        const result = await listVideos(
          grant,
          kind,
          data.more ? grant.next : undefined,
          s.controller.signal,
        );
        if (s.grant !== grant || s.until <= Date.now()) return send({}, 401);
        grant.next = result.next;
        grant.kind = kind;
        return send({
          rows: result.rows,
          skipped: result.skipped,
          more: Boolean(result.next),
        });
      } catch (error) {
        release(s);
        return send({ failed: true, reason: issue(error) });
      } finally {
        grant.busy = false;
      }
    }
    if (path === "/api/public-posts") {
      const profile = s.result?.channel;
      if (
        !profile?.mastodon ||
        !s.controller ||
        s.posts?.busy ||
        (data.more && !s.posts?.next)
      )
        return send({}, 403);
      const state = (s.posts ??= {});
      state.busy = true;
      try {
        const page = await mastodon.publicPosts(
          profile,
          data.more ? state.next : undefined,
          s.controller.signal,
        );
        if (
          sessions.get(sid) !== s ||
          s.posts !== state ||
          Date.now() >= s.until
        )
          return send({}, 401);
        state.next = page.next;
        return send({
          rows: page.rows,
          skipped: page.skipped,
          more: !!page.next,
        });
      } finally {
        state.busy = false;
      }
    }
    if (path === "/api/mastodon") {
      release(s);
      const controller = (s.controller = new AbortController());
      const flow = await mastodon.begin(
        origin.origin + "/api/mastodon/callback",
      );
      if (controller.signal.aborted || sessions.get(sid) !== s)
        return send({}, 401);
      delete s.result;
      s.connection = flow.pending.state;
      s.oauth = flow.pending;
      return send({ url: flow.url });
    }
    if (path === "/api/google" && configured) {
      release(s);
      s.controller = new AbortController();
      const { codeVerifier, codeChallenge } =
        await google().generateCodeVerifierAsync();
      const state = token();
      delete s.result;
      s.connection = state;
      s.oauth = { verifier: codeVerifier, state, until: Date.now() + 120000 };
      return send({
        url: google().generateAuthUrl({
          access_type: "online",
          scope: [scope],
          state,
          code_challenge: codeChallenge,
          code_challenge_method: CodeChallengeMethod.S256,
          prompt: "select_account consent",
        }),
      });
    }
    if (path === "/api/result") {
      return send(s.result || { pending: !!s.connection });
    }
    if (path === "/api/disconnect") {
      release(s);
      return send({});
    }
    return send({}, 404);
  } catch {
    return send({}, 400);
  }
}).listen(port, "127.0.0.1", () => console.log(origin.origin));
