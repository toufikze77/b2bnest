// The homepage hero panel (src/components/home/HeroPanel.tsx): the four steps from first contact to paid.
import { HOW_IT_WORKS } from './homepage';

export interface HeroStep {
  /** The step's name, shared with the "How it works" section so the two never drift. */
  title: string;
  /** The part of B2BNEST where the step happens. */
  where: string;
  /** What is done there, shown in the pop-up beside the row. Each is something the product really does. */
  action: string;
}

/**
 * No sample records: no names, amounts or dates. Only the real steps and the real places they happen:
 * a deal moves to the Won stage in the CRM, a quote goes out as a PDF, project tasks are shared with the team,
 * and an invoice is marked paid.
 */
export const HERO_STEPS: HeroStep[] = [
  { title: HOW_IT_WORKS[0].title, where: 'CRM', action: 'Deal moved to Won' },
  { title: HOW_IT_WORKS[1].title, where: 'Quotes', action: 'Quote sent as a PDF' },
  { title: HOW_IT_WORKS[2].title, where: 'Projects', action: 'Tasks shared with the team' },
  { title: HOW_IT_WORKS[3].title, where: 'Invoices', action: 'Invoice marked paid' },
];

/** While playing: how long a step shows "Working", then "Done", and how long the finished board holds before it starts again. */
export const HERO_WORK_MS = 1400;
export const HERO_DONE_MS = 900;
export const HERO_HOLD_MS = 2600;
