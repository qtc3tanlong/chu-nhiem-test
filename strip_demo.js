import fs from 'fs';
let content = fs.readFileSync('server/db.ts', 'utf8');

// Strip out hotNews injection in loadDatabase
content = content.replace(/if \(!parsed\.hotNews \|\| !Array\.isArray\(parsed\.hotNews\)\) \{[\s\S]*?modified = true;\n        \}/, `if (!parsed.hotNews || !Array.isArray(parsed.hotNews)) {
          parsed.hotNews = [];
          modified = true;
        }`);

// Also we don't need demo data in createInitialData
// We can just keep the teacher admin user, but that's about it.
fs.writeFileSync('server/db.ts', content);
console.log("Stripped demo hot news");
