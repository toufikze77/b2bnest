import { describe, expect, it } from 'vitest';
import { createdText, duplicateNames, entryMatches, groupEntries, type EntryRow } from '@/lib/workspaceEntries';

const row = (id: string, name: string, extra: Partial<EntryRow> = {}): EntryRow => ({
  id, name, created_at: '2027-01-01T00:00:00Z', archived_at: null, deleted_at: null, workspace: null, template: null, ...extra,
});

describe('groupEntries', () => {
  it('groups boards by workspace id and keeps every other project as a one-board entry', () => {
    const ws = { id: 'w1', name: 'Ops' };
    const out = groupEntries([
      row('b1', 'KPIs', { workspace: ws, template: 'Ops template', created_at: '2027-01-02T00:00:00Z' }),
      row('b2', 'Rhythm', { workspace: ws, template: 'Ops template', created_at: '2027-01-01T00:00:00Z' }),
      row('p1', 'Tagged', { template: 'Simple Project' }),
      row('p2', 'Untagged'),
    ]);
    expect(out).toHaveLength(3);
    const w = out.find((e) => e.id === 'w1')!;
    expect(w.boards.map((b) => b.name)).toEqual(['Rhythm', 'KPIs']);
    expect(w.createdAt).toBe('2027-01-01T00:00:00Z');
    expect(out.find((e) => e.id === 'p2')).toMatchObject({ single: true, template: '', name: 'Untagged' });
  });

  it('puts each board in the entry for its own tab, so no project is listed twice', () => {
    const ws = { id: 'w1', name: 'Ops' };
    const out = groupEntries([
      row('b1', 'A', { workspace: ws }),
      row('b2', 'B', { workspace: ws, deleted_at: '2027-01-03T00:00:00Z' }),
      row('b3', 'C', { workspace: ws, archived_at: '2027-01-03T00:00:00Z', deleted_at: '2027-01-04T00:00:00Z' }),
    ]);
    expect(out.map((e) => [e.state, e.boards.map((b) => b.id), e.totalBoards])).toEqual(
      expect.arrayContaining([['active', ['b1'], 3], ['trash', ['b2', 'b3'], 3]]),
    );
    expect(out.flatMap((e) => e.boards.map((b) => b.id)).sort()).toEqual(['b1', 'b2', 'b3']);
  });
});

describe('search, duplicates and dates', () => {
  const e = { name: 'Business Operations Dashboard', template: 'Ops template', boards: [{ name: 'Operating Rhythm' }] } as never;
  it('matches name, template and board names, ignoring case', () => {
    expect(entryMatches(e, 'dashboard')).toBe(true);
    expect(entryMatches(e, 'OPS TEMPLATE')).toBe(true);
    expect(entryMatches(e, 'rhythm')).toBe(true);
    expect(entryMatches(e, 'invoice')).toBe(false);
    expect(entryMatches(e, '  ')).toBe(true);
  });
  it('finds names used twice', () => {
    expect([...duplicateNames([{ name: 'Ops' }, { name: ' ops ' }, { name: 'Other' }])]).toEqual(['ops']);
  });
  it('writes the created date in UK short form', () => {
    expect(createdText('2027-01-01T10:00:00Z')).toBe('Created 1 Jan 2027');
  });
});
