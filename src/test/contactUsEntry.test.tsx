import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: { id: 'u1', email: 'sam@example.com' } as { id: string; email: string } | null }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn() } }));
vi.mock('@/components/Footer', () => ({ default: () => null }));
const org = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
const setActive = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/OrganizationContext', () => ({
  useActiveOrganization: () => org.value,
  useOptionalActiveOrganization: () => org.value,
}));

import SupportFeedbackDialog from '@/components/SupportFeedbackDialog';
import OrganizationSwitcher from '@/components/OrganizationSwitcher';
import Contact from '@/pages/Contact';

const twoCompanies = {
  loading: false,
  organizationId: 'o1',
  organization: { organizationId: 'o1', name: 'Dev Team', role: 'owner' },
  memberships: [{ organizationId: 'o1', name: 'Dev Team' }, { organizationId: 'o2', name: 'Shop' }],
  setActiveOrganization: setActive,
};

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => {
  auth.user = { id: 'u1', email: 'sam@example.com' };
  org.value = twoCompanies;
  setActive.mockReset();
});

describe('Help and feedback panel', () => {
  it('has a "Contact us" link that goes to /contact and closes the panel', async () => {
    const onOpenChange = vi.fn();
    const Where = () => <output data-testid="where">{useLocation().pathname}</output>;
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <SupportFeedbackDialog open onOpenChange={onOpenChange} />
        <Routes><Route path="*" element={<Where />} /></Routes>
      </MemoryRouter>,
    );
    const link = within(screen.getByRole('dialog')).getByRole('link', { name: 'Contact us' });
    expect(link).toHaveAttribute('href', '/contact');
    fireEvent.click(link);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/contact'));
  });
});

describe('company switcher', () => {
  it('the building icon is inside the "Active company" control, so it opens the same list', async () => {
    render(<OrganizationSwitcher />);
    const trigger = screen.getByRole('combobox', { name: 'Active company' });
    expect(trigger.querySelector('svg.lucide-building2, svg.lucide-building-2')).not.toBeNull();
    expect(trigger).toHaveTextContent('Dev Team');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.keyDown(await screen.findByRole('option', { name: 'Shop' }), { key: 'Enter' });
    expect(setActive).toHaveBeenCalledWith('o2');
  });
});

describe('Contact page note', () => {
  const NOTE = /Messages go to the B2BNEST team\. For tickets about your own company's customers, use the Support desk/;
  const renderContact = () => render(<MemoryRouter><Contact /></MemoryRouter>);

  it('signed in with a company: points to the Support desk', () => {
    renderContact();
    const note = screen.getByRole('note');
    expect(note.textContent).toMatch(NOTE);
    expect(within(note).getByRole('link', { name: 'Support desk' })).toHaveAttribute('href', '/support-desk');
  });
  it('signed in without a company: no note', () => {
    org.value = { ...twoCompanies, memberships: [], organizationId: null, organization: null };
    renderContact();
    expect(document.body.textContent).not.toMatch(NOTE);
  });
  it('signed out: no note', () => {
    auth.user = null;
    renderContact();
    expect(document.body.textContent).not.toMatch(NOTE);
  });
});
