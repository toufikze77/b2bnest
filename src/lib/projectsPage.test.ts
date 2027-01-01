import { describe, expect, it } from 'vitest';
import { allTasksParams, projectHref, projectViewParams, projectsHomeParams, readPmMode } from '@/lib/pmView';
import { taskSecondaryLine, templateNameOf } from '@/lib/taskDisplay';
import { bulkConfirmText, bulkResultText } from '@/lib/projectBulk';
import { duplicateQuestion } from '@/lib/templateCopies';

const p = (q: string) => new URLSearchParams(q);

describe('Projects page mode from the URL', () => {
  it.each([
    ['', 'projects'],
    ['create=project', 'projects'],
    ['create=task', 'projects'],
    ['edit=p1', 'projects'],
    ['project=p1', 'project'],
    ['project=p1&view=list', 'project'],
    ['view=list', 'tasks'],
    ['view=calendar', 'tasks'],
    ['tab=goals', 'tasks'],
    ['task=t1', 'tasks'],
  ])('"%s" is %s', (q, mode) => expect(readPmMode(p(q))).toBe(mode));

  it('builds the links between the project list, one project and All tasks', () => {
    expect(projectViewParams(p('view=list&tab=goals&q=x'), 'p1').toString()).toBe('q=x&project=p1&view=kanban');
    expect(projectsHomeParams(p('project=p1&view=list&task=t1&q=x')).toString()).toBe('q=x');
    expect(allTasksParams(p('project=p1&view=list')).toString()).toBe('view=kanban');
    expect(projectHref('p 1')).toBe('/project-management?project=p%201&view=kanban');
  });
});

describe('Task secondary line', () => {
  it('shows a template task\'s group as its stage, not as a project-like name', () => {
    expect(taskSecondaryLine('Offer · Business Planning', 'Business Planning')).toBe('Stage: Offer (from the Business Planning template)');
  });
  it('keeps any other description as written', () => {
    expect(taskSecondaryLine('Call the bank · before Friday', 'Business Planning')).toBe('Call the bank · before Friday');
    expect(taskSecondaryLine('Offer · Business Planning', null)).toBe('Offer · Business Planning');
    expect(taskSecondaryLine('', 'x')).toBe('');
  });
  it('reads the template name from custom fields', () => {
    expect(templateNameOf({ source_template_name: ' Sales Pipeline ' })).toBe('Sales Pipeline');
    expect(templateNameOf({})).toBeNull();
    expect(templateNameOf(null)).toBeNull();
  });
});

describe('Bulk and duplicate wording', () => {
  it('is plain and counts correctly', () => {
    expect(bulkConfirmText('archive', 1)).toBe('Archive 1 project? They leave your active lists. You can restore them later.');
    expect(bulkResultText('trash', { changed: ['a', 'b'], refused: 0, message: null })).toBe('2 projects moved to Trash.');
    expect(bulkResultText('archive', { changed: ['a'], refused: 2, message: 'x' })).toBe('1 project archived. 2 were not changed.');
    expect(duplicateQuestion('2027-01-01T10:00:00Z')).toBe('You already created this template on 1 January 2027. Create another copy?');
  });
});
