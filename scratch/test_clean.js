const fs = require('fs');
const path = require('path');

// A simple typescript-to-javascript regex transpile for clean.ts
const cleanTsPath = path.join(__dirname, '..', '..', '..', '..', '..', 'OneDrive', 'Desktop', 'sprintly', 'src', 'lib', 'clean.ts');
let cleanTs = fs.readFileSync('src/lib/clean.ts', 'utf8');

// Strip imports and exports and types
cleanTs = cleanTs.replace(/import\s+.*?;/g, '');
cleanTs = cleanTs.replace(/export\s+interface\s+\w+\s*\{[^}]*\}/g, '');
cleanTs = cleanTs.replace(/export\s+/g, '');
cleanTs = cleanTs.replace(/:\s*CleanResult/g, '');
cleanTs = cleanTs.replace(/:\s*string\s*\|\s*undefined/g, '');
cleanTs = cleanTs.replace(/:\s*string/g, '');
cleanTs = cleanTs.replace(/:\s*any/g, '');
cleanTs = cleanTs.replace(/:\s*number/g, '');
cleanTs = cleanTs.replace(/:\s*any\[\]/g, '');
cleanTs = cleanTs.replace(/as\s+['"].*?['"]/g, '');

// Evaluate the clean.ts code in the local scope
eval(cleanTs);

const dirtyTasks = require('./src/data/tasks.json');
const result = cleanTasks(dirtyTasks);
console.log('Result:', {
  issuesFixed: result.issuesFixed,
  tasksLoaded: result.tasksLoaded
});
