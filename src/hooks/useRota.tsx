import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { useUserRole } from '@/hooks/useUserRole';
import { useActiveOrganization } from '@/contexts/OrganizationContext';

export interface RotaEmployee {
  id: string;
  organization_id: string;
  user_id: string | null;
  full_name: string;
  email: string | null;
  job_title: string | null;
  color: string | null;
  /** Only owners, admins and managers can read pay and hours (row security); 0 for a member's own row. */
  pay_rate_pence: number;
  contracted_hours: number;
  is_active: boolean;
  created_at: string;
}

/** The columns public.rota_my_employee returns: a member's own row, without pay or hours. */
type OwnEmployeeRow = Pick<RotaEmployee, 'id' | 'organization_id' | 'user_id' | 'full_name' | 'email' | 'job_title' | 'color' | 'is_active'>;

/** A member's own employee row through the server function (they cannot read the table). */
export async function fetchOwnEmployee(orgId: string): Promise<RotaEmployee | null> {
  const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: OwnEmployeeRow[] | null; error: unknown }>;
  const { data, error } = await rpc('rota_my_employee', { p_org: orgId });
  const row = !error && Array.isArray(data) ? data[0] : null;
  return row ? { ...row, pay_rate_pence: 0, contracted_hours: 0, created_at: '' } : null;
}

export interface RotaShift {
  id: string;
  organization_id: string;
  employee_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  role: string | null;
  location: string | null;
  notes: string | null;
  status: 'draft' | 'published';
}

export const PREVIEW_EMPLOYEE_LIMIT = 3;

export const useRota = () => {
  const { user } = useAuth();
  const { organizationId, organization, loading: orgLoading } = useActiveOrganization();
  const sub = useSubscription();
  const { role, isAdmin: isGlobalAdmin, loading: roleLoading } = useUserRole();
  const orgRole = (organization?.role || '').toLowerCase();
  // Any platform admin, or the owner/admin/manager of the active company, can manage the rota.
  const isAdmin = isGlobalAdmin || role === 'super_admin' || ['owner', 'admin', 'manager'].includes(orgRole);
  // Phase 32: holiday decisions are for the company's owner and admins (the database checks the same).
  const isLeaveManager = ['owner', 'admin'].includes(orgRole);
  // Security round 3: the server lets only the company's owner, admin or manager read the employee table.
  const canReadTeam = ['owner', 'admin', 'manager'].includes(orgRole);

  const [employees, setEmployees] = useState<RotaEmployee[]>([]);
  const [shifts, setShifts] = useState<RotaShift[]>([]);
  const [loading, setLoading] = useState(false);

  const tier = (sub.subscription_tier || 'free').toLowerCase();
  const isRotaPremium = sub.isPremium || tier.includes('premium') || tier === 'enterprise';

  const fetchEmployees = useCallback(async () => {
    if (!organizationId) return;
    if (!canReadTeam) {
      const mine = await fetchOwnEmployee(organizationId);
      setEmployees(mine ? [mine] : []);
      return;
    }
    const { data, error } = await supabase
      .from('rota_employees')
      .select('*')
      .eq('organization_id', organizationId)
      .order('full_name');
    if (!error && data) setEmployees(data as RotaEmployee[]);
  }, [organizationId, canReadTeam]);

  const fetchShifts = useCallback(async (weekStart: string, weekEnd: string) => {
    if (!organizationId) return;
    const { data, error } = await supabase
      .from('rota_shifts')
      .select('*')
      .eq('organization_id', organizationId)
      .gte('shift_date', weekStart)
      .lte('shift_date', weekEnd);
    if (!error && data) setShifts(data as RotaShift[]);
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) {
      setLoading(true);
      fetchEmployees().finally(() => setLoading(false));
    } else {
      setEmployees([]);
      setShifts([]);
      setLoading(false);
    }
  }, [organizationId, fetchEmployees]);

  return {
    user,
    organizationId,
    orgLoading: orgLoading || roleLoading,
    isAdmin,
    isLeaveManager,
    isRotaPremium,
    employees,
    shifts,
    loading,
    fetchEmployees,
    fetchShifts,
    setShifts,
  };
};
