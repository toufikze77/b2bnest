// docs/admin-tickets: plain-text formatting for the ticket view and timeline.
import { priorityLabel, statusLabel, type StaffMember, type TicketEvent } from '@/lib/supportAdmin';

export const formatWhen = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';

function nameOf(id: unknown, staff: StaffMember[]): string {
  if (typeof id !== 'string' || !id) return 'nobody';
  return staff.find((s) => s.id === id)?.name ?? 'a team member';
}

const NOT_EMAILED: Record<string, string> = {
  not_requested: 'customer not emailed (box unticked)',
  no_email: 'customer not emailed (no verified account email)',
  duplicate: 'customer not emailed (already told in the last hour)',
  limit: 'customer not emailed (email limit reached)',
  not_set_up: 'customer not emailed (email sending not set up)',
  failed: 'customer not emailed (the email service refused it)',
  uncertain: 'email not confirmed (check before sending again)',
};
export const notEmailedText = (reason: unknown) => NOT_EMAILED[String(reason)] ?? 'customer not emailed';

/** One line for a status, priority or owner change. */
export function changeText(e: TicketEvent, staff: StaffMember[]): string {
  const who = e.actor_name || 'A team member';
  const m = (e.meta ?? {}) as { from?: unknown; to?: unknown };
  if (e.kind === 'status') {
    const n = (e.meta ?? {}) as { emailed?: unknown; not_sent?: unknown };
    // docs/ticket-status-emails: Completed and Closed record whether the requester was told.
    if (typeof n.emailed === 'boolean') {
      const outcome = n.emailed ? 'customer emailed' : notEmailedText(n.not_sent);
      return `Status changed to ${statusLabel(m.to)}, ${outcome} · ${who}`;
    }
    return `${who} changed the status from ${statusLabel(m.from)} to ${statusLabel(m.to)}`;
  }
  if (e.kind === 'priority') return `${who} changed the priority from ${priorityLabel(m.from)} to ${priorityLabel(m.to)}`;
  if (!m.to) return `${who} removed the owner`;
  return `${who} assigned the ticket to ${nameOf(m.to, staff)}`;
}
