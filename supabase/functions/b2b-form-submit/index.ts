import { serve as stdServe } from "https://deno.land/std@0.168.0/http/server.ts";
import { narrowServe } from '../_shared/cors.ts';
// Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
const serve = narrowServe(stdServe);
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ColumnMissing, makeFormHandler, type Lead } from "./handler.ts";

// docs/security-2: honeypot + minimum time, 10 per IP per day (hashed IP), and a daily cap on the paid AI score.
// The rules are in handler.ts.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const env = (n: string) => Deno.env.get(n);
const supabase = createClient(env('SUPABASE_URL') ?? '', env('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
// The IP is never stored in clear: a keyed hash, with its own secret if set, else the service-role key.
const hashKey = env('B2B_FORM_IP_HASH_SECRET') || env('SUPABASE_SERVICE_ROLE_KEY') || '';

// PostgREST answers 42703 / PGRST204 when a column does not exist yet.
const missingColumn = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /ip_hash/.test(e.message ?? ''));

serve(makeFormHandler({
  env,
  hashIp: async (ip) => {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(hashKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`b2b-form-ip:${ip}`)));
    return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
  },
  countForIp: async (ipHash, since) => {
    const { count, error } = await supabase.from('b2b_form_submissions').select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash).gte('created_at', since.toISOString());
    if (error) throw missingColumn(error) ? new ColumnMissing() : new Error(`count: ${error.code ?? ''}`);
    return count ?? 0;
  },
  countAiScored: async (since) => {
    const { count, error } = await supabase.from('b2b_form_submissions').select('id', { count: 'exact', head: true })
      .not('ai_analysis', 'is', null).gte('created_at', since.toISOString());
    if (error) throw new Error(`count: ${error.code ?? ''}`);
    return count ?? 0;
  },
  insert: async (row) => {
    const { data, error } = await supabase.from('b2b_form_submissions').insert(row).select('id').single();
    if (error) { console.error('b2b-form-submit: insert failed', { code: error.code ?? '' }); throw new Error('insert'); }
    return data.id as string;
  },
  scoreLead: (lead) => scoreLead(lead),
}, corsHeaders));

async function scoreLead(lead: Lead): Promise<{ analysis: unknown; score: number | null } | null> {
  const apiKey = env('LOVABLE_API_KEY');
  if (!apiKey) return null;
  try {
    const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'system',
            content: 'You are a B2B lead qualification assistant. Analyze the following B2B form submission and provide: 1) lead quality score (0-100), 2) key insights, 3) recommended next actions. Return JSON format with keys: score, insights (array), recommendations (array).',
          },
          {
            role: 'user',
            content: `Company: ${lead.company_name}\nContact: ${lead.contact_name}\nEmail: ${lead.email}\nPhone: ${lead.phone || 'N/A'}\nIndustry: ${lead.industry || 'N/A'}\nCompany Size: ${lead.company_size || 'N/A'}\nMessage: ${lead.message}\nPriority: ${lead.priority}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const content = (await res.json()).choices?.[0]?.message?.content;
    if (!content) return null;
    try {
      const parsed = JSON.parse(content);
      return { analysis: parsed, score: typeof parsed.score === 'number' ? parsed.score : null };
    } catch {
      return { analysis: { raw_response: content }, score: null };
    }
  } catch {
    console.error('b2b-form-submit: AI analysis failed');
    return null;
  }
}
