import fs from 'fs';

let content = fs.readFileSync('server/db.ts', 'utf8');

const regex = /const initialStudents: Student\[\] = \[([\s\S]*?)\];/;
content = content.replace(regex, 'const initialStudents: Student[] = [];');

const usersRegex = /const initialUsers = \[([\s\S]*?)\];/;
content = content.replace(usersRegex, `const initialUsers = [
      teacherUser,
    ];`);

const initActivitiesRegex = /const initialActivities: ActivityRecord\[\] = \[([\s\S]*?)\];/;
content = content.replace(initActivitiesRegex, 'const initialActivities: ActivityRecord[] = [];');

const initHotNewsRegex = /const initialHotNews: HotNewsItem\[\] = \[([\s\S]*?)\];/;
content = content.replace(initHotNewsRegex, 'const initialHotNews: HotNewsItem[] = [];');

// Wait, I should also delete data/class_database.json to force a fresh init!
// But wait! If data/class_database.json is present, it will just load it!
// Should I delete data/class_database.json? 
// The user prompt said: "Dữ liệu mẫu (nếu có) phải do chính Agent tạo ra trong db initialization (nếu db empty)."
// If I delete it, all existing data is lost. But the user said "Xóa toàn bộ demo data (student fake, activity mẫu...)."
// Let's delete it so it inits with the clean data, and then it will sync to Firestore.
// Wait, if it syncs to Firestore with empty arrays, it will OVERWRITE the Firestore database with empty arrays!
// Is that what the user wants?
// "Xóa toàn bộ demo data". Yes, they want a clean slate.

fs.writeFileSync('server/db.ts', content);
console.log('Removed demo data from server/db.ts');
