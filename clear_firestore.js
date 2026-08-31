import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, deleteDoc } from 'firebase/firestore';
import fs from 'fs';

const config = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
const app = initializeApp(config);
const db = getFirestore(app, config.firestoreDatabaseId);

async function clearCollection(colName) {
  const querySnapshot = await getDocs(collection(db, colName));
  const promises = [];
  querySnapshot.forEach((doc) => {
    promises.push(deleteDoc(doc.ref));
  });
  await Promise.all(promises);
  console.log(`Cleared ${colName}`);
}

async function run() {
  await clearCollection('students');
  await clearCollection('activities');
  await clearCollection('users');
  await clearCollection('hotNews');
  await clearCollection('auditLogs');
  await clearCollection('officerPermissions');
  // keep criteria, classInfo, themes, publicPermissions? 
  // User said "Không có học sinh demo, không có hoạt động demo". Criteria are probably fine to keep.
  process.exit(0);
}
run();
