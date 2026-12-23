// "Help and support" at the top level of Settings (above the tabs, so it shows on every tab).
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const org = vi.hoisted(() => ({ value: { loading: false, organizationId: 'org-1', memberships: [{ organizationId: 'org-1', name: 'Acme' }] } as Record<string, unknown> }));
vi.mock('@/contexts/OrganizationContext', () => ({ useOptionalActiveOrganization: () => org.value, useActiveOrganization: () => org.value }));
vi.mock('@/contexts/demoModeState', () => ({ useDemoMode: () => ({ isDemo: false }) }));
vi.mock('@/lib/hmrcAccess', () => ({ useHmrcCustomerAccess: () => ({ canUse: false }) }));
vi.mock('@/hooks/useRegion', () => ({ useRegion: () => ({ isUK: true, organizationId: 'org-1' }) }));
for (const m of ['@/components/AccountSettings', '@/components/NotificationPreferences', '@/components/InAppNotificationPreferences',
  '@/components/hmrc/HMRCSettings', '@/components/settings/AccountSecurity', '@/components/settings/CompanyMembers',
  '@/components/settings/InviteMembers', '@/components/settings/CompanySecurity', '@/components/billing/BillingSettings',
  '@/components/settings/YourData', '@/components/settings/RegionSettings', '@/components/settings/BusinessDetailsSettings']) {
  vi.doMock(m, () => ({ default: () => null }));
}
vi.mock('@/components/MarketingConsent', () => ({ MarketingConsentSwitch: () => null }));
vi.mock('@/components/demo/DemoBanner', () => ({ DemoReadonlyNote: () => null }));

describe('Settings: Help and support', () => {
  it.each(['', '?tab=billing', '?tab=region'])('is shown above the tabs (%s) with the three links', async (search) => {
    const { default: Settings } = await import('./Settings');
    render(<MemoryRouter initialEntries={[`/settings${search}`]}><Settings /></MemoryRouter>);
    const box = screen.getByRole('region', { name: 'Help and support' });
    expect(within(box).getByRole('link', { name: 'Help Centre' })).toHaveAttribute('href', '/help');
    expect(within(box).getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
    expect(within(box).getByRole('link', { name: 'Support desk' })).toHaveAttribute('href', '/support-desk');
    // Above the tab list, not inside a tab.
    expect(box.compareDocumentPosition(screen.getByTestId('settings-tabs')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('settings-tabs').contains(box)).toBe(false);
  });
});
