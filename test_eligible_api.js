const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
const students = data.students || [];

// Look for a specific user
console.log('Total students:', students.length);
