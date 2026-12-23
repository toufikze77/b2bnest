// Admin, Support (docs/support-loop): labels, the list call with its fallback, and the Respond call.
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

export interface SupportRow {
  id: string; title: string | null; type: string | null; category: string | null; priority: string | null; status: string | null;
  created_at: string | null; admin_response: string | null; requester: string | null;
  /** Only once docs/support-loop/proposal.sql is applied. */
  description?: string | null; user_id?: string | null;
}
export interface SupportOverview {
  rows: SupportRow[]; total: number;
  counts: Record<SupportStatus, number> & { high: number };
  /** true: the 4-argument function (docs/support-loop/proposal.sql) is not in the database yet. */
  legacy: boolean;
}

/** The address typed in the contact form, from the stored message ("Email (as typed): ..."). */
export function typedEmail(description: string | null | undefined): string | null {
  const m = /^Email \(as typed\): (.+)$/m.exec(description ?? '');
  return m ? m[1].trim() : null;
}

type OverviewAnswer = { rows?: SupportRow[]; total?: number; [count: string]: unknown } | null;

const missingFunction = (e: unknown) => {
  const x = e as { code?: string; message?: string } | null;
  return x?.code === 'PGRST202' || /could not find the function/i.test(x?.message ?? '');
};

/**
 * Reads the list through the 4-argument admin_support_overview. Before its SQL is applied, falls back to the
 * 3-argument one (no message text, no source filter) and reads the in-progress, completed and closed counts with
 * three small calls, so the cards always show the real statuses.
 */
export async function loadSupportOverview(o: { status: string; source: SupportSource; limit: number; offset: number }): Promise<SupportOverview> {
  try {
    const d = await adminRpc<OverviewAnswer>('admin_support_overview', { _status: o.status, _limit: o.limit, _offset: o.offset, _source: o.source });
    return {
      rows: d?.rows ?? [], total: Number(d?.total ?? 0), legacy: false,
      counts: { open: Number(d?.open ?? 0), in_progress: Number(d?.in_progress ?? 0), completed: Number(d?.completed ?? 0), closed: Number(d?.closed ?? 0), high: Number(d?.high ?? 0) },
    };
  } catch (e) {
    if (!missingFunction(e)) throw e;
  }
  const d = await adminRpc<OverviewAnswer>('admin_support_overview', { _status: o.status, _limit: o.limit, _offset: o.offset });
  const totalFor = async (status: string) => Number((await adminRpc<OverviewAnswer>('admin_support_overview', { _status: status, _limit: 1, _offset: 0 }))?.total ?? 0);
  const [in_progress, completed, closed] = await Promise.all([totalFor('in_progress'), totalFor('completed'), totalFor('closed')]);
  return {
    rows: d?.rows ?? [], total: Number(d?.total ?? 0), legacy: true,
    counts: { open: Number(d?.open ?? 0), in_progress, completed, closed, high: Number(d?.urgent ?? 0) },
  };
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
};

/** Saves the reply and status through admin-support-respond, which also emails it when asked. */
export async function respondToRequest(body: { id: string; response: string; status: SupportStatus; email: boolean }): Promise<RespondOutcome> {
  const { data, error } = await supabase.functions.invoke('admin-support-respond', { body });
  if (error) {
    let message = '';
    const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
    try { message = String(((await ctx?.json?.()) as { message?: string } | undefined)?.message ?? ''); } catch { /* no body */ }
    return { ok: false, title: 'Reply not saved', description: message || 'The reply was not saved. Nothing was emailed. Try again.' };
  }
  const email = (data as { email?: { sent?: boolean; reason?: string } } | null)?.email;
  if (email?.sent) return { ok: true, title: 'Reply saved and emailed', description: 'The requester was emailed. Their reply will go to support@b2bnest.online.' };
  return { ok: true, title: 'Reply saved', description: NOT_SENT[email?.reason ?? ''] ?? 'Not emailed.' };
}
