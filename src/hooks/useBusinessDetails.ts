// docs/business-details: reads (and, for an owner or admin, saves) a company's business name and address through
// organization_business_details_get / _set. Never throws while reading: signed out, no company, any error, or the SQL
// not applied yet all mean "nothing saved", and screens behave exactly as they did before.
// Answers are shared per company within the tab, so a save in Settings reaches an open quote or invoice form.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  businessDetailsFromRpc, isMissingBusinessDetailsRpc, type BusinessDetails,
} from '@/lib/businessDetails';

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
const defaultRpc: Rpc = (fn, args) => {
  const call = (supabase as unknown as { rpc?: Rpc }).rpc;
  if (typeof call !== 'function') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: `${fn} not available` } });
  return call.call(supabase, fn, args);
};

export interface BusinessDetailsAnswer {
  details: BusinessDetails | null;
  /** false: the SQL is not applied yet (nothing can be saved). */
  available: boolean;
}

/** Reads one company's details. Never throws. */
export async function loadBusinessDetails(organizationId: string, call: Rpc = defaultRpc): Promise<BusinessDetailsAnswer> {
  try {
    const { data, error } = await call('organization_business_details_get', { p_organization_id: organizationId });
    if (error) return { details: null, available: !isMissingBusinessDetailsRpc(error) };
    return { details: businessDetailsFromRpc(data), available: true };
  } catch {
    return { details: null, available: true };
  }
}

/**
 * Saves them (owner or admin). Throws the database error, for businessDetailsErrorMessage. With a VAT number
 * (docs/vat-number applied) the 4-argument function saves it too; without one, the 3-argument function leaves any
 * saved number as it is.
 */
export async function saveBusinessDetails(organizationId: string, name: string, address: string, call: Rpc = defaultRpc, vatNumber?: string | null): Promise<BusinessDetails> {
  const { data, error } = await call('organization_business_details_set', {
    p_organization_id: organizationId,
    p_business_name: name,
    p_business_address: address,
    ...(vatNumber !== undefined ? { p_vat_number: vatNumber ?? '' } : {}),
  });
  if (error) throw error;
  const d = businessDetailsFromRpc(data);
  if (!d) throw new Error('unexpected answer');
  return d;
}

// One answer per company for this tab, and the hooks showing it.
const cache = new Map<string, BusinessDetailsAnswer>();
const inflight = new Map<string, Promise<BusinessDetailsAnswer>>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Tests only: forget every cached answer. */
export function resetBusinessDetailsCache() { cache.clear(); inflight.clear(); }

function fetchOnce(organizationId: string): Promise<BusinessDetailsAnswer> {
  const running = inflight.get(organizationId);
  if (running) return running;
  const p = loadBusinessDetails(organizationId).then((a) => { cache.set(organizationId, a); inflight.delete(organizationId); notify(); return a; });
  inflight.set(organizationId, p);
  return p;
}

export interface BusinessDetailsState extends BusinessDetailsAnswer {
  loading: boolean;
  save: (name: string, address: string, vatNumber?: string | null) => Promise<BusinessDetails>;
}

export function useBusinessDetails(organizationId: string | null | undefined): BusinessDetailsState {
  const id = organizationId || null;
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  useEffect(() => {
    if (id && !cache.has(id)) void fetchOnce(id);
  }, [id]);

  const save = useCallback(async (name: string, address: string, vatNumber?: string | null) => {
    if (!id) throw new Error('Choose a company first.');
    const next = await saveBusinessDetails(id, name, address, undefined, vatNumber);
    cache.set(id, { details: next, available: true });
    notify();
    return next;
  }, [id]);

  const answer = id ? cache.get(id) : undefined;
  return {
    details: answer?.details ?? null,
    available: answer?.available ?? true,
    loading: !!id && !answer,
    save,
  };
}
