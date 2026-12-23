import { useEffect, useRef } from 'react';
import { Archive, CalendarDays, GanttChart, Inbox, KanbanSquare, LayoutDashboard, Layers, List, Target, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PmTab } from '@/lib/pmView';

const VIEWS: { key: PmTab; label: string; icon: typeof List }[] = [
  { key: 'list', label: 'List', icon: List },
  { key: 'kanban', label: 'Board', icon: KanbanSquare },
  { key: 'calendar', label: 'Calendar', icon: CalendarDays },
  { key: 'timeline', label: 'Timeline', icon: GanttChart },
  { key: 'summary', label: 'Summary', icon: LayoutDashboard },
  { key: 'goals', label: 'Goals', icon: Target },
  { key: 'forms', label: 'Work requests', icon: Inbox },
  { key: 'all', label: 'All work', icon: Layers },
  { key: 'archived', label: 'Archived', icon: Archive },
  { key: 'teams', label: 'Teams', icon: Users },
];

/**
 * The single view switcher for Projects & tasks. `active` comes from the URL.
 * Every view is a button in one full-width row. The buttons share any spare
 * width; when the row is too narrow it scrolls sideways instead of wrapping.
 */
export function ViewSwitcher({ active, onChange }: { active: PmTab; onChange: (t: PmTab) => void }) {
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Keep the current view visible on narrow screens. Only the row scrolls, never the page.
    const nav = navRef.current;
    const btn = activeRef.current;
    if (!nav || !btn) return;
    const left = btn.offsetLeft; // the nav is positioned, so this is measured from its edge
    const right = left + btn.offsetWidth;
    if (left < nav.scrollLeft) nav.scrollLeft = left;
    else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth;
  }, [active]);

  return (
    <nav
      ref={navRef}
      aria-label="Task views"
      className="relative flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {VIEWS.map(({ key, label, icon: Icon }) => (
        <Button
          key={key}
          ref={active === key ? activeRef : undefined}
          type="button"
          size="sm"
          variant={active === key ? 'default' : 'ghost'}
          aria-current={active === key ? 'page' : undefined}
          onClick={() => active !== key && onChange(key)}
          className="flex-[1_0_auto] gap-1.5 px-2.5"
        >
          <Icon className="h-4 w-4" aria-hidden />
          {label}
        </Button>
      ))}
    </nav>
  );
}
