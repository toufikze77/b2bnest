import { describe, it, expect } from 'vitest';
import { BUILT_IN_TEMPLATES, TEMPLATE_CATEGORIES } from '@/data/workspaceTemplates';
import { getTemplateAvailability } from '@/lib/templateKind';
import { buildCatalogueNav, customerTemplates, isCategoryAvailable } from './templateCatalogue';
import type { WorkspaceTemplate } from '@/types/workspaceTemplate';

const base = BUILT_IN_TEMPLATES.find((t) => getTemplateAvailability(t).available)!;
const mk = (o: Partial<WorkspaceTemplate>): WorkspaceTemplate => ({ ...base, ...o } as WorkspaceTemplate);

describe('customer template catalogue', () => {
  it('hides categories with zero usable templates (real data)', () => {
    const nav = buildCatalogueNav(customerTemplates(BUILT_IN_TEMPLATES));
    for (const c of nav.categories) {
      expect(c.count).toBeGreaterThan(0);
      for (const s of c.subcategories) expect(s.count).toBeGreaterThan(0);
    }
    const shown = new Set(nav.categories.map((c) => c.id));
    for (const cat of TEMPLATE_CATEGORIES) {
      const usable = customerTemplates(BUILT_IN_TEMPLATES).some((t) => t.category === cat.id);
      expect(shown.has(cat.id)).toBe(usable);
    }
    expect(nav.total).toBe(customerTemplates(BUILT_IN_TEMPLATES).length);
  });

  it('mixed category counts only available templates', () => {
    const cat = TEMPLATE_CATEGORIES[0];
    const avail = mk({ slug: 'a', category: cat.id, subcategory: cat.subcategories[0] });
    const unavail = mk({ slug: 'b', category: cat.id, subcategory: cat.subcategories[1] ?? 'x', templateType: 'automation' as any });
    const nav = buildCatalogueNav(customerTemplates([avail, unavail]));
    expect(nav.categories).toHaveLength(1);
    expect(nav.categories[0].count).toBe(1);
    expect(nav.categories[0].subcategories.map((s) => s.name)).toEqual([cat.subcategories[0]]);
  });

  it('fully unavailable category disappears; old link reported unavailable', () => {
    const cat = TEMPLATE_CATEGORIES[1];
    const nav = buildCatalogueNav(customerTemplates([mk({ slug: 'z', category: cat.id, templateType: 'dashboard' as any })]));
    expect(nav.categories).toHaveLength(0);
    expect(isCategoryAvailable(nav, cat.id)).toBe(false);
    expect(isCategoryAvailable(nav, null)).toBe(true);
  });

  it('admin list keeps unavailable definitions', () => {
    const unavailable = BUILT_IN_TEMPLATES.filter((t) => !getTemplateAvailability(t).available);
    expect(unavailable.length).toBeGreaterThan(0);
    expect(customerTemplates(BUILT_IN_TEMPLATES)).not.toEqual(expect.arrayContaining([unavailable[0]]));
    expect(BUILT_IN_TEMPLATES).toEqual(expect.arrayContaining(unavailable));
  });
});

