const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');
code = code.replace(/try {\s*unsubActivities = FirestoreService\.subscribeActivities[\s\S]*?} catch \(e\) {\s*console\.warn\('Firestore realtime listeners fallback:', e\);\s*}/g, '');
code = code.replace(/if \(unsubActivities\) unsubActivities\(\);\s*if \(unsubStudents\) unsubStudents\(\);\s*if \(unsubClassInfo\) unsubClassInfo\(\);\s*if \(unsubCriteria\) unsubCriteria\(\);\s*if \(unsubPublicPerms\) unsubPublicPerms\(\);/g, '');
code = code.replace(/let unsubActivities: \(\(\) => void\) \| undefined;\s*let unsubStudents: \(\(\) => void\) \| undefined;\s*let unsubClassInfo: \(\(\) => void\) \| undefined;\s*let unsubCriteria: \(\(\) => void\) \| undefined;\s*let unsubPublicPerms: \(\(\) => void\) \| undefined;/g, '');
fs.writeFileSync('src/App.tsx', code);
