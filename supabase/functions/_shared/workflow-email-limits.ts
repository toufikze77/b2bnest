// Limits for the workflow "Send an email" step (docs/security-2). One file, read by the server (workflow-send-email)
// and by the screens and guide, so the numbers customers see are the numbers the server enforces.

/** Recipients one "Send an email" step may have. */
export const MAX_RECIPIENTS = 5;

/**
 * Default emails (counted per recipient) in any 24 hours, per person and also per company. The owner can change them
 * with the secrets WORKFLOW_EMAIL_DAILY_LIMIT_TRIAL, _BUSINESS and _SCALE.
 */
export const DAILY_LIMITS = { trial: 20, business: 100, scale: 300 } as const;
