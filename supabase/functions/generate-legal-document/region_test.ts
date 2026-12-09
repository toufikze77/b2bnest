// docs/region-followup: the legal generator keeps UK law (the jurisdiction chosen); only the currency line follows the
// company's country. GB is exactly as before.
import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { currencyLine, systemPrompt, validate } from "./handler.ts";
import { DOC_TYPES } from "./catalogue.ts";

const doc = DOC_TYPES.find((d) => d.kind === "contract")!;
const ORG = "11111111-2222-4333-8444-555555555555";

Deno.test("GB: the prompt is unchanged (pounds sterling line)", () => {
  assertEquals(systemPrompt(doc, "england_wales"), systemPrompt(doc, "england_wales", { country: "GB", usState: null }));
  assert(systemPrompt(doc, "england_wales").includes("Use pounds sterling (£, GBP) unless the facts give another currency."));
});

Deno.test("US: US dollars, still the chosen UK law; OTHER: no assumed currency", () => {
  const us = systemPrompt(doc, "england_wales", { country: "US", usState: "TX" });
  assert(us.includes("Use US dollars (USD, $)") && us.includes("the law of England and Wales"));
  assertEquals(us.includes("Use pounds sterling"), false);
  const o = systemPrompt(doc, "scotland", { country: "OTHER", usState: null });
  assert(o.includes("Never assume pounds sterling") && o.includes("Scots law"));
  assertEquals(currencyLine(), currencyLine({ country: "GB", usState: null }));
});

Deno.test("organizationId is optional, must look like a uuid, and is the only new key", () => {
  const body = { kind: "contract", docType: doc.id, jurisdiction: "england_wales", fields: Object.fromEntries(doc.fields.filter((f) => f.required).map((f) => [f.id, "x"])) };
  const ok = validate(body);
  assert(!("error" in ok) && !("organizationId" in ok));
  const withOrg = validate({ ...body, organizationId: ORG });
  assert(!("error" in withOrg) && withOrg.organizationId === ORG);
  for (const bad of [42, "not-an-id", { id: ORG }]) assertEquals("error" in validate({ ...body, organizationId: bad }), true);
  assertEquals("error" in validate({ ...body, country_code: "US" }), true);
});
