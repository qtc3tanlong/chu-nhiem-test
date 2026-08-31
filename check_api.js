import fs from 'fs';
const data = JSON.parse(fs.readFileSync('server/db.json', 'utf8').trim() || '{}');
const users = data.users || [];
users.forEach(u => console.log(u.fullName, '|', u.role, '|', u.position));
