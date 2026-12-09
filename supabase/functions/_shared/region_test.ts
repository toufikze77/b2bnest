// docs/region-followup: the AI functions read the company's country as the caller and accept only GB, US, OTHER and a
// known two-letter state; anything else is GB.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { GB_REGION, readRegion, regionFromData } from "./region.ts";

const ORG = "11111111-2222-4333-8444-555555555555";

Deno.test("only GB, US and OTHER are accepted; anything else is GB", () => {
  assertEquals(regionFromData({ country_code: "US", us_state: "TX" }), { country: "US", usState: "TX" });
  assertEquals(regionFromData({ country_code: "OTHER", us_state: "TX" }), { country: "OTHER", usState: null });
  assertEquals(regionFromData({ country_code: "GB" }), GB_REGION);
  for (const bad of [null, "US", [], {}, { country_code: "us" }, { country_code: "FR" }, { country_code: "US ' or 1=1" }]) {
    assertEquals(regionFromData(bad).country === "US" ? "US" : regionFromData(bad), bad && (bad as { country_code?: string }).country_code === "US" ? "US" : GB_REGION);
  }
});

Deno.test("a US state must be a known two-letter code", () => {
  for (const st of ["tx", "XX", "TEX", 12, "PR", null]) assertEquals(regionFromData({ country_code: "US", us_state: st }), { country: "US", usState: null });
});

Deno.test("readRegion: no rpc, a bad id, an error or a throw is GB; the id is passed as p_org", async () => {
  const seen: unknown[] = [];
  const ok = (data: unknown) => (fn: string, args: Record<string, unknown>) => { seen.push([fn, args]); return Promise.resolve({ data, error: null }); };
  assertEquals(await readRegion(undefined, ORG), GB_REGION);
  assertEquals(await readRegion(ok({ country_code: "US", us_state: "NY" }), "not-a-uuid"), GB_REGION);
  assertEquals(await readRegion(ok({ country_code: "US", us_state: "NY" }), 42), GB_REGION);
  assertEquals(seen.length, 0);
  assertEquals(await readRegion(ok({ country_code: "US", us_state: "NY" }), ORG), { country: "US", usState: "NY" });
  assertEquals(seen, [["organization_region_get", { p_org: ORG }]]);
  assertEquals(await readRegion(() => Promise.resolve({ data: null, error: { message: "not a member" } }), ORG), GB_REGION);
  assertEquals(await readRegion(() => Promise.reject(new Error("down")), ORG), GB_REGION);
});
