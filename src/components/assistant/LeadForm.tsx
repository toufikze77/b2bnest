import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LEAD_EMAIL_MAX, LEAD_FORM_INTRO, LEAD_FORM_TITLE, LEAD_NAME_MAX, LEAD_PRIVACY_HREF, MARKETING_CONSENT_TEXT,
  validateLead, type LeadErrors, type LeadInput,
} from '@/lib/leads';

interface LeadFormProps {
  onSubmit: (v: LeadInput) => void;
  onCancel: () => void;
  busy?: boolean;
  /** A message from the server (e.g. limited, or failed), shown above the buttons. */
  message?: string | null;
  /** A field the server refused. */
  serverError?: LeadErrors;
}

/**
 * Name + email before the homepage AI help answers (docs/leads-ai-spend). Name and email are required to use the AI;
 * the marketing checkbox is separate, optional and unticked, and never a condition of getting an answer.
 */
export default function LeadForm({ onSubmit, onCancel, busy = false, message = null, serverError }: LeadFormProps) {
  const id = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [marketing, setMarketing] = useState(false);
  const [errors, setErrors] = useState<LeadErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);
  useEffect(() => { if (serverError && Object.keys(serverError).length) setErrors(serverError); }, [serverError]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = { name, email, marketing };
    const found = validateLead(v);
    setErrors(found);
    if (found.name) { nameRef.current?.focus(); return; }
    if (found.email) { emailRef.current?.focus(); return; }
    onSubmit(v);
  };

  const field = 'mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="rounded-lg border border-border bg-muted/40 p-3 text-sm" data-testid="lead-form">
      <h3 id={`${id}-title`} className="font-semibold text-foreground">{LEAD_FORM_TITLE}</h3>
      <p className="mt-1 text-muted-foreground">{LEAD_FORM_INTRO}</p>

      <label htmlFor={`${id}-name`} className="mt-3 block font-medium">Name</label>
      <input
        ref={nameRef} id={`${id}-name`} name="name" autoComplete="name" maxLength={LEAD_NAME_MAX} value={name}
        onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? `${id}-name-error` : undefined} className={field}
      />
      {errors.name && <p id={`${id}-name-error`} className="mt-1 text-destructive">{errors.name}</p>}

      <label htmlFor={`${id}-email`} className="mt-3 block font-medium">Email</label>
      <input
        ref={emailRef} id={`${id}-email`} name="email" type="email" autoComplete="email" inputMode="email" maxLength={LEAD_EMAIL_MAX} value={email}
        onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? `${id}-email-error` : undefined} className={field}
      />
      {errors.email && <p id={`${id}-email-error`} className="mt-1 text-destructive">{errors.email}</p>}

      <div className="mt-3 flex items-start gap-2">
        <input
          id={`${id}-marketing`} type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <label htmlFor={`${id}-marketing`} className="text-foreground">{MARKETING_CONSENT_TEXT} (Optional.)</label>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        How we use your details:{' '}
        <Link to={LEAD_PRIVACY_HREF} className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Privacy policy</Link>
      </p>

      {message && <p role="alert" className="mt-2 text-foreground">{message}</p>}

      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy}
          className="inline-flex min-h-[44px] items-center rounded-md bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
          {busy ? 'Saving…' : 'Continue'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}
          className="inline-flex min-h-[44px] items-center rounded-md border border-input px-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Not now
        </button>
      </div>
    </form>
  );
}
