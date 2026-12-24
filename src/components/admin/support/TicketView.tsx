// docs/admin-tickets: one platform ticket in a side panel. Header (number, status, priority, owner, requester, times),
// the original message, the timeline, and a composer with "Reply to customer" (the docs/support-loop email flow,
// unchanged) and "Internal note" (staff only, never sent). Before the docs/admin-tickets SQL is applied it shows what
// the older functions give and explains what is missing. Requester text is always rendered as text, never as HTML.
// docs/ticket-status-emails: status changes go through admin-support-respond (which saves, records and, for Completed
// or Closed, emails the requester when the box is ticked); priority and owner stay on admin_support_ticket_update.
import { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Mail, RotateCcw } from 'lucide-react';
import TicketNumber from './TicketNumber';
import TicketTimeline from './TicketTimeline';
import { formatWhen } from './ticketFormat';
import {
  addTicketNote, announceSupportChange, changeTicketStatus, isContactRow, isNoticeStatus, NOTICE_LABEL, isTicketNumber, loadTicket, NEEDS_TICKETS_SQL, NOTE_MAX, PRIORITY_LABEL,
  priorityLabel, respondToRequest, STATUS_LABEL, statusLabel, SUPPORT_PRIORITIES, SUPPORT_STATUSES, type StaffMember,
  type SupportMode, type SupportPriority, type SupportRow, type SupportStatus, ticketErrorMessage, type TicketDetail, typedEmail,
  updateTicket,
} from '@/lib/supportAdmin';

export function ContactBadge() {
  return <Badge variant="outline" className="gap-1 whitespace-nowrap border-primary/40 text-link"><Mail className="h-3 w-3" aria-hidden="true" />Contact form</Badge>;
}

const UNASSIGNED = '__unassigned__';

interface Props {
  row: SupportRow | null;
  mode: SupportMode;
  staff: StaffMember[];
  onClose: () => void;
  /** Something changed: the list should reload. */
  onChanged: () => void;
}

