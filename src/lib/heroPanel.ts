// The homepage hero panel (src/components/home/HeroPanel.tsx): the four steps from first contact to paid.
import { HOW_IT_WORKS } from './homepage';

export type HeroIcon = 'users' | 'file' | 'kanban' | 'receipt';

export interface HeroStep {
  /** The step's name, shared with the "How it works" section so the two never drift. */
  title: string;
  /** The part of B2BNEST where the step happens. */
  where: string;
  icon: HeroIcon;
}

/** No sample records: no names, amounts or dates. Only the real steps and the real places they happen. */
export const HERO_STEPS: HeroStep[] = [
  { title: HOW_IT_WORKS[0].title, where: 'CRM', icon: 'users' },
  { title: HOW_IT_WORKS[1].title, where: 'Quotes', icon: 'file' },
  { title: HOW_IT_WORKS[2].title, where: 'Projects', icon: 'kanban' },
  { title: HOW_IT_WORKS[3].title, where: 'Invoices', icon: 'receipt' },
];

/**
 * While playing, each step shows "Working" for HERO_WORK_MS and then "Done" for HERO_DONE_MS before the next one
 * starts (2.8 seconds a step). When all four are done the board holds for HERO_HOLD_MS, then starts again.
 */
export const HERO_WORK_MS = 2000;
export const HERO_DONE_MS = 800;
export const HERO_HOLD_MS = 3000;

/** The still frame (server HTML and reduced motion): the first two done, the third working, the last to do. */
export const HERO_STILL_STEP = 2;
