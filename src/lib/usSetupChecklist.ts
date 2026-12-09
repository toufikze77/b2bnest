/**
 * US set-up checklist (docs/us-region/README.md). General guidance for a sole proprietor or an LLC; not legal or tax
 * advice. S corporations and C corporations are deliberately left out. Every link is to an official US government site
 * (irs.gov or sba.gov); the sales tax permit step links to the company's own state revenue page when one is chosen.
 */
export type UsSetupStep = {
  id: string;
  title: string;
  description: string;
  appliesTo: 'Both' | 'LLC' | 'Sole proprietor';
  links: { label: string; url: string }[];
};

export const US_SETUP_STEPS: UsSetupStep[] = [
  {
    id: 'us-structure',
    title: 'Choose a structure: sole proprietor or LLC',
    description:
      'A sole proprietor is one person trading in their own name, with no legal separation from the business. An LLC is formed under state law and generally keeps the owners’ personal assets separate from business debts.',
    appliesTo: 'Both',
    links: [
      { label: 'Choose a business structure (IRS)', url: 'https://www.irs.gov/pub/irs-pdf/p5868.pdf' },
      { label: 'Single-member LLCs (IRS)', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/single-member-limited-liability-companies' },
    ],
  },
  {
    id: 'us-state-registration',
    title: 'Register with your state',
    description:
      'An LLC files articles of organization with the state, usually the Secretary of State. A sole proprietor trading under a name other than their own may need to register that name with the state or county.',
    appliesTo: 'Both',
    links: [{ label: 'Launch your business (SBA)', url: 'https://www.sba.gov/counseling/launch-your-business/' }],
  },
  {
    id: 'us-ein',
    title: 'Get an EIN from the IRS',
    description:
      'An Employer Identification Number is your federal tax ID. It is free from the IRS; never pay a website for one. A single-member LLC with no employees may not need one, but many businesses get one to open a bank account.',
    appliesTo: 'Both',
    links: [{ label: 'Get an EIN (IRS)', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number' }],
  },
  {
    id: 'us-sales-tax-permit',
    title: 'Get a state sales tax permit, if you need one',
    description:
      'If you sell taxable goods or services in a state with sales tax, you usually register with that state’s revenue department before you start collecting it.',
    appliesTo: 'Both',
    links: [],
  },
  {
    id: 'us-bank',
    title: 'Open a business bank account',
    description: 'Keep business money apart from your personal account. It makes records and tax returns simpler.',
    appliesTo: 'Both',
    links: [{ label: 'What records to keep (IRS)', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/what-kind-of-records-should-i-keep' }],
  },
  {
    id: 'us-records',
    title: 'Keep records',
    description: 'Keep receipts, invoices and bank statements that back up your income and expenses, for as long as the IRS says.',
    appliesTo: 'Both',
    links: [
      { label: 'Starting a business and keeping records (IRS Publication 583)', url: 'https://www.irs.gov/publications/p583' },
      { label: 'How long to keep records (IRS)', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records' },
    ],
  },
];

export const US_SETUP_NOTE = 'General guidance, not legal or tax advice. Rules differ by state; check the official sources linked here.';