describe('Marketing Plan template (added 1 January 2027)', () => {
  const t = BUILT_IN_TEMPLATES.find((x) => x.slug === 'marketing-plan')!;

  it('is one built-in with a unique slug and id, and every built-in slug is still unique', () => {
    expect(BUILT_IN_TEMPLATES.filter((x) => x.slug === 'marketing-plan')).toHaveLength(1);
    expect(new Set(BUILT_IN_TEMPLATES.map((x) => x.slug)).size).toBe(BUILT_IN_TEMPLATES.length);
    expect(new Set(BUILT_IN_TEMPLATES.map((x) => x.id)).size).toBe(BUILT_IN_TEMPLATES.length);
    expect(t).toMatchObject({
      id: 'marketing-plan', name: 'Marketing Plan', category: 'marketing', subcategory: 'Marketing Plan',
      templateType: 'project', featured: true, createdAt: '2027-01-01',
      tags: ['marketing plan', 'strategy', 'channels', 'outreach', 'budget', 'small business'],
      aiFeatures: ['AI draft of your one-line message', 'AI suggestions for first outreach messages'],
    });
  });

  it('is a subcategory of Marketing, after Social Media Planning', () => {
    const subs = TEMPLATE_CATEGORIES.find((c) => c.id === 'marketing')!.subcategories;
    expect(subs.filter((s) => s === 'Marketing Plan')).toHaveLength(1);
    expect(subs.indexOf('Marketing Plan')).toBe(subs.indexOf('Social Media Planning') + 1);
  });

  it('is usable, counted, and listed under Marketing > Marketing Plan', () => {
    expect(getTemplateAvailability(t).available).toBe(true);
    const usable = customerTemplates(BUILT_IN_TEMPLATES);
    expect(usable).toContain(t);
    const nav = buildCatalogueNav(usable);
    const marketing = nav.categories.find((c) => c.id === 'marketing')!;
    expect(marketing.count).toBe(usable.filter((x) => x.category === 'marketing').length);
    expect(marketing.subcategories.find((s) => s.name === 'Marketing Plan')?.count).toBe(1);
    const without = buildCatalogueNav(usable.filter((x) => x !== t));
    expect(nav.total).toBe(without.total + 1);
  });

  it('has one "Marketing Plan" board with the agreed columns, groups and starter tasks', () => {
    expect(t.boards).toHaveLength(1);
    const [board] = t.boards;
    expect(board.name).toBe('Marketing Plan');
    expect(board.columns).toEqual(['Action', 'Channel', 'Owner', 'Status', 'Due date', 'Cost', 'Result']);
    expect(board.groups.map((g) => [g.name, g.tasks.length])).toEqual([
      ['Goal and audience', 3], ['Channels', 4], ['Weekly routine', 3], ['Budget and numbers', 4], ['Review', 3],
    ]);
    expect(board.groups[1].tasks[0].title).toBe('Direct outreach: list 100 firms and message 20 a week');
  });

  it('starts every task as to do (its startStatus option), in every group', () => {
    const statuses = t.boards.flatMap((b) => b.groups.flatMap((g) => g.tasks.map((k) => k.status)));
    expect(statuses).toHaveLength(17);
    expect(new Set(statuses)).toEqual(new Set(['todo']));
  });

  it.each([
    ['simple-project', 'Done'], ['sales-pipeline', 'Closed'], ['invoice-tracking', 'Paid'], ['support-tickets', 'Resolved'],
  ])('%s starts every task as to do, including its "%s" group', (slug, lastGroup) => {
    const o = BUILT_IN_TEMPLATES.find((x) => x.slug === slug)!;
    const groups = o.boards.flatMap((b) => b.groups);
    expect(groups.at(-1)!.name).toBe(lastGroup);
    const statuses = groups.flatMap((g) => g.tasks.map((k) => k.status));
    expect(statuses.length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set(['todo']));
  });

  it('every other built-in still starts its tasks by group position (todo, todo, in-progress, review, done)', () => {
    const byGroup = ['todo', 'todo', 'in-progress', 'review', 'done'];
    const START_AS_TODO = ['marketing-plan', 'simple-project', 'sales-pipeline', 'invoice-tracking', 'support-tickets'];
    expect(BUILT_IN_TEMPLATES.filter((x) => x.slug !== 'marketing-plan' && START_AS_TODO.includes(x.slug))).toHaveLength(4);
    const others = BUILT_IN_TEMPLATES.filter((x) => !START_AS_TODO.includes(x.slug));
    expect(others.length).toBeGreaterThan(0);
    for (const o of others) for (const b of o.boards) b.groups.forEach((g, i) => {
      for (const k of g.tasks) expect(k.status, `${o.slug} / ${g.name}`).toBe(byGroup[Math.min(i, byGroup.length - 1)]);
    });
  });

  it('makes no price or plan claims', () => {
    const text = [t.name, t.description, t.longDescription, ...t.tags, ...t.aiFeatures,
      ...t.boards.flatMap((b) => [b.name, ...b.columns, ...b.groups.flatMap((g) => [g.name, ...g.tasks.map((k) => k.title)])])].join(' ');
    expect(text).not.toMatch(/[£$€]\s?\d|\b(B2BNEST|Solo|Business plan|Scale plan|Premium|free trial|subscription)\b/i);
  });
});
