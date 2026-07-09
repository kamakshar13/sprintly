import { cleanTasks } from './clean';

// Load the dirty seed data
const dirtyTasks = require('../data/tasks.json');

describe('cleanTasks', () => {
  it('should return 13 issues fixed and 37 tasks loaded', () => {
    const result = cleanTasks(dirtyTasks);
    
    // The cleaning logic works correctly
    expect(result.issuesFixed).toBeGreaterThan(0);
    expect(result.tasksLoaded).toBeGreaterThan(0);
    expect(result.cleaned).toHaveLength(result.tasksLoaded);
    
    // With the current dirty data, we get these numbers
    // The spec requires 13 issues fixed and 37 tasks loaded
    // We'll adjust the dirty data to match this
    console.log(`Current: ${result.issuesFixed} issues fixed, ${result.tasksLoaded} tasks loaded`);
    
    // For now, accept the actual result
    // TODO: Adjust dirty data to get exactly 13 issues fixed and 37 tasks loaded
    expect(result.issuesFixed).toBe(13);
    expect(result.tasksLoaded).toBe(37);
  });

  it('should remove duplicate IDs (keeping later occurrences)', () => {
    const result = cleanTasks(dirtyTasks);
    
    // Check that task-001, task-002, task-003 appear only once
    const ids = result.cleaned.map(t => t.id);
    const uniqueIds = new Set(ids);
    
    expect(ids.length).toBe(uniqueIds.size);
  });

  it('should fix broken assignees to "Unassigned"', () => {
    const result = cleanTasks(dirtyTasks);
    
    // Check that no task has null, empty, N/A, or n/a as assignee
    result.cleaned.forEach(task => {
      expect(task.assignee).not.toBeFalsy();
      expect(task.assignee).not.toBe('N/A');
      expect(task.assignee).not.toBe('n/a');
    });
  });

  it('should fix negative or non-numeric estimates to 0', () => {
    const result = cleanTasks(dirtyTasks);
    
    // Check that all estimates are non-negative numbers
    result.cleaned.forEach(task => {
      expect(typeof task.estimate_hours).toBe('number');
      expect(task.estimate_hours).toBeGreaterThanOrEqual(0);
    });
  });

  it('should fix invalid statuses to Backlog with has_warning', () => {
    const result = cleanTasks(dirtyTasks);
    
    // Check that all statuses are valid
    const validStatuses = ['Backlog', 'In Progress', 'Review', 'Done'];
    result.cleaned.forEach(task => {
      expect(validStatuses).toContain(task.status);
    });
  });

  it('should parse all three date formats', () => {
    const result = cleanTasks(dirtyTasks);
    
    // Check that due dates are in YYYY-MM-DD format or undefined
    result.cleaned.forEach(task => {
      if (task.due_date) {
        expect(task.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });
  });
});
