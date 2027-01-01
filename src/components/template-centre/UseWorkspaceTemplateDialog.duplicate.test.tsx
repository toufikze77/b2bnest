import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apply = vi.hoisted(() => vi.fn());
const existing = vi.hoisted(() => vi.fn());
const stable = vi.hoisted(() => ({
  auth: { user: { id: 'u1' } },
  org: { organizationId: 'org-1', organization: { name: 'Acme' } },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => stable.auth }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => stable.org }));
vi.mock('@/components/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/services/workspaceTemplateApply', async (orig) => ({
  ...(await orig<typeof import('@/services/workspaceTemplateApply')>()),
  applyWorkspaceTemplate: (...a: unknown[]) => apply(...a),
}));
vi.mock('@/lib/templateCopies', async (orig) => ({
  ...(await orig<typeof import('@/lib/templateCopies')>()),
  findExistingTemplateCopy: (...a: unknown[]) => existing(...a),
}));

import UseWorkspaceTemplateDialog from './UseWorkspaceTemplateDialog';
import { BUILT_IN_TEMPLATES } from '@/data/workspaceTemplates';

const template = BUILT_IN_TEMPLATES.find((t) => t.slug === 'simple-project')!;
const show = () => render(<MemoryRouter><UseWorkspaceTemplateDialog template={template} isOpen onClose={() => {}} /></MemoryRouter>);
const create = () => fireEvent.click(screen.getByRole('button', { name: 'Create in Acme' }));

beforeEach(() => {
  apply.mockReset().mockResolvedValue({ kind: 'project', workspaceId: null, primaryProjectId: 'p-new', projects: [{ id: 'p-new' }], totalTasks: 5 });
  existing.mockReset();
  localStorage.clear();
});

describe('Using a template this company already created', () => {
  it('asks first, with the date, and creates another copy only on "Create another"', async () => {
    existing.mockResolvedValue({ createdAt: '2027-01-01T09:00:00Z' });
    show();
    create();
    expect(await screen.findByText('You already created this template on 1 January 2027. Create another copy?')).toBeInTheDocument();
    expect(existing).toHaveBeenCalledWith('org-1', 'simple-project');
    expect(apply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Create another' }));
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(existing).toHaveBeenCalledTimes(1);
  });

  it('Cancel creates nothing', async () => {
    existing.mockResolvedValue({ createdAt: '2027-01-01T09:00:00Z' });
    show();
    create();
    await screen.findByText(/Create another copy\?/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/Create another copy\?/)).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it('a first use is created straight away, without a question', async () => {
    existing.mockResolvedValue(null);
    show();
    create();
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Create another copy\?/)).toBeNull();
  });
});
