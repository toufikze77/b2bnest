// Admin, Support (docs/support-loop, docs/admin-tickets): labels, the list call with its fallbacks, the ticket calls
// and the reply call. Platform tickets only (public.feedback_requests): nothing here touches the customer support desk.
import { supabase } from '@/integrations/supabase/client';
import { adminRpc } from '@/lib/adminApi';

/** The statuses public.feedback_requests allows (its check constraint). */
export const SUPPORT_STATUSES = ['open', 'in_progress', 'completed', 'closed'] as const;
export type SupportStatus = typeof SUPPORT_STATUSES[number];
export const STATUS_LABEL: Record<SupportStatus, string> = { open: 'Open', in_progress: 'In progress', completed: 'Completed', closed: 'Closed' };
export const statusLabel = (s: unknown) => STATUS_LABEL[s as SupportStatus] ?? (typeof s === 'string' && s ? s : 'Open');

export type SupportSource = 'all' | 'contact' | 'feedback';
export const CONTACT_CATEGORY = 'contact';
export const isContactRow = (r: { category?: string | null }) => r.category === CONTACT_CATEGORY;

export const SUPPORT_PRIORITIES = ['low', 'medium', 'high'] as const;
export type SupportPriority = typeof SUPPORT_PRIORITIES[number];
export const PRIORITY_LABEL: Record<SupportPriority, string> = { low: 'Low', medium: 'Medium', high: 'High' };
export const priorityLabel = (p: unknown) => PRIORITY_LABEL[p as SupportPriority] ?? 'Medium';

/** A platform ticket number. Made only by the database (docs/admin-tickets); never invented here. */
export const TICKET_NUMBER = /^BN-[0-9]{6,}$/;
export const isTicketNumber = (v: unknown): v is string => typeof v === 'string' && TICKET_NUMBER.test(v);
export const ticketPath = (n: string) => `/admin/support/${encodeURIComponent(n)}`;
export const NEEDS_TICKETS_SQL = 'Ticket numbers, owners and internal notes need the database update in docs/admin-tickets, which has not been applied yet.';

export interface SupportRow {
  id: string; title: string | null; type: string | null; category: string | null; priority: string | null; status: string | null;
  created_at: string | null; admin_response: string | null; requester: string | null;
  /** Only once docs/support-loop/proposal.sql is applied. */
  description?: string | null; user_id?: string | null;
  /** Only once docs/admin-tickets/proposal.sql is applied. */
  ticket_number?: string | null; assignee_id?: string | null; assignee_name?: string | null; requester_email?: string | null;
  first_response_at?: string | null; resolved_at?: string | null; closed_at?: string | null; updated_at?: string | null;
}
/** tickets: docs/admin-tickets is applied. standard: only docs/support-loop. legacy: neither. */
export type SupportMode = 'tickets' | 'standard' | 'legacy';
export interface SupportOverview {
  rows: SupportRow[]; total: number;
  counts: Record<SupportStatus, number> & { high: number; unassigned_open: number | null };
  mode: SupportMode;
  /** true: the 4-argument function (docs/support-loop/proposal.sql) is not in the database yet. */
  legacy: boolean;
}
export type AssigneeFilter = 'all' | 'me' | 'unassigned' | string;
export interface OverviewQuery {
  status: string; source: SupportSource; limit: number; offset: number;
  search?: string; assignee?: AssigneeFilter; priority?: 'all' | SupportPriority;
}

/** The address typed in the contact form, from the stored message ("Email (as typed): ..."). */
export function typedEmail(description: string | null | undefined): string | null {
  const m = /^Email \(as typed\): (.+)$/m.exec(description ?? '');
  return m ? m[1].trim() : null;
}

type OverviewAnswer = { rows?: SupportRow[]; total?: number; [count: string]: unknown } | null;

export const missingFunction = (e: unknown) => {
  const x = e as { code?: string; message?: string } | null;
  return x?.code === 'PGRST202' || /could not find the function/i.test(x?.message ?? '');
};

const counts = (d: OverviewAnswer) => ({
  open: Number(d?.open ?? 0), in_progress: Number(d?.in_progress ?? 0), completed: Number(d?.completed ?? 0), closed: Number(d?.closed ?? 0),
  high: Number(d?.high ?? 0), unassigned_open: d && d.unassigned_open !== undefined ? Number(d.unassigned_open) : null,
});

/**
 * Reads the list through the 7-argument admin_support_overview (docs/admin-tickets: numbers, owner, search). Before
 * that SQL is applied, falls back to the 4-argument one (docs/support-loop), and before that to the 3-argument one
 * (no message text, no source filter), reading the in-progress, completed and closed counts with three small calls so
 * the cards always show the real statuses.
 */
