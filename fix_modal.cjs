const fs = require('fs');
let code = fs.readFileSync('src/components/TeacherSettingsModal.tsx', 'utf-8');
code = code.replace(/return \(\n    <div className="fixed inset-0/g, 'return (\n    <>\n    <div className="fixed inset-0');
code = code.replace(/      \)}\n  \);\n};\n$/, '      )}\n    </>\n  );\n};\n');
fs.writeFileSync('src/components/TeacherSettingsModal.tsx', code);
