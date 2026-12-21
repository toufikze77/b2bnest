// The real dependencies for share-project and share-task (docs/security-2). The rules are in share-email.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { memoryQuotaStore, supabaseQuotaStore } from "./email-quota.ts";
import { providerFromEnv } from "./mail-provider.ts";
import type { ShareDeps, ShareItem, ShareKind } from "./share-email.ts";
import { sendSmtp } from "../workflow-send-email/smtp.ts";

// One per instance: the stand-in limit while public.email_send_log does not exist yet.
const fallback = memoryQuotaStore();

export function shareDeps(kind: ShareKind): ShareDeps {
  const env = (n: string) => Deno.env.get(n);
  const url = env("SUPABASE_URL") ?? "";
  const anon = env("SUPABASE_ANON_KEY") ?? "";
  const admin = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

  return {
    env,
    getUser: async (token) => {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null, email_confirmed_at: data.user.email_confirmed_at ?? null };
    },
    // The caller's own token: row security decides what they can see.
    loadAsCaller: async (token, id) => {
      const asCaller = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
      if (kind === "project") {
        const { data } = await asCaller.from("projects").select("id, name, description, organization_id, user_id").eq("id", id).is("deleted_at", null).maybeSingle();
        return data ? { id: data.id, title: data.name ?? "", description: data.description ?? null, organization_id: data.organization_id ?? null, user_id: data.user_id ?? null, project_id: data.id } : null;
      }
      const { data } = await asCaller.from("todos").select("id, title, description, organization_id, user_id, project_id").eq("id", id).maybeSingle();
      return data ? { id: data.id, title: data.title ?? "", description: data.description ?? null, organization_id: data.organization_id ?? null, user_id: data.user_id ?? null, project_id: data.project_id ?? null } : null;
    },
    senderName: async (userId) => {
      const { data } = await admin.from("profiles").select("display_name, full_name").eq("id", userId).maybeSingle();
      return data?.display_name || data?.full_name || null;
    },
    recipientAllowed: (item, recipientUserId) => recipientAllowed(admin, item, recipientUserId),
    notify: async (row) => {
      const { error } = await admin.from("notifications").insert(row);
      if (error) throw new Error(`notifications: ${error.code ?? ""}`);
    },
    ...(kind === "project"
      ? { logShare: async (row: Record<string, unknown>) => {
          const { error } = await admin.from("project_share_logs").insert(row);
          if (error) throw new Error(`project_share_logs: ${error.code ?? ""}`);
        } }
      : {}),
    quota: supabaseQuotaStore(admin),
    quotaFallback: fallback,
    mail: () => providerFromEnv(env, { smtpSend: sendSmtp }),
  };
}

async function recipientAllowed(admin: ReturnType<typeof createClient>, item: ShareItem, recipientUserId: string): Promise<boolean> {
  if (item.user_id && item.user_id === recipientUserId) return true;
  if (item.organization_id) {
    const { data } = await admin.from("organization_members").select("user_id")
      .eq("organization_id", item.organization_id).eq("user_id", recipientUserId).eq("is_active", true).limit(1);
    if (data?.length) return true;
  }
  if (item.project_id) {
    const { data } = await admin.from("project_members").select("user_id")
      .eq("project_id", item.project_id).eq("user_id", recipientUserId).limit(1);
    if (data?.length) return true;
  }
  return false;
}
