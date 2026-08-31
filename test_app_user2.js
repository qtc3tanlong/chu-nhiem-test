const res = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'loptruong', password: '123' }) 
});
const text = await res.text();
console.log('Status:', res.status, 'Body:', text);
