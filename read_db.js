import fs from 'fs';
import path from 'path';

// read the generated output from the backend. The backend persists to firestore, 
// let's just make a quick request to a health endpoint if we can, or parse the firestore data.
// Since it's a node script in the same env, I'll just write a script that connects to Firestore directly
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
const app = initializeApp(config);
const db = getFirestore(app, config.firestoreDatabaseId);

async function run() {
  const querySnapshot = await getDocs(collection(db, 'users'));
  const users = [];
  querySnapshot.forEach((doc) => {
    users.push(doc.data());
  });
  console.log("Users in Firestore:", JSON.stringify(users.map(u => ({ id: u.id, username: u.username, role: u.role, fullName: u.fullName })), null, 2));
  process.exit(0);
}
run();
