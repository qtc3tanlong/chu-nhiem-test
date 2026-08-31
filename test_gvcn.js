import fetch from 'node-fetch';
async function run() {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'gvcn', password: 'admin123' })
  });
  console.log('Login attempt with gvcn/admin123:', await loginRes.json());
}
run();
