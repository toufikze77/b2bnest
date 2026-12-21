// docs/security-2 item 1 (Deno): share-project / share-task rules. The fuller set is in src/test/shareEmail.test.ts.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeShareHandler } from "./share-email.ts";
import { OTHER_PROJECT, PROJECT, shareFixture, shareReq } from "./share-email_fixture.ts";

const email = (extra: Record<string, unknown> = {}) => ({ projectId: PROJECT, method: "email", recipientEmail: "client@example.com", ...extra });

Deno.test("a project the caller cannot see: 403, nothing sent", async () => {
  const fx = shareFixture();
  const r = await makeShareHandler("project", fx.deps, {})(shareReq(email({ projectId: OTHER_PROJECT })));
  assertEquals([r.status, fx.sent.length], [403, 0]);
});

Deno.test("the request's name and link are ignored; the link is built on the server", async () => {
  const fx = shareFixture();
  await makeShareHandler("project", fx.deps, {})(shareReq(email({ projectName: "Phish", shareUrl: "https://evil.example" })));
  const m = fx.sent[0];
  assertEquals(m.subject, "Sam Owner shared a project: Website relaunch");
  assertEquals(`${m.html}${m.text}`.includes("evil.example"), false);
  assertEquals(m.text!.includes(`https://www.b2bnest.online/project-management?project=${PROJECT}`), true);
});

Deno.test("over the per-project limit: 429, nothing more sent", async () => {
  const fx = shareFixture();
  const h = makeShareHandler("project", fx.deps, {});
  const codes: number[] = [];
  for (let i = 0; i < 4; i++) codes.push((await h(shareReq(email()))).status);
  assertEquals([codes, fx.sent.length], [[200, 200, 200, 429], 3]);
});
