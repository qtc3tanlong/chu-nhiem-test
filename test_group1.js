const res = await fetch('http://localhost:3000/api/class-data');
const data = await res.json();
const t1 = data.students.filter(s => s.group === 'Tổ 1');
console.log('Tổ 1 count:', t1.length);
console.log('Tổ 1 non-officers:', t1.filter(s => {
  const pos = (s.position || 'Thành viên').toLowerCase();
  return pos === 'thành viên' || pos === 'học sinh' || pos === 'member' || pos === '';
}).map(s => s.fullName));
