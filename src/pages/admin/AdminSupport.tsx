// Admin, Support: the B2BNEST team's platform tickets (docs/support-loop, docs/admin-tickets). Contact form messages
// and in-app feedback, each with a ticket number (BN-000123), an owner, a status and a staff-only timeline.
// Separate from the customer support desk (support_tickets, T-00013) that companies run for their own customers.
// Works before and after the SQL: it feature-detects the 7-, 4- and 3-argument admin_support_overview.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminStatCard from '@/components/admin/AdminStatCard';
import TicketNumber from '@/components/admin/support/TicketNumber';
import TicketView, { ContactBadge } from '@/components/admin/support/TicketView';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { LifeBuoy, AlertTriangle, CheckCircle2, Clock, Archive, UserX, Search } from 'lucide-react';
import {
  type AssigneeFilter, findTicketByNumber, isContactRow, isTicketNumber, loadStaff, loadSupportOverview, NEEDS_TICKETS_SQL,
  PRIORITY_LABEL, priorityLabel, STATUS_LABEL, statusLabel, type StaffMember, SUPPORT_PRIORITIES, SUPPORT_STATUSES,
  type SupportOverview, type SupportPriority, type SupportRow, type SupportSource, ticketPath, typedEmail,
} from '@/lib/supportAdmin';

const PAGE_SIZE = 25;
const SEARCH_DELAY_MS = 300;

