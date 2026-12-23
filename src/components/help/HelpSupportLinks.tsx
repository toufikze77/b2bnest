// "Help and support", always visible on the Dashboard and in Settings (people look there, not in menus).
// "Contact us" uses the shared contactItem, so its label and icon match the top bar, account menu and left menu.
import { Link } from 'react-router-dom';
import { HelpCircle, LifeBuoy } from 'lucide-react';
import { contactItem } from '@/components/shell/navItems';
import { useOptionalActiveOrganization } from '@/contexts/OrganizationContext';
import { cn } from '@/lib/utils';

const linkCls = 'inline-flex min-h-touch items-center gap-1.5 rounded-control font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring sm:min-h-0';

export function HelpSupportLinks({ className }: { className?: string }) {
  // The Support desk is a company's own desk for its customers: only for people who belong to a company.
  const org = useOptionalActiveOrganization();
  const hasSupportDesk = !!org && !org.loading && (org.memberships?.length ?? 0) > 0;
  const links = [
    { label: 'Help Centre', to: '/help', icon: HelpCircle },
    contactItem,
    ...(hasSupportDesk ? [{ label: 'Support desk', to: '/support-desk', icon: LifeBuoy }] : []),
  ];
  return (
    <section aria-labelledby="help-and-support" data-testid="help-and-support"
      className={cn('flex flex-col gap-x-5 gap-y-1 rounded-card border border-border bg-card px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center', className)}>
      <h2 id="help-and-support" className="text-small font-bold text-foreground">Help and support</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-small">
        {links.map(({ label, to, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className={linkCls}><Icon className="h-4 w-4" aria-hidden="true" />{label}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
