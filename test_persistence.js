import fetch from 'node-fetch';
async function run() {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'gvcn', password: 'admin123' })
  });
  const loginData = await loginRes.json();
  const token = loginData.token;
  
  const addRes = await fetch('http://localhost:3000/api/students/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      student: {
        id: 'test-st-' + Date.now(),
        studentCode: '11A999',
        fullName: 'Test Persistence',
        gender: 'Nam',
        group: 'Tổ 1',
        position: 'Thành viên'
      }
    })
  });
  const addData = await addRes.json();
  console.log("Add:", addData.success);
}
run();