export async function loadSupportOverview(o: OverviewQuery): Promise<SupportOverview> {
  try {
    const d = await adminRpc<OverviewAnswer>('admin_support_overview', {
      _status: o.status, _limit: o.limit, _offset: o.offset, _source: o.source,
      _search: o.search?.trim() ? o.search.trim() : null, _assignee: o.assignee ?? 'all', _priority: o.priority ?? 'all',
    });
    return { rows: d?.rows ?? [], total: Number(d?.total ?? 0), legacy: false, mode: 'tickets', counts: counts(d) };
  } catch (e) {
    if (!missingFunction(e)) throw e;
  }
  try {
    const d = await adminRpc<OverviewAnswer>('admin_support_overview', { _status: o.status, _limit: o.limit, _offset: o.offset, _source: o.source });
    return { rows: d?.rows ?? [], total: Number(d?.total ?? 0), legacy: false, mode: 'standard', counts: { ...counts(d), unassigned_open: null } };
  } catch (e) {
    if (!missingFunction(e)) throw e;
  }
  const d = await adminRpc<OverviewAnswer>('admin_support_overview', { _status: o.status, _limit: o.limit, _offset: o.offset });
  const totalFor = async (status: string) => Number((await adminRpc<OverviewAnswer>('admin_support_overview', { _status: status, _limit: 1, _offset: 0 }))?.total ?? 0);
  const [in_progress, completed, closed] = await Promise.all([totalFor('in_progress'), totalFor('completed'), totalFor('closed')]);
  return {
    rows: d?.rows ?? [], total: Number(d?.total ?? 0), legacy: true, mode: 'legacy',
    counts: { open: Number(d?.open ?? 0), in_progress, completed, closed, high: Number(d?.urgent ?? 0), unassigned_open: null },
  };
}

// ------------------------------------------------------------------------------------- tickets (docs/admin-tickets)
export type TicketEventKind = 'note' | 'reply' | 'status' | 'assign' | 'priority';
export interface TicketEvent {
  id: string; kind: TicketEventKind; body: string | null; meta: Record<string, unknown> | null; created_at: string;
  actor_id: string | null; actor_name: string | null;
}
export interface TicketDetail { ticket: SupportRow; events: TicketEvent[] }
export interface StaffMember { id: string; name: string }

export const loadTicket = (id: string) => adminRpc<TicketDetail>('admin_support_ticket', { _id: id });

/** Changes status, priority or owner. Leave a field out to keep it; assignee null removes the owner. */
export function updateTicket(id: string, change: { status?: SupportStatus; priority?: SupportPriority; assignee?: string | null }) {
  return adminRpc<TicketDetail>('admin_support_ticket_update', {
    _id: id, _status: change.status ?? null, _priority: change.priority ?? null,
    _assignee: change.assignee ?? null, _set_assignee: change.assignee !== undefined,
  });
}

export const NOTE_MAX = 5000;
export const addTicketNote = (id: string, body: string) => adminRpc<TicketDetail>('admin_support_ticket_note', { _id: id, _body: body });
export const loadStaff = async () => (await adminRpc<StaffMember[] | null>('admin_support_staff', {})) ?? [];

/** The row with exactly this number, or null. Searches by number, so it needs docs/admin-tickets. */
export async function findTicketByNumber(n: string): Promise<SupportRow | null> {
  if (!isTicketNumber(n)) return null;
  const d = await adminRpc<OverviewAnswer>('admin_support_overview', {
    _status: 'all', _limit: 5, _offset: 0, _source: 'all', _search: n, _assignee: 'all', _priority: 'all',
  });
  return (d?.rows ?? []).find((r) => r.ticket_number === n) ?? null;
}

const RPC_MESSAGES: [RegExp, string][] = [
  [/SUPPORT_NOTE_LENGTH/, `A note is 1 to ${NOTE_MAX.toLocaleString('en-GB')} characters.`],
  [/SUPPORT_BAD_ASSIGNEE/, 'Only super admins can own a platform ticket.'],
  [/SUPPORT_NOT_FOUND/, 'This ticket no longer exists.'],
  [/MFA_REQUIRED/, 'Enter your two-step code first, then try again.'],
  [/Not authorized/, 'Only super admins can change platform tickets.'],
];
/** A plain message for an error from the ticket functions. */
export function ticketErrorMessage(e: unknown): string {
  const m = String((e as { message?: string } | null)?.message ?? e ?? '');
  return RPC_MESSAGES.find(([re]) => re.test(m))?.[1] ?? 'Something went wrong. Nothing was changed. Try again.';
}

