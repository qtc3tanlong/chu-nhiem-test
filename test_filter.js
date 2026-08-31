const students = [ { id: '1', position: 'Lớp trưởng' }, { id: '2', position: 'Thành viên' } ];
const isTeacher = true;
const isOfficer = false;
const officerPermission = undefined;
const currentUserStudentId = undefined;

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

console.log(eligibleStudents);
