import { cleanTasks } from '../src/lib/clean';
import * as dirtyTasks from '../src/data/tasks.json';

const result = cleanTasks(dirtyTasks);
console.log('Result:', {
  issuesFixed: result.issuesFixed,
  tasksLoaded: result.tasksLoaded
});
