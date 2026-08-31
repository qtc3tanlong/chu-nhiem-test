import fs from 'fs';

let content = fs.readFileSync('server/db.ts', 'utf8');

// 1. Add Firebase imports at the top
const imports = `
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { generateFirestoreDiff } from '../diff_engine.js';
`;

content = content.replace(/import fs from 'fs';\nimport path from 'path';/, `${imports}\nimport fs from 'fs';\nimport path from 'path';`);

// 2. Initialize Firebase inside the file
const firebaseInit = `
const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
let firestoreDb = null;
try {
  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const app = initializeApp(config);
    firestoreDb = getFirestore(app, config.firestoreDatabaseId);
    console.log('Backend initialized Firestore Client SDK');
  }
} catch (e) {
  console.error('Failed to init Firestore on backend', e);
}
`;
content = content.replace(/export class Database \{/, `${firebaseInit}\nexport class Database {`);

// 3. Add previousDataString to Database class
content = content.replace(/private data: ClassFullData;/, `private data: ClassFullData;\n  private previousDataString: string = '';`);

// 4. Update commit() method
const newCommit = `
  public async commit() {
    this.saveDatabase(this.data);
    
    if (firestoreDb) {
      try {
        const newDataString = JSON.stringify(this.data);
        if (newDataString === this.previousDataString) return;
        
        const oldData = this.previousDataString ? JSON.parse(this.previousDataString) : {
          students: [], activities: [], criteria: [], themes: [], classes: [], hotNews: [], auditLogs: [], users: []
        };
        const newData = this.data;
        
        const operations = generateFirestoreDiff(oldData, newData);
        
        // Write to Firestore in batches
        let batch = writeBatch(firestoreDb);
        let count = 0;
        
        for (const op of operations) {
          const docRef = doc(firestoreDb, op.col, op.id);
          if (op.type === 'set') {
            batch.set(docRef, op.data, { merge: true });
          } else if (op.type === 'delete') {
            batch.delete(docRef);
          }
          count++;
          if (count === 400) {
            await batch.commit();
            batch = writeBatch(firestoreDb);
            count = 0;
          }
        }
        if (count > 0) {
          await batch.commit();
        }
        
        this.previousDataString = newDataString;
        console.log(\`Synced \${operations.length} changes to Firestore\`);
      } catch (err) {
        console.error('Error syncing to Firestore via diff:', err);
      }
    }
  }
`;

content = content.replace(/public commit\(\) \{[\s\S]*?this\.saveDatabase\(this\.data\);[\s\S]*?\}/, newCommit);

// 5. Ensure loadData initializes previousDataString
content = content.replace(/this\.data = JSON\.parse\(rawData\);/, `this.data = JSON.parse(rawData);\n      this.previousDataString = JSON.stringify(this.data);`);

fs.writeFileSync('server/db_async.ts', content);
console.log('Updated db.ts to db_async.ts');
