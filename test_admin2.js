import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
const config = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
initializeApp({
  projectId: config.projectId
});
const db = getFirestore(config.firestoreDatabaseId); // getFirestore accepts databaseId as optional arg or via initializeApp options? Wait, getFirestore doesn't accept string if app is not passed.
async function test() {
  await db.collection('test').doc('admin').set({ ok: true });
  console.log('Admin write success!');
}
test().catch(console.error);
