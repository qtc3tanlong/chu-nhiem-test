const res = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'gvcn', password: '123' }) 
});
const text = await res.text();
console.log('Teacher login:', text);
