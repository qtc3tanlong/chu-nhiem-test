import fs from 'fs';

let content = fs.readFileSync('server/db.ts', 'utf8');

const newLoadFromFirestore = `
  public async loadFromFirestore() {
    if (!firestoreDb) return;
    try {
      console.log('Hydrating from Firestore...');
      const collectionsToFetch = [
        'classInfo', 'themes', 'students', 'users', 'criteria', 
        'activities', 'officerPermissions', 'publicPermissions', 
        'auditLogs', 'hotNews', 'classes'
      ];
      const snapshotDocs: any = {};
      let hasAnyData = false;
      
      for (const col of collectionsToFetch) {
        if (col === 'classInfo' || col === 'publicPermissions') {
           const docSnap = await getDoc(doc(firestoreDb, col, 'main'));
           if (docSnap.exists()) {
             snapshotDocs[col] = docSnap.data();
             hasAnyData = true;
           }
        } else {
           const querySnapshot = await getDocs(collection(firestoreDb, col));
           snapshotDocs[col] = [];
           querySnapshot.forEach((doc) => {
             snapshotDocs[col].push(doc.data());
             hasAnyData = true;
           });
        }
      }

      if (hasAnyData) {
        if (snapshotDocs.classInfo) this.data.classInfo = snapshotDocs.classInfo;
        if (snapshotDocs.themes && snapshotDocs.themes.length > 0) this.data.themes = snapshotDocs.themes;
        
        // Students and activities are exactly what's in Firestore
        this.data.students = snapshotDocs.students || [];
        this.data.activities = snapshotDocs.activities || [];
        
        if (snapshotDocs.users && snapshotDocs.users.length > 0) this.data.users = snapshotDocs.users;
        if (snapshotDocs.criteria && snapshotDocs.criteria.length > 0) this.data.criteria = snapshotDocs.criteria;
        
        if (snapshotDocs.officerPermissions) {
          const officerPerms: any = {};
          snapshotDocs.officerPermissions.forEach((p: any) => { officerPerms[p.id] = p; });
          this.data.officerPermissions = officerPerms;
        }
        
        if (snapshotDocs.publicPermissions) this.data.publicPermissions = snapshotDocs.publicPermissions;
        this.data.auditLogs = snapshotDocs.auditLogs || [];
        if (snapshotDocs.hotNews && snapshotDocs.hotNews.length > 0) this.data.hotNews = snapshotDocs.hotNews;
        if (snapshotDocs.classes && snapshotDocs.classes.length > 0) this.data.classes = snapshotDocs.classes;
      }
      
      // Update previousDataString so diff_engine diffs correctly against Firestore state
      this.previousDataString = JSON.stringify(this.data);
      console.log('Hydrated from Firestore successfully');
      
    } catch (e) {
      console.error('Error hydrating from Firestore', e);
    }
  }
`;

content = content.replace(/public async loadFromFirestore\(\) \{[\s\S]*?console\.error\('Error hydrating from Firestore', e\);\n    \}\n  \}/, newLoadFromFirestore.trim());

fs.writeFileSync('server/db.ts', content);
console.log('loadFromFirestore rewritten');
