import fs from 'fs';
const raw = JSON.parse(fs.readFileSync('db.json', 'utf8'));
const u = raw.users.find(u => u.username === 'phanthuyduong_11a013');
console.log('User studentId:', u.studentId);
