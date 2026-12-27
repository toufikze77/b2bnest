// Demo read-only: the Settings "Change password" card stays hidden for the demo login (the only way to rotate the demo
// password is a reset link emailed to the demo mailbox, docs/demo-readonly/README.md). Everyone else still sees it.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ isDemo: false, updatePassword: vi.fn() }));
vi.mock('@/contexts/demoModeState', () => ({ useDemoMode: () => ({ isDemo: st.isDemo, loading: false }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-demo' }, updatePassword: st.updatePassword }) }));
vi.mock('@/hooks/useAssurance', () => ({ useAssurance: () => ({ loading: false, verified: false }) }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ updateSettings: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q.maybeSingle = async () => ({ data: null, error: null });
      return q;
    },
  },
}));
vi.mock('@/components/ImageUpload', () => ({ default: () => <div /> }));
vi.mock('@/components/FeedbackForm', () => ({ default: () => <div /> }));

import AccountSettings from './AccountSettings';

const openSecurity = () => {
  render(<MemoryRouter><AccountSettings /></MemoryRouter>);
  const tab = screen.getByRole('tab', { name: 'Security' });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
};

beforeEach(() => { st.isDemo = false; st.updatePassword.mockReset(); });

describe('Settings, Change password card', () => {
  it('demo login: the card is hidden and replaced by the view-only note', () => {
    st.isDemo = true;
    openSecurity();
    expect(screen.getByTestId('demo-readonly-note')).toHaveTextContent('Change password: This is a demo account. It is view only.');
    expect(screen.queryByText('Change Password')).toBeNull();
    expect(screen.queryByLabelText('Current Password')).toBeNull();
    expect(st.updatePassword).not.toHaveBeenCalled();
  });

  it('everyone else: the card shows as before', () => {
    openSecurity();
    expect(screen.getByText('Change Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Current Password')).toBeInTheDocument();
    expect(screen.queryByTestId('demo-readonly-note')).toBeNull();
  });
});
