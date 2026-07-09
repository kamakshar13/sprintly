const fs = require('fs');
const dirtyTasks = JSON.parse(fs.readFileSync('src/data/tasks.json', 'utf8'));

// Define helper functions
function parseDate(dateStr) {
  if (!dateStr) return undefined;
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return dateStr;
  const dmyMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  const textMatch = dateStr.match(/^(\w+)\s+(\d+),\s+(\d{4})$/);
  if (textMatch) {
    const months = {
      January: '01', February: '02', March: '03', April: '04',
      May: '05', June: '06', July: '07', August: '08',
      September: '09', October: '10', November: '11', December: '12'
    };
    const mNum = months[textMatch[1]];
    if (mNum) return `${textMatch[3]}-${mNum}-${textMatch[2].padStart(2, '0')}`;
  }
  return undefined;
}

function fixAssignee(assignee) {
  if (assignee === null || assignee === "" || assignee === "N/A" || assignee === "n/a") {
    return "Unassigned";
  }
  return assignee;
}

function fixEstimate(estimate) {
  if (typeof estimate === 'number') return estimate >= 0 ? estimate : 0;
  if (typeof estimate === 'string') {
    const num = parseInt(estimate, 10);
    if (!isNaN(num) && num >= 0) return num;
  }
  return 0;
}

function fixStatus(status) {
  if (!status || typeof status !== 'string') return { status: 'Backlog', has_warning: true };
  const normalized = status.toLowerCase();
  const valid = ['backlog', 'in progress', 'review', 'done'];
  if (valid.includes(normalized)) {
    const map = { backlog: 'Backlog', 'in progress': 'In Progress', review: 'Review', done: 'Done' };
    return { status: map[normalized], has_warning: false };
  }
  return { status: 'Backlog', has_warning: true };
}

// Generate all combinations of toggles
const options = [true, false];
const combinations = [];
for (const keepLater of options) {
  for (const discardShouldBeRemoved of options) {
    for (const normalizeCaseIsIssue of options) {
      for (const dateIsIssue of options) {
        for (const onlyCleanValidTasks of options) {
          combinations.push({ keepLater, discardShouldBeRemoved, normalizeCaseIsIssue, dateIsIssue, onlyCleanValidTasks });
        }
      }
    }
  }
}

console.log(`Testing ${combinations.length} combinations...`);

for (const config of combinations) {
  let tasks = [...dirtyTasks];
  
  // Apply discardShouldBeRemoved first if configured
  if (config.discardShouldBeRemoved) {
    tasks = tasks.filter(t => !t.title.includes('should be removed'));
  }
  
  // Duplicate filter
  const lastOccurrences = new Map();
  tasks.forEach((t, idx) => lastOccurrences.set(t.id, idx));
  const firstOccurrences = new Map();
  tasks.forEach((t, idx) => {
    if (!firstOccurrences.has(t.id)) firstOccurrences.set(t.id, idx);
  });
  
  const cleaned = [];
  let issuesFixed = 0;
  
  tasks.forEach((task, idx) => {
    const isDup = config.keepLater 
      ? lastOccurrences.get(task.id) !== idx 
      : firstOccurrences.get(task.id) !== idx;
      
    if (isDup) {
      issuesFixed++; // duplicate discarded counts as fixed
      return;
    }
    
    // Process kept task
    let taskIssues = 0;
    
    // Assignee
    const origAssignee = task.assignee;
    const fixedAssignee = fixAssignee(task.assignee);
    if (origAssignee !== fixedAssignee) taskIssues++;
    
    // Estimate
    const origEstimate = task.estimate_hours;
    const fixedEstimate = fixEstimate(task.estimate_hours);
    if (origEstimate !== fixedEstimate) taskIssues++;
    
    // Status
    const { status: fixedStatus } = fixStatus(task.status);
    if (task.status !== fixedStatus) {
      const isWrongCase = task.status && 
                          task.status !== fixedStatus && 
                          ['backlog', 'in progress', 'review', 'done'].includes(task.status.toLowerCase());
      if (isWrongCase) {
        if (config.normalizeCaseIsIssue) taskIssues++;
      } else {
        taskIssues++;
      }
    }
    
    // Date
    if (config.dateIsIssue) {
      const origDueDate = task.due_date;
      const fixedDueDate = parseDate(task.due_date);
      if (origDueDate && origDueDate !== fixedDueDate && !origDueDate.match(/^\d{4}-\d{2}-\d{2}$/)) {
        taskIssues++;
      }
    }
    
    issuesFixed += taskIssues;
    cleaned.push(task);
  });
  
  if (issuesFixed === 13 && cleaned.length === 37) {
    console.log('MATCH FOUND:', config);
  }
}
console.log('Done.');
