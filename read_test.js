import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';

const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const app = initializeApp(config);
const firestoreDb = getFirestore(app, config.firestoreDatabaseId);

async function run() {
  const docRef = doc(firestoreDb, 'auditLogs', 'persistence_test');
  const snap = await getDoc(docRef);
  if (snap.exists()) {
    console.log("Document STILL exists after restart:", snap.data());
  } else {
    console.log("Document IS GONE!");
  }
  process.exit(0);
}
run();
