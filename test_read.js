import fetch from 'node-fetch';
async function run() {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'gvcn', password: 'admin123' })
  });
  const loginData = await loginRes.json();
  const token = loginData.token;
  
  const res = await fetch('http://localhost:3000/api/class-data', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const data = await res.json();
  const st = data.students.find(s => s.fullName === 'Test Persistence');
  console.log('Found:', st ? st.fullName : 'No');
}
run();
