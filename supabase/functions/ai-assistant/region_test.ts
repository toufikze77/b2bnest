// docs/region-followup: what the assistant knows depends on the company's country. GB is exactly as before.
import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { platformKnowledge } from "./knowledge.ts";
import { Deps, makeHandler, systemPrompt } from "./handler.ts";
import { GB_REGION, type Region } from "../_shared/region.ts";
import { US_SALES_TAX_DISCLAIMER, US_STATE_RATES } from "../_shared/us-sales-tax-rates.ts";

const US: Region = { country: "US", usState: "TX" };
const OTHER: Region = { country: "OTHER", usState: null };
const gb = platformKnowledge();

Deno.test("GB: the default and an explicit GB give the same text, with HMRC and UK payroll", () => {
  assertEquals(platformKnowledge(GB_REGION), gb);
  assert(gb.includes("## HMRC (UK tax)") && gb.includes("## PAYROLL (UK)"));
  assertEquals(gb.includes("SALES TAX"), false);
  assertEquals(systemPrompt("general", "", "", GB_REGION), systemPrompt("general", "", ""));
});

Deno.test("US: no HMRC or VAT sections, sales tax as an estimate, every state rate from the table, no filing", () => {
  const us = platformKnowledge(US);
  assertEquals(us.includes("## HMRC (UK tax)"), false);
  assertEquals(us.includes("## PAYROLL (UK)"), false);
  assertEquals(us.includes("Tax calculations (VAT, Corporation Tax)"), false);
  assert(us.includes("## SALES TAX (US)") && us.includes("ESTIMATE") && us.includes(US_SALES_TAX_DISCLAIMER));
  assert(us.includes("Never tell a US user they can file"));
  assert(us.includes("(state: Texas)"));
  for (const s of US_STATE_RATES) assert(us.includes(`${s.name} (${s.code}): ${s.rate}%`), s.code);
  // Every rate line quotes the table's rate for that state, and no other line in the section gives a rate.
  const section = us.slice(us.indexOf("## SALES TAX (US)"), us.indexOf("## WORKFLOWS"));
  const rateLines = section.split("\n").filter((l) => /^ {2}- .+ \([A-Z]{2}\): /.test(l));
  assertEquals(rateLines.length, US_STATE_RATES.length);
  for (const l of rateLines) {
    const m = /\(([A-Z]{2})\): (\d+(?:\.\d+)?)%/.exec(l)!;
    assertEquals(Number(m[2]), US_STATE_RATES.find((s) => s.code === m[1])!.rate, l);
  }
  for (const l of section.split("\n").filter((x) => !rateLines.includes(x))) assertEquals(/\d%/.test(l), false, l);
  assert(us.includes("The £, $ and € amounts above are B2BNEST's own plan prices only"));
  assert(!us.includes("billed in GBP"));
  assert(us.includes("no US payroll or payroll tax tools"));
  assert(us.includes("US Business Setup Checklist") === false && us.includes("Its Business Setup Checklist is the US one"));
  assertEquals(/files? (your )?(sales tax|returns?) (with|to) (the )?(IRS|state)/i.test(us.replace("Never tell a US user they can file, register or pay sales tax through B2BNEST.", "")), false);
});

Deno.test("OTHER: neutral tax, no UK or US tax content", () => {
  const o = platformKnowledge(OTHER);
  for (const gone of ["## HMRC (UK tax)", "## PAYROLL (UK)", "SALES TAX", "Tax calculations (VAT, Corporation Tax)"]) assertEquals(o.includes(gone), false, gone);
  assert(o.includes("## TAX\n") && o.includes("Never suggest a rate."));
});

const req = (body: unknown) => new Request("http://x", { method: "POST", headers: { Authorization: "Bearer good", "Content-Type": "application/json" }, body: JSON.stringify(body) });
function deps(region: (auth: string, org: unknown) => Promise<Region>) {
  const prompts: string[] = []; const asked: unknown[] = [];
  const d: Deps = {
    openAIKey: "sk-test",
    getUserId: () => Promise.resolve("u1"),
    checkAccess: () => Promise.resolve({ ok: true, state: "subscribed" }),
    deduct: () => Promise.resolve({ data: { success: true, credits_remaining: 1, credits_limit: 250 }, error: null }),
    refund: () => Promise.resolve({ credits_remaining: 1 }),
    openai: (body) => { prompts.push(((body.messages as { content: string }[])[0]).content); return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }))); },
    save: () => Promise.resolve(),
    readRegion: (a, o) => { asked.push([a, o]); return region(a, o); },
  };
  return { d, prompts, asked };
}

Deno.test("the handler asks for the region with the caller's token and the company id, and uses it", async () => {
  const { d, prompts, asked } = deps(() => Promise.resolve(US));
  assertEquals((await makeHandler(d)(req({ message: "Hi", organizationId: "org-1", country_code: "GB" }))).status, 200);
  assertEquals(asked, [["Bearer good", "org-1"]]);
  assert(prompts[0].includes("## SALES TAX (US)"));
});

Deno.test("a failing region lookup is GB, and a country sent by the browser is ignored", async () => {
  const { d, prompts } = deps(() => Promise.reject(new Error("down")));
  assertEquals((await makeHandler(d)(req({ message: "Hi", country_code: "US", us_state: "TX" }))).status, 200);
  assert(prompts[0].includes("## HMRC (UK tax)"));
  assertEquals(prompts[0].includes("SALES TAX"), false);
});