export default function AdminSupport() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const params = useParams<{ ticket?: string }>();
  const [query] = useSearchParams();
  const linked = (params.ticket ?? query.get('ticket') ?? '').trim().toUpperCase() || null;

  const [status, setStatus] = useState('all');
  const [source, setSource] = useState<SupportSource>('all');
  const [priority, setPriority] = useState<'all' | SupportPriority>('all');
  const [assignee, setAssignee] = useState<AssigneeFilter>('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<SupportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<SupportRow | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const handledLink = useRef<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setPage(0); setSearch(searchText.trim()); }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [searchText]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadSupportOverview({ status, source, priority, assignee, search, limit: PAGE_SIZE, offset: page * PAGE_SIZE }));
    } catch (e) {
      toast({ title: 'Failed to load support requests', description: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? ''), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [status, source, priority, assignee, search, page, toast]);

  useEffect(() => { load(); }, [load]);

  const mode = data?.mode ?? null;
  const tickets = mode === 'tickets';
  useEffect(() => {
    if (!tickets) return;
    loadStaff().then(setStaff).catch(() => setStaff([]));
  }, [tickets]);

  // Deep link: /admin/support/BN-000123 or ?ticket=BN-000123 opens that ticket (once per link).
  useEffect(() => {
    if (!linked || !mode || handledLink.current === linked) return;
    handledLink.current = linked;
    if (!isTicketNumber(linked)) { toast({ title: 'Not a ticket number', description: 'Platform ticket numbers look like BN-000123.', variant: 'destructive' }); return; }
    if (!tickets) { toast({ title: `Cannot open ${linked}`, description: NEEDS_TICKETS_SQL, variant: 'destructive' }); return; }
    findTicketByNumber(linked)
      .then((r) => (r ? setActive(r) : toast({ title: `${linked} not found`, description: 'No platform ticket has this number.', variant: 'destructive' })))
      .catch(() => toast({ title: `Could not open ${linked}`, variant: 'destructive' }));
  }, [linked, mode, tickets, toast]);

  const openTicket = (r: SupportRow) => {
    setActive(r);
    if (isTicketNumber(r.ticket_number)) { handledLink.current = r.ticket_number; navigate(ticketPath(r.ticket_number), { replace: true }); }
  };
  const closeTicket = () => {
    setActive(null);
    if (linked) { handledLink.current = null; navigate('/admin/support', { replace: true }); }
  };

  const total = data?.total ?? 0;
  const rows = data?.rows ?? [];
  const legacy = mode === 'legacy';
  const c = data?.counts;
  const columns = tickets ? 9 : 7;
  const staffName = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);

  return (
    <>
      <AdminPageHeader title="Support" description="Platform tickets for the B2BNEST team: contact form messages, feedback and suggestions sent by users." />

      <div className={`mb-6 grid grid-cols-2 gap-3 sm:gap-4 ${tickets ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
        <AdminStatCard label="Open" value={c?.open ?? 0} icon={<LifeBuoy className="h-4 w-4" />} />
        {tickets && <AdminStatCard label="Unassigned" value={c?.unassigned_open ?? 0} icon={<UserX className="h-4 w-4" />} />}
        <AdminStatCard label="In progress" value={c?.in_progress ?? 0} icon={<Clock className="h-4 w-4" />} />
        <AdminStatCard label="Completed" value={c?.completed ?? 0} icon={<CheckCircle2 className="h-4 w-4" />} />
        <AdminStatCard label="Closed" value={c?.closed ?? 0} icon={<Archive className="h-4 w-4" />} />
        <AdminStatCard label="High priority" value={c?.high ?? 0} icon={<AlertTriangle className="h-4 w-4" />} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" className="pl-8" value={searchText} onChange={(e) => setSearchText(e.target.value)} disabled={!!mode && !tickets}
            placeholder="Ticket number, words or email" aria-label="Search tickets" maxLength={200} />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <Select value={status} onValueChange={(v) => { setPage(0); setStatus(v); }}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {SUPPORT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={source} onValueChange={(v) => { setPage(0); setSource(v as SupportSource); }} disabled={legacy}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Source"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="contact">Contact form</SelectItem>
              <SelectItem value="feedback">In-app feedback</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priority} onValueChange={(v) => { setPage(0); setPriority(v as 'all' | SupportPriority); }} disabled={!!mode && !tickets}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Priority"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              {SUPPORT_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABEL[p]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={assignee} onValueChange={(v) => { setPage(0); setAssignee(v); }} disabled={!!mode && !tickets}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Owner"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All owners</SelectItem>
              <SelectItem value="me">Me</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {legacy && (
          <p className="text-sm text-muted-foreground" role="note">
            Filtering by source and showing the message need a database update (docs/support-loop) that has not been applied yet.
          </p>
        )}
        {mode && !tickets && <p className="text-sm text-muted-foreground" role="note">{NEEDS_TICKETS_SQL}</p>}
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {tickets && <TableHead>Ticket</TableHead>}
              <TableHead>Title</TableHead>
              <TableHead>Requester</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Status</TableHead>
              {tickets && <TableHead>Owner</TableHead>}
              <TableHead>Created</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data ? (
              <TableRow><TableCell colSpan={columns} className="py-10 text-center text-muted-foreground">Loading…</TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={columns} className="py-10 text-center text-muted-foreground">{search ? 'No tickets match this search' : 'No requests'}</TableCell></TableRow>
            ) : rows.map((r) => {
              const contact = isContactRow(r);
              const typed = contact ? typedEmail(r.description) : null;
              const number = isTicketNumber(r.ticket_number) ? r.ticket_number : null;
              return (
                <TableRow key={r.id} data-testid="support-row">
                  {tickets && <TableCell>{number ? <TicketNumber value={number} /> : null}</TableCell>}
                  <TableCell className="max-w-xs font-medium"><span className="block truncate">{r.title || 'Untitled'}</span></TableCell>
                  <TableCell>
                    <span className="block">{r.requester || 'Unknown'}</span>
                    {typed && <span className="block text-xs text-muted-foreground">Typed: {typed}</span>}
                  </TableCell>
                  <TableCell>{contact ? <ContactBadge /> : <span className="capitalize">{(r.type || 'feedback').replace('_', ' ')}{r.category ? ` · ${r.category}` : ''}</span>}</TableCell>
                  <TableCell><Badge variant={r.priority === 'high' ? 'destructive' : 'secondary'}>{priorityLabel(r.priority)}</Badge></TableCell>
                  <TableCell><Badge variant="outline">{statusLabel(r.status)}</Badge></TableCell>
                  {tickets && (
                    <TableCell className="text-sm">
                      {r.assignee_id ? (r.assignee_name || staffName.get(r.assignee_id) || 'A team member') : <span className="text-muted-foreground">Unassigned</span>}
                    </TableCell>
                  )}
                  <TableCell className="text-sm text-muted-foreground">{r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : 'Unknown'}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="outline" onClick={() => openTicket(r)} aria-label={`Open ${number ?? r.title ?? 'request'}`}>Open</Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{total.toLocaleString('en-GB')} {tickets ? 'tickets' : 'requests'}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      <TicketView row={active} mode={mode ?? 'legacy'} staff={staff} onClose={closeTicket} onChanged={load} />
    </>
  );
}