export default function TicketView({ row, mode, staff, onClose, onChanged }: Props) {
  const { toast } = useToast();
  const tickets = mode === 'tickets';
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState('reply');
  const [response, setResponse] = useState('');
  const [nextStatus, setNextStatus] = useState<SupportStatus>('completed');
  const [sendEmail, setSendEmail] = useState(true);
  const [notifyReply, setNotifyReply] = useState(true);
  const [pendingStatus, setPendingStatus] = useState<SupportStatus | null>(null);
  const [notifyStatus, setNotifyStatus] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const id = row?.id ?? null;
  useEffect(() => {
    if (!row) return;
    setDetail(null); setLoadError(null); setTab('reply'); setNote('');
    setResponse(row.admin_response || '');
    setNextStatus(row.status === 'open' || !row.status ? 'completed' : (row.status as SupportStatus));
    setSendEmail(true); setNotifyReply(true); setPendingStatus(null); setNotifyStatus(true);
    if (!tickets) return;
    let live = true;
    loadTicket(row.id).then((d) => { if (live) setDetail(d); }).catch((e) => { if (live) setLoadError(ticketErrorMessage(e)); });
    return () => { live = false; };
    // Reload only when another ticket is opened, not when the list refreshes the same row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, tickets]);

  const t: SupportRow | null = detail?.ticket ?? row;
  const typed = t && isContactRow(t) ? typedEmail(t.description) : null;
  const number = isTicketNumber(t?.ticket_number) ? t!.ticket_number! : null;

  /** Status changes: through the Edge Function, then the ticket is read again for the new history. */
  const applyStatus = async (status: SupportStatus, notify: boolean) => {
    if (!t) return;
    setBusy(true);
    const out = await changeTicketStatus({ id: t.id, status, notify: isNoticeStatus(status) && notify });
    toast({ title: out.title, description: out.description, ...(out.ok ? {} : { variant: 'destructive' as const }) });
    if (out.ok) {
      setPendingStatus(null);
      try { setDetail(await loadTicket(t.id)); } catch (e) { setLoadError(ticketErrorMessage(e)); }
      announceSupportChange();
      onChanged();
    }
    setBusy(false);
  };

  const change = async (c: { priority?: SupportPriority; assignee?: string | null }) => {
    if (!t) return;
    setBusy(true);
    try {
      setDetail(await updateTicket(t.id, c));
      toast({ title: 'Ticket updated' });
      announceSupportChange();
      onChanged();
    } catch (e) {
      toast({ title: 'Ticket not updated', description: ticketErrorMessage(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const replyNotice = isNoticeStatus(nextStatus) && nextStatus !== t?.status;
  const saveReply = async () => {
    if (!t) return;
    setBusy(true);
    const out = await respondToRequest({ id: t.id, response, status: nextStatus, email: sendEmail, notify: replyNotice && notifyReply });
    setBusy(false);
    toast({ title: out.title, description: out.description, ...(out.ok ? {} : { variant: 'destructive' as const }) });
    if (!out.ok) return;
    setResponse('');
    announceSupportChange();
    onChanged();
    onClose();
  };

  const saveNote = async () => {
    if (!t) return;
    setBusy(true);
    try {
      setDetail(await addTicketNote(t.id, note));
      setNote('');
      toast({ title: 'Internal note added', description: 'Only the B2BNEST team can see it.' });
    } catch (e) {
      toast({ title: 'Note not added', description: ticketErrorMessage(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const noteLength = note.trim().length;
  const firstResponse = t?.first_response_at
    ? formatWhen(t.first_response_at)
    : t?.admin_response ? 'Answered before ticket numbers (time not recorded)' : 'No reply yet';

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl" data-testid="ticket-view">
        {t && (
          <>
            <SheetHeader className="space-y-2 pr-6 text-left">
              <div className="flex flex-wrap items-center gap-2">
                {number && <TicketNumber value={number} />}
                <Badge variant="outline">{statusLabel(t.status)}</Badge>
                <Badge variant={t.priority === 'high' ? 'destructive' : 'secondary'}>{priorityLabel(t.priority)}</Badge>
                {isContactRow(t) && <ContactBadge />}
              </div>
              <SheetTitle className="break-words">{t.title || 'Support request'}</SheetTitle>
              <SheetDescription asChild>
                <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">From</dt>
                  <dd className="break-words">{t.requester || 'Unknown'}{t.requester_email ? ` (${t.requester_email})` : ''}</dd>
                  {typed && (<><dt className="text-muted-foreground">Typed</dt><dd className="break-all">{typed}</dd></>)}
                  <dt className="text-muted-foreground">Created</dt><dd>{formatWhen(t.created_at) || 'Unknown'}</dd>
                  {tickets && (<><dt className="text-muted-foreground">First response</dt><dd>{firstResponse}</dd></>)}
                </dl>
              </SheetDescription>
            </SheetHeader>

            {!tickets && <p className="mt-4 rounded-md border border-dashed p-3 text-sm text-muted-foreground" role="note">{NEEDS_TICKETS_SQL}</p>}
            {loadError && <p className="mt-4 text-sm text-destructive" role="alert">{loadError}</p>}

            {tickets && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="ticket-owner">Owner</Label>
                  <Select value={t.assignee_id ?? UNASSIGNED} disabled={busy}
                    onValueChange={(v) => change({ assignee: v === UNASSIGNED ? null : v })}>
                    <SelectTrigger id="ticket-owner"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                      {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      {t.assignee_id && !staff.some((s) => s.id === t.assignee_id) && (
                        <SelectItem value={t.assignee_id}>{t.assignee_name || 'A team member'}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ticket-status">Ticket status</Label>
                  <Select value={pendingStatus ?? ((t.status as SupportStatus) || 'open')} disabled={busy}
                    onValueChange={(v) => { setPendingStatus(v === t.status ? null : v as SupportStatus); setNotifyStatus(true); }}>
                    <SelectTrigger id="ticket-status"><SelectValue /></SelectTrigger>
                    <SelectContent>{SUPPORT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ticket-priority">Priority</Label>
                  <Select value={(t.priority as SupportPriority) || 'medium'} disabled={busy} onValueChange={(v) => change({ priority: v as SupportPriority })}>
                    <SelectTrigger id="ticket-priority"><SelectValue /></SelectTrigger>
                    <SelectContent>{SUPPORT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABEL[p]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {tickets && pendingStatus && (
              <div className="mt-3 space-y-3 rounded-md border bg-muted/40 p-3" role="group" aria-label="Confirm status change" data-testid="status-change">
                <p className="text-sm">Change the status from {statusLabel(t.status)} to {statusLabel(pendingStatus)}?</p>
                {isNoticeStatus(pendingStatus) && (
                  <div className="flex items-start gap-2">
                    <Checkbox id="status-notify" checked={notifyStatus} onCheckedChange={(v) => setNotifyStatus(v === true)} />
                    <div>
                      <Label htmlFor="status-notify">{NOTICE_LABEL}</Label>
                      <p className="text-xs text-muted-foreground">
                        One short email to their verified account email{number ? `, with ${number} in the subject` : ''}, saying it is {pendingStatus === 'closed' ? 'closed' : 'resolved'} and that they can reply.
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => setPendingStatus(null)}>Cancel</Button>
                  <Button size="sm" disabled={busy} onClick={() => applyStatus(pendingStatus, notifyStatus)}>
                    {busy ? 'Saving…' : isNoticeStatus(pendingStatus) && notifyStatus ? 'Change status and email' : 'Change status'}
                  </Button>
                </div>
              </div>
            )}

            {tickets && !pendingStatus && (t.status === 'completed' || t.status === 'closed') && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>Replies from the requester arrive in the support@ mailbox. Reopen the ticket if they still need help.</span>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => applyStatus('open', false)}>
                  <RotateCcw className="mr-1 h-4 w-4" aria-hidden="true" />Reopen
                </Button>
              </div>
            )}

            <section className="mt-5 space-y-2" aria-labelledby="ticket-message-heading">
              <h3 id="ticket-message-heading" className="text-sm font-semibold">Message</h3>
              {t.description ? (
                <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-muted/40 p-3 text-sm" data-testid="support-message">
                  {t.description}
                </div>
              ) : <p className="text-sm text-muted-foreground">The message text needs the database update in docs/support-loop.</p>}
            </section>

            {tickets ? (
              <section className="mt-5 space-y-2" aria-labelledby="ticket-history-heading">
                <h3 id="ticket-history-heading" className="text-sm font-semibold">History</h3>
                {detail ? <TicketTimeline events={detail.events} staff={staff} /> : !loadError && <p className="text-sm text-muted-foreground">Loading…</p>}
              </section>
            ) : t.admin_response ? (
              <section className="mt-5 space-y-2">
                <h3 className="text-sm font-semibold">Last reply</h3>
                <div className="whitespace-pre-wrap break-words rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">{t.admin_response}</div>
              </section>
            ) : null}

            <Tabs value={tab} onValueChange={setTab} className="mt-6">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="reply">Reply to customer</TabsTrigger>
                <TabsTrigger value="note">Internal note</TabsTrigger>
              </TabsList>
              <TabsContent value="reply" className="space-y-3">
                <Label htmlFor="support-reply">Reply</Label>
                <Textarea id="support-reply" rows={6} placeholder="Write a reply" value={response} onChange={(e) => setResponse(e.target.value)} />
                <div className="flex flex-wrap items-center gap-3">
                  <Label htmlFor="support-status">Status</Label>
                  <Select value={nextStatus} onValueChange={(v) => setNextStatus(v as SupportStatus)}>
                    <SelectTrigger id="support-status" className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>{SUPPORT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex items-start gap-2">
                  <Checkbox id="support-email" checked={sendEmail} onCheckedChange={(v) => setSendEmail(v === true)} />
                  <div>
                    <Label htmlFor="support-email">Email this reply to the requester</Label>
                    <p className="text-xs text-muted-foreground">
                      Sent to their verified account email{number ? `, with ${number} in the subject` : ''}. Their reply goes to support@b2bnest.online, not to this page.
                    </p>
                  </div>
                </div>
                {replyNotice && (
                  <div className="flex items-start gap-2">
                    <Checkbox id="support-notify" checked={notifyReply} onCheckedChange={(v) => setNotifyReply(v === true)} />
                    <div>
                      <Label htmlFor="support-notify">{NOTICE_LABEL}</Label>
                      <p className="text-xs text-muted-foreground">With reply text and both boxes ticked, they get one email: the reply, ending with a line about the new status.</p>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
                  <Button disabled={busy} onClick={saveReply}>
                    {busy ? 'Saving…' : (sendEmail && response.trim()) || (replyNotice && notifyReply) ? 'Save and email' : 'Save'}
                  </Button>
                </div>
              </TabsContent>
              <TabsContent value="note" className="space-y-3">
                {tickets ? (
                  <>
                    <Label htmlFor="support-note">Internal note</Label>
                    <Textarea id="support-note" rows={5} maxLength={NOTE_MAX} placeholder="Only the B2BNEST team can see this"
                      value={note} onChange={(e) => setNote(e.target.value)} aria-describedby="support-note-help"
                      className="border-yellow-400/70 bg-yellow-50/60 dark:bg-yellow-950/30" />
                    <p id="support-note-help" className="text-xs text-muted-foreground">
                      Not sent to the customer and never shown to them. {noteLength.toLocaleString('en-GB')} of {NOTE_MAX.toLocaleString('en-GB')} characters.
                    </p>
                    <div className="flex justify-end">
                      <Button disabled={busy || noteLength === 0} onClick={saveNote}>{busy ? 'Saving…' : 'Add internal note'}</Button>
                    </div>
                  </>
                ) : <p className="text-sm text-muted-foreground" role="note">{NEEDS_TICKETS_SQL}</p>}
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
