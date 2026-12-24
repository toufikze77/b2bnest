// docs/admin-tickets: plain-text formatting for the ticket view and timeline.
import { priorityLabel, statusLabel, type StaffMember, type TicketEvent } from '@/lib/supportAdmin';

export const formatWhen = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';

function nameOf(id: unknown, staff: StaffMember[]): string {
  if (typeof id !== 'string' || !id) return 'nobody';
  return staff.find((s) => s.id === id)?.name ?? 'a team member';
}

/** One line for a status, priority or owner change. */
export function changeText(e: TicketEvent, staff: StaffMember[]): string {
  const who = e.actor_name || 'A team member';
  const m = (e.meta ?? {}) as { from?: unknown; to?: unknown };
  if (e.kind === 'status') return `${who} changed the status from ${statusLabel(m.from)} to ${statusLabel(m.to)}`;
  if (e.kind === 'priority') return `${who} changed the priority from ${priorityLabel(m.from)} to ${priorityLabel(m.to)}`;
  if (!m.to) return `${who} removed the owner`;
  return `${who} assigned the ticket to ${nameOf(m.to, staff)}`;
}
