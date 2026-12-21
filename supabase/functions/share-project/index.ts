import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import { makeShareHandler } from "../_shared/share-email.ts";
import { shareDeps } from "../_shared/share-email-deps.ts";

// docs/security-2: the project is loaded as the caller, every shown detail comes from the database, email shares are
// limited and sent through the shared mail provider (Resend by default). Rules: _shared/share-email.ts.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(makeShareHandler("project", shareDeps("project"), corsHeaders));
