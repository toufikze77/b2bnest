import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handleFeed, type FeedDeps } from "./handler.ts";
import { feedToken } from "./token.ts";

const SECRET = "feed-secret-for-tests-0123456789-abcdefgh";
const U = "11111111-2222-4333-8444-555555555555";
const deps = (o: Partial<FeedDeps> = {}): FeedDeps => ({
  secret: SECRET,
  readFeed: async () => ({ enabled: true, version: 1 }),
  isDemo: async () => false,
  readTasks: async () => [{ id: "t1", title: "Pay VAT", due_date: "2026-12-01", status: "todo" }],
  log: () => {},
  ...o,
});
const url = async (o: { u?: string; v?: number; t?: string } = {}) =>
  `https://x.test/functions/v1/calendar-feed?u=${o.u ?? U}&v=${o.v ?? 1}&t=${o.t ?? await feedToken(SECRET, o.u ?? U, o.v ?? 1)}`;

Deno.test("calendar-feed: a valid link gets the calendar", async () => {
  const r = await handleFeed(new Request(await url()), deps());
  assertEquals(r.status, 200);
  assertEquals(r.headers.get("Content-Type"), "text/calendar; charset=utf-8");
  assertEquals(r.headers.get("Cache-Control"), "private, max-age=900");
  assert((await r.text()).includes("UID:task-t1@b2bnest.online"));
});

Deno.test("calendar-feed: GET only (any other method is the same empty 404)", async () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
    const r = await handleFeed(new Request(await url(), { method }), deps());
    assertEquals(r.status, 404);
    assertEquals(await r.text(), "");
  }
});

Deno.test("calendar-feed: fails closed without CALENDAR_FEED_SECRET, or with a short one", async () => {
  const reasons: string[] = [];
  for (const secret of [undefined, "", "too-short-secret"]) {
    const r = await handleFeed(new Request(await url()), deps({ secret, log: (x) => reasons.push(x) }));
    assertEquals(r.status, 404);
  }
  assertEquals(reasons, ["no_secret", "no_secret", "no_secret"]);
});

Deno.test("calendar-feed: every refusal is the same empty 404, with only a reason code logged", async () => {
  const logs: string[] = [];
  const cases: [string, Promise<Request>, Partial<FeedDeps>][] = [
    ["params", Promise.resolve(new Request("https://x.test/functions/v1/calendar-feed?u=nope")), {}],
    ["token", url({ t: "A".repeat(43) }).then((u) => new Request(u)), {}],
    ["token", url({ v: 2, t: undefined }).then((u) => new Request(u.replace("v=2", "v=1"))), {}],
    ["no_feed", url().then((u) => new Request(u)), { readFeed: async () => null }],
    ["disabled", url().then((u) => new Request(u)), { readFeed: async () => ({ enabled: false, version: 1 }) }],
    ["old_version", url().then((u) => new Request(u)), { readFeed: async () => ({ enabled: true, version: 2 }) }],
    ["demo", url().then((u) => new Request(u)), { isDemo: async () => true }],
    ["server_error", url().then((u) => new Request(u)), { readTasks: async () => { throw new Error("db down"); } }],
  ];
  for (const [reason, req, o] of cases) {
    const r = await handleFeed(await req, deps({ ...o, log: (x) => logs.push(x) }));
    assertEquals(r.status, 404, reason);
    assertEquals(await r.text(), "", reason);
    assertEquals([...r.headers.keys()].filter((k) => k !== "content-type"), [], reason);
  }
  assertEquals(logs, cases.map(([reason]) => reason));
  assert(!logs.join(" ").includes(await feedToken(SECRET, U, 1)), "the token is never logged");
});
