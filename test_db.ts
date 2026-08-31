import { db } from './server/db.ts';
async function run() {
const raw = await db.getRawData();
const u = raw.users.find(u => u.username === 'phanthuyduong_11a013');
console.log('User:', u);
}
run();
