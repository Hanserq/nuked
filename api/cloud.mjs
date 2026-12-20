import { cloud } from "../cloud-search.mjs";

function reply(status, data = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export default {
  async fetch(request) {
    if (request.method !== "POST") return reply(405);
    const auth = request.headers.get("authorization");
    if (!auth?.startsWith("Bearer ")) return reply(401);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return reply(415);
    let data;
    try {
      const body = await request.text();
      if (body.length > 8192) return reply(413);
      data = JSON.parse(body);
    } catch {
      return reply(400);
    }
    try {
      const [code, result] = await cloud(auth.slice(7), data);
      return reply(code, result);
    } catch {
      return reply(503);
    }
  },
};