/** Admin pages listen for this to refresh the "unassigned" count after a change. */
export const SUPPORT_CHANGED_EVENT = 'b2bnest:admin-support-changed';
export const announceSupportChange = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(SUPPORT_CHANGED_EVENT)); };

/** How many open tickets have no owner, or null when that is not known (docs/admin-tickets not applied, or no access). */
export async function loadUnassignedOpen(): Promise<number | null> {
  try {
    const d = await adminRpc<OverviewAnswer>('admin_support_overview', {
      _status: 'open', _limit: 1, _offset: 0, _source: 'all', _search: null, _assignee: 'unassigned', _priority: 'all',
    });
    return d && d.unassigned_open !== undefined ? Number(d.unassigned_open) : null;
  } catch {
    return null;
  }
}

export interface RespondOutcome { ok: boolean; title: string; description: string }

const NOT_SENT: Record<string, string> = {
  not_requested: 'Not emailed: you chose to save only.',
  no_reply_text: 'Not emailed: there is no reply text.',
  no_email: 'Not emailed: the requester has no verified email address.',
  not_set_up: "Not emailed: email sending isn't set up on the server.",
  limit: 'Not emailed: the reply email limit was reached. Try again later.',
  failed: 'Not emailed: the email service refused it. Nothing was sent.',
  uncertain: "Not confirmed: the email may or may not have been sent. Check before sending again.",
  duplicate: 'Not emailed: the requester was already told about this status in the last hour.',
};

/** docs/ticket-status-emails: moving to these statuses emails the requester (ticked by default). */
export const NOTICE_STATUSES: readonly SupportStatus[] = ['completed', 'closed'];
export const isNoticeStatus = (s: unknown): boolean => NOTICE_STATUSES.includes(s as SupportStatus);
export const NOTICE_LABEL = 'Email the requester about this status change';

async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
  try { return String(((await ctx?.json?.()) as { message?: string } | undefined)?.message ?? ''); } catch { return ''; }
}

/**
 * docs/ticket-status-emails: a status change through admin-support-respond (no reply text: the saved reply is kept).
 * The function saves the status, writes the timeline and audit rows, and emails the requester for completed or closed
 * when `notify` is true. Priority and owner still go through admin_support_ticket_update.
 */
export async function changeTicketStatus(body: { id: string; status: SupportStatus; notify: boolean }): Promise<RespondOutcome> {
  const { data, error } = await supabase.functions.invoke('admin-support-respond', { body });
  if (error) return { ok: false, title: 'Status not changed', description: (await functionError(error)) || 'The status was not saved. Nothing was emailed. Try again.' };
  const d = (data ?? {}) as { unchanged?: boolean; notice?: { sent?: boolean; reason?: string } };
  const title = `Status changed to ${statusLabel(body.status)}`;
  if (d.unchanged) return { ok: true, title: `Already ${statusLabel(body.status)}`, description: 'Nothing changed and nothing was emailed.' };
  if (!d.notice) return { ok: true, title, description: 'No email is sent for this status.' };
  if (d.notice.sent) return { ok: true, title, description: 'The requester was emailed. Their reply will go to support@b2bnest.online.' };
  return { ok: true, title, description: d.notice.reason === 'not_requested' ? 'Not emailed: you chose not to.' : NOT_SENT[d.notice.reason ?? ''] ?? 'Not emailed.' };
}

/** Saves the reply and status through admin-support-respond, which also emails it when asked (one email at most). */
export async function respondToRequest(body: { id: string; response: string; status: SupportStatus; email: boolean; notify?: boolean }): Promise<RespondOutcome> {
  const { data, error } = await supabase.functions.invoke('admin-support-respond', { body });
  if (error) {
    const message = await functionError(error);
    return { ok: false, title: 'Reply not saved', description: message || 'The reply was not saved. Nothing was emailed. Try again.' };
  }
  const email = (data as { email?: { sent?: boolean; reason?: string; kind?: string } } | null)?.email;
  if (email?.sent && email.kind === 'status') return { ok: true, title: 'Saved and status email sent', description: 'The requester was told about the new status.' };
  if (email?.sent) return { ok: true, title: 'Reply saved and emailed', description: 'The requester was emailed. Their reply will go to support@b2bnest.online.' };
  return { ok: true, title: 'Reply saved', description: NOT_SENT[email?.reason ?? ''] ?? 'Not emailed.' };
}
