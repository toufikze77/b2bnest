import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handleManage, LINK_UNAVAILABLE, type ManageDeps } from "./handler.ts";

const SECRET = "feed-secret-for-tests-0123456789-abcdefgh";
const U = "11111111-2222-4333-8444-555555555555";
const post = (action: string, auth = "Bearer good") => new Request("https://x.test/functions/v1/calendar-feed-manage", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
const deps = (o: Partial<ManageDeps> = {}): ManageDeps => ({
  secret: SECRET, supabaseUrl: "https://gvftvswyrevummbvyhxa.supabase.co",
  getUserId: async (a) => (a === "Bearer good" ? U : null), isDemo: async () => false,
  readFeed: async () => null, saveFeed: async () => true, setEnabled: async () => true, log: () => {}, ...o,
});

Deno.test("calendar-feed-manage: a missing or invalid sign-in is refused (401)", async () => {
  for (const auth of ["", "Bearer bad", "Basic x"]) assertEquals((await handleManage(post("get", auth), deps())).status, 401);
});

Deno.test("calendar-feed-manage: a demo person is refused (403), nothing written", async () => {
  let wrote = false;
  const r = await handleManage(post("get"), deps({ isDemo: async () => true, saveFeed: async () => { wrote = true; return true; } }));
  assertEquals(r.status, 403);
  assert(!wrote);
});

Deno.test("calendar-feed-manage: fails closed without a usable CALENDAR_FEED_SECRET (generic message, no link)", async () => {
  const logs: string[] = [];
  const r = await handleManage(post("get"), deps({ secret: "tiny-x9q", log: (l) => logs.push(l) }));
  assertEquals(r.status, 503);
  assertEquals(await r.json(), { error: LINK_UNAVAILABLE });
  assert(logs[0].includes("CALENDAR_FEED_SECRET is missing or shorter than 32"));
  assert(!logs.join(" ").includes("tiny-x9q"), "the secret is never logged");
});

Deno.test("calendar-feed-manage: get makes the link; the webcal form is the same URL", async () => {
  const r = await (await handleManage(post("get"), deps())).json();
  assertEquals(r.enabled, true);
  assert(r.url.startsWith(`https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/calendar-feed?u=${U}&v=1&t=`));
  assertEquals(r.webcalUrl, r.url.replace("https://", "webcal://"));
});
