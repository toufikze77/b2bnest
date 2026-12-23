import { Building2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useActiveOrganization } from '@/contexts/OrganizationContext';

const OrganizationSwitcher = () => {
  const { memberships, organizationId, organization, setActiveOrganization, loading } = useActiveOrganization();

  if (loading) {
    return <div className="h-10 w-44 animate-pulse rounded-md bg-muted" aria-label="Loading active company" />;
  }

  if (memberships.length === 0) {
    return (
      <div className="flex h-10 min-w-0 max-w-52 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm text-muted-foreground">
        <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">No company yet</span>
      </div>
    );
  }

  if (memberships.length === 1 && organization) {
    return (
      <div className="flex h-11 min-w-0 max-w-56 sm:h-10 items-center gap-2 rounded-md border border-border bg-surface px-3 text-sm font-medium text-foreground shadow-xs">
        <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{organization.name}</span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center">
      <Select value={organizationId ?? undefined} onValueChange={setActiveOrganization}>
        {/* The building icon sits inside the trigger, so clicking it opens the same company list. */}
        <SelectTrigger className="h-11 w-[190px] max-w-[42vw] gap-2 bg-surface shadow-xs sm:h-10 sm:w-[214px]" aria-label="Active company">
          <Building2 className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left"><SelectValue placeholder="Choose a company" /></span>
        </SelectTrigger>
        <SelectContent>
          {memberships.map((m) => (
            <SelectItem key={m.organizationId} value={m.organizationId}>
              {m.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

export default OrganizationSwitcher;
