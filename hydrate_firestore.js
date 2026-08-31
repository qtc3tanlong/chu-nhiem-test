import fs from 'fs';

let content = fs.readFileSync('server/db.ts', 'utf8');

const hydrateCode = `
  public async loadFromFirestore() {
    if (!firestoreDb) return;
    try {
      console.log('Hydrating from Firestore...');
      const collectionsToFetch = ['classInfo', 'themes', 'students', 'users', 'criteria', 'activities', 'officerPermissions', 'publicPermissions', 'auditLogs', 'hotNews', 'classes'];
      const snapshotDocs = {};
      
      for (const col of collectionsToFetch) {
        if (col === 'classInfo' || col === 'publicPermissions') {
           const { getDoc } = require('firebase/firestore');
           const docSnap = await getDoc(doc(firestoreDb, col, 'main'));
           if (docSnap.exists()) snapshotDocs[col] = docSnap.data();
        } else {
           const { collection, getDocs } = require('firebase/firestore');
           const querySnapshot = await getDocs(collection(firestoreDb, col));
           snapshotDocs[col] = [];
           querySnapshot.forEach((doc) => {
             snapshotDocs[col].push(doc.data());
           });
        }
      }

      if (snapshotDocs.classInfo) {
        this.data.classInfo = snapshotDocs.classInfo;
        this.data.themes = snapshotDocs.themes || [];
        this.data.students = snapshotDocs.students || [];
        this.data.users = snapshotDocs.users || [];
        this.data.criteria = snapshotDocs.criteria || [];
        this.data.activities = snapshotDocs.activities || [];
        
        const officerPerms = {};
        (snapshotDocs.officerPermissions || []).forEach(p => { officerPerms[p.id] = p; });
        this.data.officerPermissions = officerPerms;
        
        this.data.publicPermissions = snapshotDocs.publicPermissions || this.data.publicPermissions;
        this.data.auditLogs = snapshotDocs.auditLogs || [];
        this.data.hotNews = snapshotDocs.hotNews || [];
        this.data.classes = snapshotDocs.classes || [];
        
        this.previousDataString = JSON.stringify(this.data);
        console.log('Hydrated from Firestore successfully');
      }
    } catch (e) {
      console.error('Error hydrating from Firestore', e);
    }
  }
`;

content = content.replace(/public getRawData\(\)/, `${hydrateCode}\n  public getRawData()`);

// Call loadFromFirestore after initializeApp in global scope or constructor?
// Constructor cannot be async. So we can just call db.loadFromFirestore() in server.ts!

fs.writeFileSync('server/db.ts', content);
console.log('Added loadFromFirestore');
