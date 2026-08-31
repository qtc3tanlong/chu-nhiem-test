import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
const config = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
const app = initializeApp({
  projectId: config.projectId
});
const db = getFirestore(app, config.firestoreDatabaseId);
async function test() {
  await db.collection('test').doc('admin').set({ ok: true });
  console.log('Admin write success!');
}
test().catch(console.error);
