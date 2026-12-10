import { useCallback, useEffect, useState } from 'react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { adminRpc } from '@/lib/adminApi';
import {
  consentLabel, csvFileName, LEAD_FILTERS, LEAD_RETENTION_MONTHS, LEAD_STATUSES, leadsCsv, type LeadFilter, type LeadRow, type LeadStatus,
} from '@/lib/leads';

const PAGE = 100;
const fmt = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

/**
 * Leads from the homepage Help assistant (docs/leads-ai-spend). Admin only: every read and change goes through the
 * admin_* database functions (super admin, two-step sign-in), never the table. A lead without marketing consent may
 * only be contacted about their own question: the list says so, and the marketing export leaves them out.
 */
export default function AdminLeads() {
  const { toast } = useToast();
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LeadFilter>('all');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<LeadRow | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    adminRpc<{ total: number; rows: LeadRow[] }>('admin_list_leads', { p_search: query || null, p_filter: filter, p_limit: PAGE, p_offset: page * PAGE })
      .then((d) => { setRows(d.rows ?? []); setTotal(Number(d.total ?? 0)); setError(null); })
      .catch(() => setError('Leads are not available yet: the database changes are not applied.'))
      .finally(() => setLoading(false));
  }, [query, filter, page]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (r: LeadRow, status: LeadStatus) => {
    try {
      await adminRpc('admin_set_lead_status', { p_id: r.id, p_status: status });
      toast({ title: 'Status updated' });
      load();
    } catch (e) {
      toast({ title: 'Not updated', description: (e as { message?: string })?.message, variant: 'destructive' });
    }
  };

  const exportCsv = async (kind: 'marketing' | 'all') => {
    try {
      const data = await adminRpc<LeadRow[]>('admin_export_leads', { p_kind: kind });
      download(csvFileName(kind), leadsCsv(data ?? []));
      toast({ title: `${(data ?? []).length} leads exported` });
    } catch (e) {
      toast({ title: 'Export failed', description: (e as { message?: string })?.message, variant: 'destructive' });
    }
  };

  const confirmDelete = async () => {
    const r = toDelete;
    setToDelete(null);
    if (!r) return;
    try {
      await adminRpc('admin_delete_lead', { p_id: r.id });
      toast({ title: 'Lead deleted' });
      load();
    } catch (e) {
      toast({ title: 'Not deleted', description: (e as { message?: string })?.message, variant: 'destructive' });
    }
  };

  return (
    <>
      <AdminPageHeader title="Leads" description="People who gave their name and email to the homepage Help assistant." />
      <p className="mb-4 text-sm text-muted-foreground">
        Without marketing consent, contact a lead only about their own question. The marketing export includes only people who ticked
        the box and are not marked "Do not contact". Leads are deleted {LEAD_RETENTION_MONTHS} months after the last contact.
      </p>

      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(0); setQuery(search.trim()); }} role="search">
        <div>
          <Label htmlFor="lead-search">Search name or email</Label>
          <Input id="lead-search" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        </div>
        <div>
          <Label htmlFor="lead-filter">Show</Label>
          <select id="lead-filter" value={filter} onChange={(e) => { setPage(0); setFilter(e.target.value as LeadFilter); }}
            className="block h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {LEAD_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <Button type="submit" variant="secondary">Search</Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void exportCsv('marketing')}>Export for marketing (consent only)</Button>
          <Button type="button" variant="outline" onClick={() => void exportCsv('all')}>Export all enquiries</Button>
        </div>
      </form>

      {error ? <p className="text-sm text-muted-foreground">{error}</p> : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Consent</TableHead><TableHead>Source</TableHead>
                  <TableHead>First seen</TableHead><TableHead>Last seen</TableHead><TableHead>First question</TableHead>
                  <TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!loading && rows.length === 0 && (
                  <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No leads</TableCell></TableRow>
                )}
                {rows.map((r) => {
                  const c = consentLabel(r);
                  return (
                    <TableRow key={r.id} data-testid="lead-row">
                      <TableCell className="font-medium">
                        {r.name}
                        {r.became_customer && <Badge variant="secondary" className="ml-2">Became a customer</Badge>}
                      </TableCell>
                      <TableCell>{r.email}</TableCell>
                      <TableCell><Badge variant={c.marketing ? 'default' : 'outline'}>{c.text}</Badge></TableCell>
                      <TableCell>{r.source}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmt(r.first_seen_at)}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmt(r.last_seen_at)}</TableCell>
                      <TableCell className="max-w-xs truncate" title={r.first_question ?? ''}>{r.first_question ?? ''}</TableCell>
                      <TableCell>
                        <select aria-label={`Status for ${r.name}`} value={r.status} onChange={(e) => void setStatus(r, e.target.value as LeadStatus)}
                          className="h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {LEAD_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setToDelete(r)} aria-label={`Delete ${r.name}`}>Delete</Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>{total.toLocaleString('en-GB')} leads</span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button type="button" variant="outline" size="sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => { if (!o) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this lead permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete ? `${toDelete.name} (${toDelete.email})` : ''} will be removed with their consent record and first question. This can't be undone.
              The audit log keeps only that a lead was deleted, not who.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDelete()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete permanently</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
