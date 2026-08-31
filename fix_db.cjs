const fs = require('fs');
const dbFile = './data/class_database.json';
const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));

if (db.classInfo && Array.isArray(db.classInfo.positions)) {
  db.classInfo.positions = db.classInfo.positions.slice(0, 11);
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));
  console.log('Fixed database');
} else {
  console.log('Could not find positions in db');
}
