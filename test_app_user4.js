const res = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'totruong1', password: '123456' }) 
});
const data = await res.json();

const res2 = await fetch('http://localhost:3000/api/class-data', {
  headers: { 'Authorization': `Bearer ${data.token}` }
});
const classData = await res2.json();
console.log('CurrentUser in class-data:', JSON.stringify(classData.currentUser, null, 2));

// Test eligible logic
const students = classData.students;
const currentUserStudentId = classData.currentUser.studentId;
const officerPermission = classData.currentUser.permission;

const eligibleStudents = students.filter(student => {
  if (false) return true;
  if (!true) return false;
  if (officerPermission && officerPermission.canRecord === false) return false;

  // Cannot record self
  if (currentUserStudentId && student.id === currentUserStudentId) return false;

  const scope = officerPermission?.scope || 'ALL_MEMBERS';
  if (scope === 'ALL_MEMBERS') return true;

  const pos = (student.position || 'Thành viên').toLowerCase();
  const isTargetOfficer = pos !== 'thành viên' && pos !== 'học sinh' && pos !== 'member' && pos !== '';
  if (isTargetOfficer) return false;

  if (scope === 'OWN_GROUP_MEMBERS') {
    const officerStudent = students.find(s => s.id === currentUserStudentId);
    if (officerStudent?.group) {
      return officerStudent.group === student.group;
    }
    return true;
  }
});
console.log('Eligible count for Tổ trưởng 1:', eligibleStudents.length);
