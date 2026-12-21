// docs/security-1: the prices of the built-in templates, for create-payment. The server decides what a template costs;
// the browser's price is a display only. Edge Functions are deployed on their own and cannot import from src/, so this is
// a copy of src/data/sampleTemplates.ts (id, title, price in pence). src/test/templatePricesCopy.test.ts fails if the two
// differ. All built-in templates are priced in GBP.

export interface TemplatePrice { id: string; title: string; pence: number }

export const TEMPLATE_PRICES: readonly TemplatePrice[] = [
  { id: "1", title: "Comprehensive Non-Disclosure Agreement (NDA)", pence: 1999 },
  { id: "2", title: "Employee Onboarding Checklist & Forms Bundle", pence: 0 },
  { id: "3", title: "Professional Invoice Template with Tax Calculations", pence: 1299 },
  { id: "4", title: "Social Media Content Calendar Template", pence: 2999 },
  { id: "5", title: "Business Plan Template - Comprehensive", pence: 4999 },
  { id: "6", title: "Service Agreement Contract Template", pence: 0 },
  { id: "7", title: "Essential Business Software Guide & Referral Directory", pence: 0 },
  { id: "8", title: "Hardware Procurement Checklist & Vendor Directory", pence: 2499 },
  { id: "9", title: "Comprehensive Project Management Dashboard Template", pence: 3499 },
  { id: "10", title: "Professional Web Development Services - Premium Package", pence: 299999 },
  { id: "12", title: "Stripe Payment Integration Service", pence: 19900 },
  { id: "13", title: "SumUp Merchant Integration Service", pence: 19900 },
  { id: "14", title: "E-commerce Platform Integration Service", pence: 499999 },
  { id: "15", title: "SEO & Analytics Optimization Service", pence: 349999 },
  { id: "16", title: "Business Automation & Workflow Service", pence: 279999 },
  { id: "17", title: "Cloud Infrastructure & Security Service", pence: 449999 },
  { id: "18", title: "Customer Support System Integration", pence: 219999 },
  { id: "19", title: "Digital Marketing Automation Service", pence: 329999 },
];

/** The price of a built-in template, or undefined when the id is not one. */
export const builtInTemplatePrice = (id: string): TemplatePrice | undefined => TEMPLATE_PRICES.find((t) => t.id === id);
