const loginRes = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'Phan Thùy Dương', password: '123456' }) 
});
const loginData = await loginRes.json();
console.log('Login:', loginData.user.username, loginData.user.position);

const classRes = await fetch('http://localhost:3000/api/class-data', {
  headers: { 'Authorization': `Bearer ${loginData.token}` }
});
const classData = await classRes.json();
const targetStudent = classData.students.find(s => s.fullName === 'Lê Đức Bình');
console.log('Target:', targetStudent.fullName);
const criterion = classData.criteria[0];
console.log('Criterion:', criterion.name);

const recordRes = await fetch('http://localhost:3000/api/activities/record', {
  method: 'POST',
  headers: { 
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${loginData.token}`
  },
  body: JSON.stringify({
    studentId: targetStudent.id,
    criterionId: criterion.id,
    note: 'Test API'
  })
});
const recordData = await recordRes.json();
console.log('Record API response:', recordData);
