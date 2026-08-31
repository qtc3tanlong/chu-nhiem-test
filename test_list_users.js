const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
console.log('Students with accounts:', data.students.filter(s => s.hasAccount).map(s => ({ pos: s.position, name: s.fullName })));
