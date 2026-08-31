const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
console.log('Perms:', data.officerPermissions);
