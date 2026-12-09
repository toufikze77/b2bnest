// The company's country for the AI functions (docs/region-followup/README.md). The browser sends only the company id;
// the country is read server-side with the CALLER's JWT through public.organization_region_get, which checks that the
// caller is an active member of an open company. Nothing the browser says about the country is trusted. Anything
// unexpected (no id, not a uuid, not a member, an error, an unknown country or state) is GB, so UK behaviour is
// unchanged.
import { usStateRate } from "./us-sales-tax-rates.ts";

export type CountryCode = "GB" | "US" | "OTHER";
export interface Region { country: CountryCode; usState: string | null }

export const GB_REGION: Region = Object.freeze({ country: "GB", usState: null }) as Region;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** organization_region_get's answer, validated: only GB, US, OTHER, and a known two-letter state for the US. */
export function regionFromData(data: unknown): Region {
  if (!data || typeof data !== "object" || Array.isArray(data)) return GB_REGION;
  const d = data as Record<string, unknown>;
  const country = d.country_code;
  if (country === "US") {
    const st = typeof d.us_state === "string" && /^[A-Z]{2}$/.test(d.us_state) && usStateRate(d.us_state) ? d.us_state : null;
    return { country: "US", usState: st };
  }
  if (country === "OTHER") return { country: "OTHER", usState: null };
  return GB_REGION;
}

export type RegionRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

/** Reads the region of `organizationId` as the caller (their JWT client's rpc). GB for anything unexpected. */
export async function readRegion(rpc: RegionRpc | undefined, organizationId: unknown): Promise<Region> {
  if (!rpc || typeof organizationId !== "string" || !UUID.test(organizationId)) return GB_REGION;
  try {
    const { data, error } = await rpc("organization_region_get", { p_org: organizationId });
    return error ? GB_REGION : regionFromData(data);
  } catch {
    return GB_REGION;
  }
}
