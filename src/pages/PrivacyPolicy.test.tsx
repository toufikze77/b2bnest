// HMRC P7d: the live Privacy Policy renders the HMRC section, the download and delete section and the contact address,
// and none of the phrases that aren't backed by the code (docs/hmrc-p7d/README.md).
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/Footer', () => ({ default: () => <footer /> }));

import PrivacyPolicy, { GOOGLE_LIMITED_USE, PRIVACY_CONTACT, PRIVACY_LAST_UPDATED } from './PrivacyPolicy';

const page = () => render(<MemoryRouter><PrivacyPolicy /></MemoryRouter>);

describe('Privacy Policy (live page)', () => {
  it('last updated today, and the contact address is info@b2bnest.online', () => {
    page();
    expect(screen.getByTestId('privacy-updated')).toHaveTextContent('Last updated: 25 December 2026');
    expect(PRIVACY_LAST_UPDATED).toBe('25 December 2026');
    expect(PRIVACY_CONTACT).toBe('info@b2bnest.online');
    expect(within(screen.getByTestId('privacy-contact')).getByText('Email: info@b2bnest.online')).toBeInTheDocument();
  });

  it('names Resend as the email delivery provider and Supabase for sign-up and password emails (docs/cleanup-1)', () => {
    page();
    expect(document.body).toHaveTextContent('are delivered by Resend, our email delivery provider.');
    expect(document.body).toHaveTextContent('Emails to confirm your sign-up or reset your password are sent by our sign-in provider, Supabase.');
    expect(document.body).not.toHaveTextContent(/SMTP|Office 365|Gmail/i);
  });

  it('the HMRC section: test environment only, fraud prevention information, what we keep, records that cannot change, live readings not stored', () => {
    page();
    const h = screen.getByTestId('privacy-hmrc');
    expect(within(h).getByRole('heading', { name: 'Making Tax Digital and HMRC' })).toBeInTheDocument();
    expect(h).toHaveTextContent("currently use HMRC's test environment only: nothing is filed with HMRC for real");
    expect(h).toHaveTextContent('fraud prevention information');
    expect(h).toHaveTextContent('a random device identifier');
    expect(h).toHaveTextContent('never the code');
    expect(h).toHaveTextContent('When an owner or admin chooses Disconnect, the tokens are deleted at once.');
    expect(h).toHaveTextContent("Records of returns sent can't be changed or deleted");
    expect(h).toHaveTextContent('What HMRC shows you is not stored.');
  });

  it('retention as the owner decided, and the business keeps its own VAT records', () => {
    page();
    const r = screen.getByTestId('privacy-retention');
    expect(r).toHaveTextContent('6 years after the end of the VAT period');
    expect(r).toHaveTextContent('12 months');
    expect(r).toHaveTextContent('only while your company stays connected to HMRC');
    expect(r).toHaveTextContent("Keeping your own VAT records is your business's legal duty, not ours. Download your data before");
  });

  it('download and delete: Settings > Your data, a fresh sign-in, and info@b2bnest.online for anything else', () => {
    page();
    const d = screen.getByTestId('privacy-your-data');
    expect(within(d).getByRole('link', { name: 'Settings > Your data' })).toHaveAttribute('href', '/settings?tab=data');
    for (const t of ['Download my data:', 'Download company data:', 'Close this company:', 'Delete my account:']) expect(d).toHaveTextContent(t);
    expect(d).toHaveTextContent('asks you to sign in again');
    expect(d).toHaveTextContent('email info@b2bnest.online');
  });

  it('Google OAuth verification: the calendars section, with the scope, Disconnect and the exact Limited Use statement', () => {
    page();
    const c = screen.getByTestId('privacy-calendars');
    expect(c).toHaveAttribute('id', 'calendars');
    expect(within(c).getByRole('heading', { name: 'Google Calendar and other calendar connections' })).toBeInTheDocument();
    expect(c).toHaveTextContent('https://www.googleapis.com/auth/calendar.events.owned');
    expect(c).not.toHaveTextContent(/auth\/calendar\.events(?!\.owned)/);
    expect(GOOGLE_LIMITED_USE).toBe("B2BNEST's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.");
    expect(c).toHaveTextContent(GOOGLE_LIMITED_USE);
    expect(within(c).getByRole('link', { name: 'Google API Services User Data Policy' }))
      .toHaveAttribute('href', 'https://developers.google.com/terms/api-services-user-data-policy#additional_requirements_for_specific_api_scopes');
    expect(c).toHaveTextContent('Choose Disconnect on the Google Calendar card (Business tools > Integrations): we delete your stored tokens at once, and ask our server to delete the link records.');
    expect(within(c).getByRole('link', { name: 'myaccount.google.com/permissions' })).toHaveAttribute('href', 'https://myaccount.google.com/permissions');
    expect(c).toHaveTextContent('The events already in your Google Calendar stay there until you delete them.');
    expect(c).toHaveTextContent("We don't read, use or keep your other events.");
    expect(c).toHaveTextContent('Calendars.ReadWrite');
    expect(c).toHaveTextContent('B2BNEST sends nothing to Apple');
    expect(c).toHaveTextContent('email info@b2bnest.online');
  });

  it('the calendars section makes no unproven claim (tokens are only encoded, and the person can read their own)', () => {
    page();
    const text = screen.getByTestId('privacy-calendars').textContent ?? '';
    for (const re of [/encrypt/i, /never sent to (your )?browser/i, /we do not store/i, /we don't store/i, /secure(ly)? stor/i])
      expect(text).not.toMatch(re);
  });

  it('the sharing section links to the calendars section', () => {
    page();
    expect(within(screen.getByTestId('privacy-sharing')).getByRole('link', { name: 'Google Calendar and other calendar connections' }))
      .toHaveAttribute('href', '#calendars');
  });

  it('none of the banned phrases', () => {
    const { container } = page();
    const text = container.textContent ?? '';
    for (const re of [/\(adviser/i, /\bDPO\b/, /data protection officer/i, /\b(30|90) days\b/i, /Article \d/, /backup/i, /security audits/i, /admin@b2bnest/i,
      /HMRC (approved|accredited|recognised)/i, /penetration test/i, /WCAG/i, /lawyer/i])
      expect(text).not.toMatch(re);
  });
});
