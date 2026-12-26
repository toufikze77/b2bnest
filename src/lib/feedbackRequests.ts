import type { TablesInsert } from '@/integrations/supabase/types';

/**
 * A new feedback request as the browser sends it. The database assigns ticket_number on every insert
 * (docs/admin-tickets), so the browser never sends one; the generated Insert type lists it as required only
 * because the column has no default.
 */
export type NewFeedbackRequest = Omit<TablesInsert<'feedback_requests'>, 'ticket_number'>;

export const newFeedbackRequest = (row: NewFeedbackRequest) => row as TablesInsert<'feedback_requests'>;
