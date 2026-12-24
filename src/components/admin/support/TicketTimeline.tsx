// docs/admin-tickets: the staff-only timeline of one platform ticket. Customer-facing replies and internal notes look
// clearly different; every piece of text is rendered as text, never as HTML.
import { Lock, Send } from 'lucide-react';
import { type StaffMember, type TicketEvent } from '@/lib/supportAdmin';
import { changeText, formatWhen } from './ticketFormat';

export default function TicketTimeline({ events, staff }: { events: TicketEvent[]; staff: StaffMember[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">No replies, notes or changes yet.</p>;
  return (
    <ol className="space-y-3" aria-label="Ticket history">
      {events.map((e) => {
        if (e.kind === 'note') {
          return (
            <li key={e.id} data-testid="event-note"
              className="rounded-md border border-yellow-400/70 bg-yellow-50 p-3 text-sm text-yellow-950 dark:border-yellow-500/50 dark:bg-yellow-950/40 dark:text-yellow-50">
              <p className="mb-1 flex flex-wrap items-center gap-1 text-xs font-semibold">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Internal note, not sent to the customer
                <span className="font-normal opacity-80">· {e.actor_name || 'A team member'} · {formatWhen(e.created_at)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words">{e.body}</p>
            </li>
          );
        }
        if (e.kind === 'reply') {
          const emailed = (e.meta as { emailed?: unknown } | null)?.emailed === true;
          return (
            <li key={e.id} data-testid="event-reply" className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
              <p className="mb-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-link">
                <Send className="h-3 w-3" aria-hidden="true" />
                Reply to customer, {emailed ? 'emailed' : 'saved, not emailed'}
                <span className="font-normal text-muted-foreground">· {e.actor_name || 'A team member'} · {formatWhen(e.created_at)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words">{e.body}</p>
            </li>
          );
        }
        return (
          <li key={e.id} data-testid="event-change" className="px-1 text-xs text-muted-foreground">
            {changeText(e, staff)} · {formatWhen(e.created_at)}
          </li>
        );
      })}
    </ol>
  );
}
