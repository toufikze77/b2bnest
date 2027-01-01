// docs/security-2 item 4 (Deno). The fuller set is in src/test/b2bFormSubmit.test.ts.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeFormHandler, type FormDeps } from "./handler.ts";

const lead = { company_name: "Acme", contact_name: "Sam", email: "sam@acme.example", message: "Hello", website: "", elapsed_ms: 9000 };
const req = (b: unknown) => new Request("http://x", { method: "POST", headers: { "cf-connecting-ip": "203.0.113.7" }, body: JSON.stringify(b) });
function setup(cap: string) {
  const rows: Record<string, unknown>[] = []; let ai = 0;
  const deps: FormDeps = {
    env: (n) => (n === "B2B_FORM_AI_DAILY_CAP" ? cap : undefined), hashIp: async (ip) => ip,
    countForIp: async (h) => rows.filter((r) => r.ip_hash === h).length,
    countAiScored: async () => rows.filter((r) => r.ai_analysis !== null).length,
    insert: async (r) => { rows.push(r); return "id"; }, scoreLead: async () => { ai++; return { analysis: {}, score: 1 }; }, log: () => {},
  };
  return { h: makeFormHandler(deps, {}), rows, ai: () => ai };
}

Deno.test("over the AI cap the lead is still stored, without a score", async () => {
  const s = setup("0");
  assertEquals((await s.h(req(lead))).status, 200);
  assertEquals([s.rows.length, s.ai(), s.rows[0].ai_score], [1, 0, null]);
});

Deno.test("honeypot: quiet success, nothing stored", async () => {
  const s = setup("100");
  assertEquals((await s.h(req({ ...lead, website: "x" }))).status, 200);
  assertEquals(s.rows.length, 0);
});
