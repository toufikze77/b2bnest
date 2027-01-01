/**
 * Has this company already created something from a template? Used to ask before making another copy (it is never
 * blocked). Looks at every project made from the template, including archived and trashed ones, and returns the
 * earliest creation time.
 */
import { supabase } from '@/integrations/supabase/client';

export async function findExistingTemplateCopy(organizationId: string, slug: string): Promise<{ createdAt: string } | null> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, created_at')
    .eq('organization_id', organizationId)
    .eq('custom_fields->>source_template_slug', slug)
    .order('created_at', { ascending: true })
    .limit(1);
  // A failed check must not stop anyone using a template.
  if (error || !data || data.length === 0) return null;
  return { createdAt: (data[0] as { created_at: string }).created_at };
}

/** "1 January 2027" (UK style). */
export const formatCopyDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const duplicateQuestion = (iso: string) => `You already created this template on ${formatCopyDate(iso)}. Create another copy?`;
