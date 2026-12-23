import { useCallback, useEffect, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminStatCard from '@/components/admin/AdminStatCard';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { LifeBuoy, AlertTriangle, CheckCircle2, Clock, Archive, Mail } from 'lucide-react';
import {
  isContactRow, loadSupportOverview, respondToRequest, STATUS_LABEL, statusLabel, SUPPORT_STATUSES, type SupportOverview,
  type SupportRow, type SupportSource, type SupportStatus, typedEmail,
} from '@/lib/supportAdmin';

const PAGE_SIZE = 25;

function ContactBadge() {
  return <Badge variant="outline" className="gap-1 whitespace-nowrap border-primary/40 text-link"><Mail className="h-3 w-3" aria-hidden="true" />Contact form</Badge>;
}

export default function AdminSupport() {
  const { toast } = useToast();
  const [status, setStatus] = useState('all');
  const [source, setSource] = useState<SupportSource>('all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<SupportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<SupportRow | null>(null);
  const [response, setResponse] = useState('');
  const [nextStatus, setNextStatus] = useState<SupportStatus>('completed');
  const [sendEmail, setSendEmail] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadSupportOverview({ status, source, limit: PAGE_SIZE, offset: page * PAGE_SIZE }));
    } catch (e) {
      toast({ title: 'Failed to load support requests', description: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? ''), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [status, source, page, toast]);

  useEffect(() => { load(); }, [load]);

  const open = (r: SupportRow) => {
    setActive(r);
    setResponse(r.admin_response || '');
    setNextStatus(r.status === 'open' || !r.status ? 'completed' : (r.status as SupportStatus));
    setSendEmail(true);
  };

  const save = async () => {
    if (!active) return;
    setSaving(true);
    const out = await respondToRequest({ id: active.id, response, status: nextStatus, email: sendEmail });
    setSaving(false);
    toast({ title: out.title, description: out.description, ...(out.ok ? {} : { variant: 'destructive' as const }) });
    if (!out.ok) return;
    setActive(null);
    setResponse('');
    load();
  };

  const total = data?.total ?? 0;
  const rows = data?.rows ?? [];
  const legacy = !!data?.legacy;
  const c = data?.counts;
  const activeEmail = active ? typedEmail(active.description) : null;

  return (
    <>
      <AdminPageHeader title="Support" description="Contact form messages, feedback and suggestions sent by users." />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <AdminStatCard label="Open" value={c?.open ?? 0} icon={<LifeBuoy className="h-4 w-4" />} />
        <AdminStatCard label="In progress" value={c?.in_progress ?? 0} icon={<Clock className="h-4 w-4" />} />
        <AdminStatCard label="Completed" value={c?.completed ?? 0} icon={<CheckCircle2 className="h-4 w-4" />} />
        <AdminStatCard label="Closed" value={c?.closed ?? 0} icon={<Archive className="h-4 w-4" />} />
        <AdminStatCard label="High priority" value={c?.high ?? 0} icon={<AlertTriangle className="h-4 w-4" />} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select value={status} onValueChange={(v) => { setPage(0); setStatus(v); }}>
          <SelectTrigger className="w-48" aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {SUPPORT_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={source} onValueChange={(v) => { setPage(0); setSource(v as SupportSource); }} disabled={legacy}>
          <SelectTrigger className="w-48" aria-label="Source"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sources</SelectItem>
            <SelectItem value="contact">Contact form</SelectItem>
            <SelectItem value="feedback">In-app feedback</SelectItem>
          </SelectContent>
        </Select>
        {legacy && (
          <p className="text-sm text-muted-foreground" role="note">
            Filtering by source and showing the message need a database update (docs/support-loop) that has not been applied yet.
          </p>
        )}
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Requester</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">Loading…</TableCell></TableRow>
            ) : rows.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No requests</TableCell></TableRow>
            ) : rows.map((r) => {
              const contact = isContactRow(r);
              const typed = contact ? typedEmail(r.description) : null;
              return (
                <TableRow key={r.id} data-testid="support-row">
                  <TableCell className="max-w-xs font-medium"><span className="block truncate">{r.title || 'Untitled'}</span></TableCell>
                  <TableCell>
                    <span className="block">{r.requester || 'Unknown'}</span>
                    {typed && <span className="block text-xs text-muted-foreground">Typed: {typed}</span>}
                  </TableCell>
                  <TableCell>{contact ? <ContactBadge /> : <span className="capitalize">{(r.type || 'feedback').replace('_', ' ')}{r.category ? ` · ${r.category}` : ''}</span>}</TableCell>
                  <TableCell>
                    <Badge variant={r.priority === 'high' ? 'destructive' : 'secondary'} className="capitalize">{r.priority || 'medium'}</Badge>
                  </TableCell>
                  <TableCell><Badge variant="outline">{statusLabel(r.status)}</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : 'Unknown'}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="outline" onClick={() => open(r)}>Respond</Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{total.toLocaleString('en-GB')} requests</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{active?.title || 'Support request'}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2">
              <span>From {active?.requester || 'Unknown'}</span>
              {active && isContactRow(active) && <ContactBadge />}
              {activeEmail && <span>Typed: {activeEmail}</span>}
            </DialogDescription>
          </DialogHeader>
          {active?.description && (
            <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm" data-testid="support-message">
              {active.description}
            </div>
          )}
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
              <p className="text-xs text-muted-foreground">Sent to their verified account email. Their reply goes to support@b2bnest.online, not to this page.</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={saving} onClick={() => setActive(null)}>Cancel</Button>
            <Button disabled={saving} onClick={save}>{saving ? 'Saving…' : sendEmail && response.trim() ? 'Save and email' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
