const res = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'conhungcute', password: 'conhungcute' }) 
});
const data = await res.json();
console.log('Login result:', data);

const res2 = await fetch('http://localhost:3000/api/class-data', {
  headers: { 'Authorization': `Bearer ${data.token}` }
});
const classData = await res2.json();

const students = classData.students;
const currentUserRole = classData.currentUser.role;
const officerPermission = classData.currentUser.permission;
const isTeacher = currentUserRole === 'TEACHER';
const isOfficer = currentUserRole === 'OFFICER' || !!officerPermission;

const eligibleStudents = students.filter(student => {
  if (isTeacher) return true;
  // ... (rest is irrelevant since isTeacher is true)
});

console.log('Teacher eligible:', eligibleStudents.length);
