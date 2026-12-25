// The company that operates B2BNEST, for the Edge Functions. src/lib/operator.ts holds the same values for the app,
// and src/test/operatorDetails.test.ts keeps the two identical. No Deno or browser APIs, so it runs everywhere.
// As given by the owner on 25 Dec 2026 (not yet checked against the Companies House certificate): docs/operator-change.
export const OPERATOR = {
  /** Written exactly as at Companies House. */
  legalName: "B2BNEST LTD",
  companyNumber: "17653697",
  registeredOfficeLines: ["66 Paul Street", "London", "England", "EC2A 4NA"],
  /** The style every page and email uses. */
  registeredOffice: "66 Paul Street, London, England, EC2A 4NA",
  /** With the country, for places that need it in full. */
  registeredOfficeFull: "66 Paul Street, London, England, United Kingdom, EC2A 4NA",
  country: "United Kingdom",
  /** As the pages write it: "Registered in England & Wales". */
  jurisdiction: "England & Wales",
  privacyEmail: "info@b2bnest.online",
  supportEmail: "support@b2bnest.online",
} as const;

/** "B2BNEST LTD (Company No. 17653697)" */
export const OPERATOR_NAME_AND_NUMBER = `${OPERATOR.legalName} (Company No. ${OPERATOR.companyNumber})`;
