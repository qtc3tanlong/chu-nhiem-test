import fetch from 'node-fetch';
async function run() {
  const loginRes = await fetch('http://localhost:3000/api/class-data', {
    method: 'GET',
    // We cannot access this without a token... but wait, let's just read the db.json directly.
  });
}
run();
