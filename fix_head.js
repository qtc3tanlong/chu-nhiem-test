import fs from 'fs';
let content = fs.readFileSync('src/components/StudentDetailModal.tsx', 'utf8');

const missingImports = `import React from 'react';
import {
  Student,
`;

content = missingImports + content;
fs.writeFileSync('src/components/StudentDetailModal.tsx', content);
console.log('fixed head');
