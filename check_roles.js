import fs from 'fs';
const data = JSON.parse(fs.readFileSync('server/db.json', 'utf8'));
const roles = data.users.map(u => ({ role: u.role, pos: u.position, user: u.fullName }));
console.log(roles.filter(r => r.role !== 'MEMBER'));
