import fs from 'fs';

let content = fs.readFileSync('server/db_async.ts', 'utf8');

const firebaseInit = `
const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
let firestoreDb: any = null;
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

content = content.replace(/class Database \{/, `${firebaseInit}\nclass Database {`);

// Add type 'any' to db variable since it complained about types earlier? No, it just said 'Cannot find name'.

fs.writeFileSync('server/db_async.ts', content);
console.log('Fixed db_async.ts');
