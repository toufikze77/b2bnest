import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { CRON_HEADER, syncAllRefusal } from "../google-calendar-sync/secret.ts";

const SECRET = "s3cr3t-value-for-tests-0123456789-abcdef";
const req = (headers: Record<string, string>) => new Request("https://example.test/functions/v1/outlook-calendar-sync", { method: "POST", headers, body: '{"action":"sync_all"}' });

Deno.test("outlook sync_all: the same secret header as Google opens it; nothing else does", () => {
  assertEquals(syncAllRefusal(req({ [CRON_HEADER]: SECRET }), SECRET), null);
  assertEquals(syncAllRefusal(req({}), SECRET)?.status, 401);
  assertEquals(syncAllRefusal(req({ [CRON_HEADER]: SECRET + "x" }), SECRET)?.status, 401);
  assertEquals(syncAllRefusal(req({ Authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.sig" }), SECRET)?.status, 401);
  assertEquals(syncAllRefusal(req({ [CRON_HEADER]: "" }), undefined)?.status, 401);
});

Deno.test("outlook sync_all is checked before any sign-in, with CALENDAR_SYNC_CRON_SECRET", async () => {
  const src = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  const secretAt = src.indexOf("syncAllRefusal(req, Deno.env.get('CALENDAR_SYNC_CRON_SECRET')");
  const authAt = src.indexOf("req.headers.get('Authorization')");
  assert(secretAt > 0 && authAt > secretAt, "sync_all is refused without the secret before the Authorization header is read");
  assert(src.includes("if (action === 'sync_all')"));
});
