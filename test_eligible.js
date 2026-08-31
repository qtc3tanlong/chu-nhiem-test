import fs from 'fs';
const data = JSON.parse(fs.readFileSync('server/db.json', 'utf8').trim() || '{}');
const students = data.students || [];

// Simulate officer: "Lớp phó" (has OWN_GROUP_MEMBERS)
const officer = students.find(s => s.position === 'Lớp phó học tập');
console.log('Officer:', officer);

const isTeacher = false;
const isOfficer = true;
const currentUserStudentId = officer.id;
const officerPermission = {
  scope: 'OWN_GROUP_MEMBERS'
};

const eligibleStudents = students.filter(student => {
  if (isTeacher) return true;
  if (!isOfficer) return false;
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
  return true;
});

console.log('Eligible count:', eligibleStudents.length);
console.log('Eligible students:', eligibleStudents.map(s => s.fullName));
