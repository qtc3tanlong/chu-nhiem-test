const res = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'loptruong', password: '123456' }) 
});
const data = await res.json();
console.log('Login Response:', JSON.stringify(data, null, 2));

const res2 = await fetch('http://localhost:3000/api/class-data', {
  headers: { 'Authorization': `Bearer ${data.token}` }
});
const classData = await res2.json();
console.log('CurrentUser in class-data:', JSON.stringify(classData.currentUser, null, 2));
