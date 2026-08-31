import bcrypt from 'bcryptjs';
const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
console.log('Class info:', data.classInfo.homeroomTeacher);
