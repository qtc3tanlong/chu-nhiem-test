const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
console.log('Teacher role in classInfo:', data.classInfo.homeroomTeacher);
