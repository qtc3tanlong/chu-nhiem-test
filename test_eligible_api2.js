const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
const students = data.students || [];

const currentUserStudentId = 'st-imp-1787645064270-7-dm36';
const officer = students.find(s => s.id === currentUserStudentId);
console.log('Officer:', officer);

const officerPermission = data.officerPermissions['undefined']; // wait, why undefined?
console.log('Officer Permission:', data.officerPermissions);

