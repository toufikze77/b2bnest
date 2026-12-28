import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminStatCard from '@/components/admin/AdminStatCard';
import { useUnassignedTickets } from '@/hooks/useUnassignedTickets';
import { adminRpc, formatBytes, percentChange } from '@/lib/adminApi';
import { ledgerIsEmpty, metricForCard, metricPath, type AiSummary } from '@/lib/adminMetrics';
import { fmtMoneyByCurrency, fmtUsd, statByCurrency } from '@/lib/adminMetricsCore';
import { Skeleton } from '@/components/ui/skeleton';
import AiSpendCard, { AiSpendBanner } from '@/components/admin/AiSpendCard';
import LeadsSummaryCard from '@/components/admin/LeadsSummaryCard';
import { isLeadsSummary, type LeadsSummary } from '@/lib/leads';
import { isAiSpendMonth, type AiSpendMonth } from '@/lib/aiSpend';
import {
  Users, UserCheck, UserPlus, Building2, CreditCard, Gift, BadgePoundSterling, Wallet,
  Brain, FolderKanban, FileText, HardDrive, LifeBuoy, MessagesSquare, TrendingUp,
} from 'lucide-react';

export const NOT_READY = 'Not available yet: the database changes for this card are not applied.';

export default function AdminDashboard() {
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const unassigned = useUnassignedTickets();
  const [error, setError] = useState<string | null>(null);
  // Phase 36: the AI card reads the AI credit ledger (Phase 35). Missing or failing: the card falls back to conversations.
  const [ledger, setLedger] = useState<AiSummary | null>(null);
  // docs/leads-ai-spend: AI spend this month (banner + card) and the Leads card. Until the SQL is applied they say so.
  const [spend, setSpend] = useState<AiSpendMonth | null>(null);
  const [spendError, setSpendError] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadsSummary | null>(null);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  useEffect(() => {
    adminRpc<unknown>('admin_ai_spend_month').then((v) => (isAiSpendMonth(v) ? setSpend(v) : setSpendError(NOT_READY))).catch(() => setSpendError(NOT_READY));
    adminRpc<unknown>('admin_leads_summary').then((v) => (isLeadsSummary(v) ? setLeads(v) : setLeadsError(NOT_READY))).catch(() => setLeadsError(NOT_READY));
  }, []);

  useEffect(() => {
    adminRpc<Record<string, unknown>>('admin_overview_stats').then(setStats).catch((e) => setError(e.message));
    adminRpc<AiSummary>('admin_ai_ledger_summary', { _days: 30 }).then(setLedger).catch(() => setLedger(null));
  }, []);

  if (error) return <p className="text-sm text-destructive">{error}</p>;

  if (!stats) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    );
  }

  const n = (k: string) => Number(stats[k] ?? 0);

  const cards = [
    { label: 'Total Users', value: n('total_users').toLocaleString(), icon: <Users className="h-4 w-4" />, change: percentChange(n('new_users_30d'), n('new_users_prev_30d')) },
    { label: 'Active Users', value: n('active_users').toLocaleString(), icon: <UserCheck className="h-4 w-4" /> },
    { label: 'New Users (30d)', value: n('new_users_30d').toLocaleString(), icon: <UserPlus className="h-4 w-4" />, change: percentChange(n('new_users_30d'), n('new_users_prev_30d')) },
    { label: 'Total Companies', value: n('total_companies').toLocaleString(), icon: <Building2 className="h-4 w-4" /> },
    { label: 'Active Companies', value: n('active_companies').toLocaleString(), icon: <Building2 className="h-4 w-4" /> },
    { label: 'Trial Companies', value: n('trial_companies').toLocaleString(), icon: <Gift className="h-4 w-4" /> },
    { label: 'Suspended Companies', value: n('suspended_companies').toLocaleString(), icon: <Building2 className="h-4 w-4" /> },
    { label: 'Cancelled Companies', value: n('cancelled_companies').toLocaleString(), icon: <Building2 className="h-4 w-4" /> },
    { label: 'New Companies (30d)', value: n('new_companies_30d').toLocaleString(), icon: <Building2 className="h-4 w-4" /> },
    { label: 'Active Subscriptions', value: n('active_subscriptions').toLocaleString(), icon: <CreditCard className="h-4 w-4" /> },
    { label: 'No plan', value: n(stats?.no_plan_users !== undefined ? 'no_plan_users' : 'free_users').toLocaleString(), icon: <Gift className="h-4 w-4" />, hint: 'Accounts without an active subscription (on their trial, or trial ended)' },
    { label: 'Paid Subscribers', value: n('active_subscriptions').toLocaleString(), icon: <BadgePoundSterling className="h-4 w-4" /> },
    { label: 'Monthly Recurring Revenue', value: fmtMoneyByCurrency(statByCurrency(stats, 'mrr')), icon: <TrendingUp className="h-4 w-4" />, hint: n('mrr_estimated') > 0 ? `What active subscribers pay a month; ${n('mrr_estimated')} at today's price (Stripe price not mapped yet)` : 'What active subscribers pay a month (annual ÷ 12)' },
    { label: 'Annual Recurring Revenue', value: fmtMoneyByCurrency(statByCurrency(stats, 'arr')), icon: <TrendingUp className="h-4 w-4" />, hint: 'MRR × 12' },
    { label: 'Total Revenue', value: fmtMoneyByCurrency(statByCurrency(stats, 'total_revenue')), icon: <Wallet className="h-4 w-4" />, change: percentChange(n('revenue_30d'), n('revenue_prev_30d')) },
    ledgerIsEmpty(ledger)
      ? { label: 'AI Usage', value: n('ai_requests').toLocaleString(), icon: <Brain className="h-4 w-4" />,
          hint: `From conversations (no AI credits used yet) · ${n('ai_requests_30d').toLocaleString()} in last 30 days` }
      : { label: 'AI Usage', value: `${Number(ledger?.net_credits ?? 0).toLocaleString('en-GB')} credits`, icon: <Brain className="h-4 w-4" />,
          hint: `Last 30 days · ${fmtUsd(ledger?.cost_usd)} OpenAI cost · ${n('ai_requests').toLocaleString()} conversations in total` },
    { label: 'Active Projects', value: n('active_projects').toLocaleString(), icon: <FolderKanban className="h-4 w-4" />, hint: `${n('total_projects').toLocaleString()} total` },
    { label: 'Documents Created', value: n('documents').toLocaleString(), icon: <FileText className="h-4 w-4" />, hint: `${n('documents_30d').toLocaleString()} in last 30 days` },
    { label: 'Storage Used', value: formatBytes(n('storage_bytes')), icon: <HardDrive className="h-4 w-4" /> },
    { label: 'Support Tickets', value: n('support_open').toLocaleString(), icon: <LifeBuoy className="h-4 w-4" />, hint: unassigned !== null ? `${unassigned.toLocaleString('en-GB')} unassigned · ${n('support_total').toLocaleString()} total` : `${n('support_total').toLocaleString()} total` },
    { label: 'Social Activity', value: n('social_posts').toLocaleString(), icon: <MessagesSquare className="h-4 w-4" />, hint: `${n('social_posts_7d').toLocaleString()} posts in 7 days` },
  ];

  return (
    <>
      <AdminPageHeader title="Platform Overview" description="Live snapshot of B2BNest usage, revenue and activity." />
      <AiSpendBanner spend={spend} />
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <AiSpendCard spend={spend} error={spendError} />
        <LeadsSummaryCard summary={leads} error={leadsError} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {cards.map((c) => {
          const metric = metricForCard(c.label);
          if (!metric) return <AdminStatCard key={c.label} {...c} />;
          return (
            <Link key={c.label} to={metricPath(metric.id)} aria-label={`${c.label}: open details`}
              className="block rounded-lg transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
              <AdminStatCard {...c} />
            </Link>
          );
        })}
      </div>
    </>
  );
}
