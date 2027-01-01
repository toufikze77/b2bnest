/**
 * Template tasks carry "<group> · <template>" as their description (for example "Offer · Business Planning"). On a task
 * card that reads like a project name, so it is shown as the stage and the template instead. Any other description is
 * shown as written.
 */
export function taskSecondaryLine(description: string | null | undefined, templateName?: string | null): string {
  const text = (description ?? '').trim();
  if (!text) return '';
  const m = /^(.+?) · (.+)$/.exec(text);
  if (m && templateName && m[2].trim() === templateName.trim()) return `Stage: ${m[1].trim()} (from the ${templateName.trim()} template)`;
  return text;
}

/** The template a project was created from, if any. */
export function templateNameOf(customFields: unknown): string | null {
  if (!customFields || typeof customFields !== 'object') return null;
  const name = (customFields as { source_template_name?: unknown }).source_template_name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}
