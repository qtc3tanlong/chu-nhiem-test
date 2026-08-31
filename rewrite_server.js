import fs from 'fs';

let content = fs.readFileSync('server.ts', 'utf8');

// 1. Add async to app.get, app.post, app.put, app.delete
content = content.replace(/app\.(get|post|put|delete)\('([^']+)',\s*\((req,\s*res)\)\s*=>\s*\{/g, "app.$1('$2', async ($3) => {");

// 2. Add await to db. calls
const dbMethods = [
  'getRawData', 'getComputedStudents', 'getCurrentTheme', 'logAudit', 'commit',
  'addHotNews', 'updateHotNews', 'deleteHotNews', 'toggleCompleteHotNews', 'getHotNews',
  'getClasses', 'addClass', 'deleteClass', 'switchClass',
  'updateTeacherAccount', 'isTeacherCredentialsChanged',
  'incrementPageView', 'getPageViews', 'resetDatabase', 'saveDatabase', 'loadData'
];

dbMethods.forEach(method => {
  const regex = new RegExp(`db\\.${method}\\(`, 'g');
  content = content.replace(regex, `await db.${method}(`);
});

// Fix some specific cases where we might have double await
content = content.replace(/await\s+await/g, 'await');

fs.writeFileSync('server_async.ts', content);
console.log('Rewritten server.ts to server_async.ts');
