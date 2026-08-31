import fetch from 'node-fetch';
async function run() {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'gvcn', password: 'admin123' })
  });
  const loginData = await loginRes.json();
  console.log(loginData);
}
run();
