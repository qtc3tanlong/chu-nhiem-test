import express from 'express';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { createServer as createViteServer } from 'vite';
import { db, DEFAULT_CRITERIA, DEFAULT_POSITIONS, getWeekNumber, getVNDate } from './server/db.js';
import { generateAiPedagogyAnalysis } from './server/gemini.js';
import {
  UserAccount,
  UserRole,
  Student,
  ActivityRecord,
  OfficerPermission,
  ClassFullData,
  Criterion,
} from './src/types.js';

// Token in-memory session cache
const sessions: Map<string, { userId: string; expiresAt: number }> = new Map();

function generateToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 }); // 30 days
  return token;
}

async function getAuthUser(req: express.Request): Promise<UserAccount | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.substring(7);
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    return null;
  }
  const raw = await db.getRawData();
  const user = raw.users.find(u => u.id === session.userId && u.isActive);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    studentId: user.studentId,
    group: user.group,
    position: user.position,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON Body parser with high limit for banner image upload
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // ==========================================
  // API ROUTES
  // ==========================================

  // Health check
  app.get('/api/health', async (req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

function normalizeVietnameseStr(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

  // 1. Auth: Login
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
      }

      const raw = await db.getRawData();
      const inputTrimmed = username.trim();
      const inputLower = inputTrimmed.toLowerCase();
      const inputNorm = normalizeVietnameseStr(inputTrimmed);

      // Search user by multiple smart criteria
      let user = raw.users.find(u => u.username.toLowerCase() === inputLower);

      // Try finding by studentId / studentCode / fullName
      if (!user) {
        // Find matching student
        const matchedStudent = raw.students.find(st => {
          if (st.username && st.username.toLowerCase() === inputLower) return true;
          if (st.studentCode && st.studentCode.toLowerCase() === inputLower) return true;
          if (st.fullName.toLowerCase() === inputLower) return true;
          if (normalizeVietnameseStr(st.fullName) === inputNorm && inputNorm.length > 2) return true;
          if (st.studentCode && normalizeVietnameseStr(st.studentCode) === inputNorm) return true;
          return false;
        });

        if (matchedStudent) {
          if (matchedStudent.userId) {
            user = raw.users.find(u => u.id === matchedStudent.userId);
          } else if (matchedStudent.username) {
            user = raw.users.find(u => u.username.toLowerCase() === matchedStudent.username!.toLowerCase());
          }

          if (!user && !matchedStudent.hasAccount) {
            return res.status(401).json({
              error: `Học sinh "${matchedStudent.fullName}" (${matchedStudent.studentCode || 'Tổ ' + matchedStudent.group}) chưa được cấp tài khoản đăng nhập. Giáo viên chủ nhiệm có thể cấp tài khoản nhanh trong mục Cài Đặt > Quản Lý Tài Khoản.`,
            });
          }
        }
      }

      // Try finding teacher by teacher aliases or teacher name
      if (!user) {
        const isTeacherAlias =
          ['gvcn', 'admin', 'giaovien', 'giao vien', 'teacher', 'co huong', 'nguyen mai huong'].includes(inputLower) ||
          inputNorm === 'gvcn' ||
          inputNorm === 'admin' ||
          inputNorm === 'conguyenmaihuong' ||
          inputNorm === 'nguyenmaihuong' ||
          inputNorm === 'cohuong';

        if (isTeacherAlias || (raw.classInfo.homeroomTeacher && normalizeVietnameseStr(raw.classInfo.homeroomTeacher) === inputNorm)) {
          user = raw.users.find(u => u.role === 'TEACHER');
        }
      }

      // Try finding by unique position (e.g. "Lớp trưởng", "Lớp phó học tập", "Tổ trưởng 1"...)
      if (!user) {
        if (inputNorm.includes('loptruong') || inputLower === 'lớp trưởng') {
          user = raw.users.find(u => u.username === 'loptruong' || (u.position && u.position.toLowerCase().includes('lớp trưởng')));
        } else if (inputNorm.includes('loppho') || inputLower === 'lớp phó') {
          user = raw.users.find(u => u.username === 'loppho' || (u.position && u.position.toLowerCase().includes('lớp phó')));
        } else if (inputNorm.includes('totruong1') || inputNorm === 'totruongto1' || inputNorm === 'totruong1') {
          user = raw.users.find(u => u.username === 'totruong1');
        } else if (inputNorm.includes('totruong2') || inputNorm === 'totruongto2') {
          user = raw.users.find(u => u.username === 'totruong2');
        } else if (inputNorm.includes('totruong3') || inputNorm === 'totruongto3') {
          user = raw.users.find(u => u.username === 'totruong3');
        } else if (inputNorm.includes('totruong4') || inputNorm === 'totruongto4') {
          user = raw.users.find(u => u.username === 'totruong4');
        }
      }

      if (!user) {
        return res.status(401).json({
          error: `Không tìm thấy tài khoản "${inputTrimmed}". Bạn có thể đăng nhập bằng: Tên đăng nhập (gvcn, loptruong, loppho, totruong1...), Mã học sinh (HS11A01...) hoặc Họ tên học sinh.`,
        });
      }

      if (!user.isActive) {
        return res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Giáo viên chủ nhiệm để kích hoạt lại.' });
      }

      // Support password matching with or without trim
      const isMatch = bcrypt.compareSync(password, user.passwordHash) || bcrypt.compareSync(password.trim(), user.passwordHash);
      if (!isMatch) {
        const defaultHint = user.role === 'TEACHER' ? 'Mật khẩu mặc định GVCN là: admin123' : 'Mật khẩu mặc định Ban cán sự là: 123456';
        return res.status(401).json({
          error: `Mật khẩu không chính xác cho tài khoản "${user.username}". (${defaultHint}). Vui lòng kiểm tra lại phím Caps Lock hoặc bộ gõ tiếng Việt.`,
        });
      }

      const token = generateToken(user.id);
      await db.logAudit(user.id, user.fullName, user.role, 'ĐĂNG NHẬP', 'AUTH', `Người dùng ${user.username} đăng nhập thành công`);

      let permission: OfficerPermission | undefined;
      if (user.studentId) {
        if (!raw.officerPermissions[user.studentId]) {
          const posLower = (user.position || '').toLowerCase();
          const isOfficerPos = posLower !== 'thành viên' && posLower !== 'học sinh' && posLower !== 'member' && posLower !== '';
          const isAllScope = posLower.includes('lớp trưởng') || posLower.includes('bí thư');
          raw.officerPermissions[user.studentId] = {
            studentId: user.studentId,
            canRecord: isOfficerPos || user.role === 'OFFICER',
            scope: isAllScope ? 'ALL_MEMBERS' : 'OWN_GROUP_MEMBERS',
          };
          await db.commit();
        }
        permission = raw.officerPermissions[user.studentId];
      }

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          fullName: user.fullName,
          studentId: user.studentId,
          group: user.group,
          position: user.position,
          permission,
        },
      });
    } catch (err: any) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Không thể xử lý đăng nhập. Vui lòng thử lại.' });
    }
  });

  // 2. Auth: Get Current User (Me)
  app.get('/api/auth/me', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      return res.json({ user: null, role: 'PUBLIC_VIEWER' });
    }
    const raw = await db.getRawData();
    let permission: OfficerPermission | undefined;
    if (user.studentId) {
      if (!raw.officerPermissions[user.studentId]) {
        const posLower = (user.position || '').toLowerCase();
        const isOfficerPos = posLower !== 'thành viên' && posLower !== 'học sinh' && posLower !== 'member' && posLower !== '';
        const isAllScope = posLower.includes('lớp trưởng') || posLower.includes('bí thư');
        raw.officerPermissions[user.studentId] = {
          studentId: user.studentId,
          canRecord: isOfficerPos || user.role === 'OFFICER',
          scope: isAllScope ? 'ALL_MEMBERS' : 'OWN_GROUP_MEMBERS',
        };
        await db.commit();
      }
      permission = raw.officerPermissions[user.studentId];
    }
    return res.json({
      user: {
        ...user,
        permission,
      },
    });
  });

  // 3. Auth: Logout
  app.post('/api/auth/logout', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      sessions.delete(token);
    }
    return res.json({ success: true });
  });

  // 4. Get Class Data (Public or Authenticated)
  
  app.get('/api/class-data', async (req, res) => {
    try {
      const raw = await db.getRawData();
      const currentUser = await getAuthUser(req);
      const computedStudents = await db.getComputedStudents();
      const currentTheme = await db.getCurrentTheme();

      let permission: OfficerPermission | undefined;
      if (currentUser?.studentId) {
        if (!raw.officerPermissions[currentUser.studentId]) {
          const posLower = (currentUser.position || '').toLowerCase();
          const isOfficerPos = posLower !== 'thành viên' && posLower !== 'học sinh' && posLower !== 'member' && posLower !== '';
          const isAllScope = posLower.includes('lớp trưởng') || posLower.includes('bí thư');
          raw.officerPermissions[currentUser.studentId] = {
            studentId: currentUser.studentId,
            canRecord: isOfficerPos || currentUser.role === 'OFFICER',
            scope: isAllScope ? 'ALL_MEMBERS' : 'OWN_GROUP_MEMBERS',
          };
          await db.commit();
        }
        permission = raw.officerPermissions[currentUser.studentId];
      }

      // Filter activities based on role and public permissions
      let activitiesToSend: ActivityRecord[] = [];
      const approvedActivities = raw.activities.filter(a => a.status === 'APPROVED');
      const pendingActivities = raw.activities.filter(a => a.status === 'PENDING');

      if (currentUser?.role === 'TEACHER') {
        // Teacher sees all
        activitiesToSend = raw.activities;
      } else if (currentUser?.role === 'OFFICER') {
        // Officer sees approved + pending submitted by themselves
        activitiesToSend = raw.activities.filter(
          a => a.status === 'APPROVED' || (a.status === 'PENDING' && a.reportedByUserId === currentUser.id)
        );
      } else {
        activitiesToSend = approvedActivities;
      }

      const recentPraise = approvedActivities
        .filter(a => a.activityType === 'PRAISE')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 10);

      const pendingForTeacher = currentUser?.role === 'TEACHER' ? pendingActivities : [];

      const totalStudents = computedStudents.length;
      const weeklyPoints = computedStudents.reduce((sum, s) => sum + (s.weeklyScore || 0), 0);
      const praiseCount = approvedActivities.filter(a => a.activityType === 'PRAISE').length;

      const payload: ClassFullData = {
        classInfo: raw.classInfo,
        currentTheme,
        allThemes: raw.themes,
        students: computedStudents,
        criteria: raw.criteria.filter(c => c.isActive || currentUser?.role === 'TEACHER'),
        activities: activitiesToSend,
        officerPermissions: currentUser?.role === 'TEACHER' 
          ? raw.officerPermissions 
          : (currentUser?.studentId && permission ? { [currentUser.studentId]: permission } : raw.officerPermissions),
        publicPermissions: raw.publicPermissions,
        recentPraise,
        pendingActivities: pendingForTeacher,
        hotNews: await db.getHotNews(),
        classes: await db.getClasses(),
        currentClassId: raw.currentClassId || (raw.classes && raw.classes[0]?.id) || 'cls-11a',
        pageViews: await db.getPageViews(),
        totalStudents,
        weeklyPoints,
        praiseCount,
        currentUser: currentUser
          ? {
              ...currentUser,
              permission,
            }
          : undefined,
        isTeacherCredentialsChanged: await db.isTeacherCredentialsChanged(),
        serverTime: new Date().toISOString(),
      };

      return res.json(payload);
    } catch (err: any) {
      console.error('Error fetching class data:', err);
      return res.status(500).json({ error: 'Không thể tải dữ liệu lớp học.' });
    }
  });

  // 4a. Page View Tracker (Real counter)
  app.post('/api/stats/view', async (req, res) => {
    try {
      const pageViews = await db.incrementPageView();
      return res.json({ success: true, pageViews });
    } catch (e: any) {
      return res.json({ success: true, pageViews: await db.getPageViews() });
    }
  });

  // 4c. Hot News & Assignments Management
  app.post('/api/hot-news', async (req, res) => {
    const user = await getAuthUser(req);
    const pos = (user?.position || '').toLowerCase();
    const canManageNews = user?.role === 'TEACHER' || pos.includes('lớp trưởng') || pos.includes('lớp phó') || pos.includes('bí thư');
    if (!canManageNews) {
      return res.status(403).json({ error: 'Chỉ Giáo viên, Lớp trưởng, Lớp phó và Bí thư mới được đăng tin.' });
    }
    const { title, content, category, isHot, isPinned, deadline, subject, targetGroup } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: 'Tiêu đề và nội dung là bắt buộc.' });
    }
    try {
      const item = await db.addHotNews({
        title: title.trim(),
        content: content.trim(),
        category: category || 'ANNOUNCEMENT',
        isHot: isHot !== undefined ? isHot : true,
        isPinned: isPinned || false,
        authorName: user.fullName,
        authorRole: user.role,
        deadline: deadline?.trim() || undefined,
        subject: subject?.trim() || undefined,
        targetGroup: targetGroup || 'Tất cả',
        completedStudentIds: [],
      });
      await db.logAudit(user.id, user.fullName, user.role, 'ĐĂNG TIN MỚI', 'HOT_NEWS', `Đăng bản tin: ${item.title}`);
      return res.json({ success: true, hotNews: await db.getHotNews(), item });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Lỗi khi đăng tin mới.' });
    }
  });

  app.put('/api/hot-news/:id', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || (user.role !== 'TEACHER' && user.role !== 'OFFICER')) {
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa tin này.' });
    }
    const { id } = req.params;
    const { title, content, category, isHot, isPinned, deadline, subject, targetGroup } = req.body;
    try {
      const item = await db.updateHotNews(id, {
        title,
        content,
        category,
        isHot,
        isPinned,
        deadline,
        subject,
        targetGroup,
      });
      await db.logAudit(user.id, user.fullName, user.role, 'SỬA TIN MỚI', 'HOT_NEWS', `Sửa bản tin: ${item.title}`);
      return res.json({ success: true, hotNews: await db.getHotNews(), item });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Lỗi khi sửa tin.' });
    }
  });

  app.delete('/api/hot-news/:id', async (req, res) => {
    const user = await getAuthUser(req);
    const pos = (user?.position || '').toLowerCase();
    const canManageNews = user?.role === 'TEACHER' || pos.includes('lớp trưởng') || pos.includes('lớp phó') || pos.includes('bí thư');
    if (!canManageNews) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa tin này.' });
    }
    const { id } = req.params;
    await db.deleteHotNews(id);
    await db.logAudit(user.id, user.fullName, user.role, 'XÓA TIN MỚI', 'HOT_NEWS', `Xóa bản tin ID: ${id}`);
    return res.json({ success: true, hotNews: await db.getHotNews() });
  });

  app.post('/api/hot-news/:id/complete', async (req, res) => {
    const user = await getAuthUser(req);
    const { id } = req.params;
    const studentId = req.body.studentId || user?.studentId;
    if (!studentId) {
      return res.status(400).json({ error: 'Không xác định được học sinh.' });
    }
    try {
      const item = await db.toggleCompleteHotNews(id, studentId);
      return res.json({ success: true, hotNews: await db.getHotNews(), item });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Lỗi khi cập nhật trạng thái nhiệm vụ.' });
    }
  });

  // 4d. Multi-Class Management (Teacher Only)
  app.get('/api/classes', async (req, res) => {
    return res.json({ success: true, classes: await db.getClasses() });
  });

  app.post('/api/classes/add', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên mới có quyền thêm lớp mới.' });
    }
    const { className, grade, academicYear, schoolName, homeroomTeacher, slogan } = req.body;
    if (!className || !className.trim()) {
      return res.status(400).json({ error: 'Tên lớp là bắt buộc.' });
    }
    try {
      const newClass = await db.addClass({
        className: className.trim(),
        grade: grade?.trim() || '11',
        academicYear: academicYear?.trim() || '2025 - 2026',
        schoolName: schoolName?.trim() || user.fullName,
        homeroomTeacher: homeroomTeacher?.trim() || user.fullName,
        slogan: slogan?.trim() || 'Đoàn kết - Sáng tạo - Tự tin - Tỏa sáng',
      });
      await db.logAudit(user.id, user.fullName, user.role, 'THÊM LỚP MỚI', 'CLASS_MGMT', `Thêm lớp ${newClass.className}`);
      return res.json({ success: true, classes: await db.getClasses(), newClass });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Không thể thêm lớp mới.' });
    }
  });

  app.post('/api/classes/delete', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên mới có quyền xóa lớp học.' });
    }
    const { classId } = req.body;
    if (!classId) return res.status(400).json({ error: 'Thiếu mã lớp cần xóa.' });
    try {
      await db.deleteClass(classId);
      await db.logAudit(user.id, user.fullName, user.role, 'XÓA LỚP', 'CLASS_MGMT', `Xóa lớp ${classId}`);
      return res.json({ success: true, classes: await db.getClasses() });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Không thể xóa lớp.' });
    }
  });

  app.post('/api/classes/switch', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên mới có quyền chuyển lớp.' });
    }
    const { classId } = req.body;
    if (!classId) return res.status(400).json({ error: 'Thiếu mã lớp.' });
    try {
      const activeClass = await db.switchClass(classId);
      await db.logAudit(user.id, user.fullName, user.role, 'CHUYỂN LỚP', 'CLASS_MGMT', `Chuyển sang lớp ${activeClass.className}`);
      return res.json({ success: true, classInfo: await db.getRawData().classInfo, classes: await db.getClasses() });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Không thể chuyển lớp.' });
    }
  });

  // 4b. Teacher: Update Own Account (Teacher Only)
  app.post('/api/teacher/account/update', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { fullName, username, newPassword } = req.body;
    try {
      const result = await db.updateTeacherAccount(fullName, username, newPassword);
      await db.logAudit(
        user.id,
        fullName || user.fullName,
        user.role,
        'CẬP NHẬT TÀI KHOẢN GVCN',
        'TEACHER_ACCOUNT',
        `Giáo viên chủ nhiệm đã cập nhật thông tin tài khoản / mật khẩu.`
      );
      const raw = await db.getRawData();
      return res.json({
        success: true,
        message: 'Cập nhật tài khoản Giáo viên chủ nhiệm thành công!',
        classInfo: raw.classInfo,
        user: {
          id: result.teacherUser.id,
          username: result.teacherUser.username,
          role: result.teacherUser.role,
          fullName: result.teacherUser.fullName,
        },
        isTeacherCredentialsChanged: await db.isTeacherCredentialsChanged(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Không thể cập nhật tài khoản.' });
    }
  });

  // 5. Setup / Update Class Information (Teacher Only)
  app.post('/api/class/setup', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { schoolName, className, grade, academicYear, homeroomTeacher, slogan, groups, positions } = req.body;
    if (!className || !homeroomTeacher) {
      return res.status(400).json({ error: 'Tên lớp và tên Giáo viên chủ nhiệm là bắt buộc.' });
    }

    const raw = await db.getRawData();
    raw.classInfo = {
      ...raw.classInfo,
      schoolName: schoolName?.trim() || raw.classInfo.schoolName,
      className: className.trim(),
      grade: grade?.trim() || raw.classInfo.grade,
      academicYear: academicYear?.trim() || raw.classInfo.academicYear,
      homeroomTeacher: homeroomTeacher.trim(),
      slogan: slogan?.trim() || raw.classInfo.slogan,
      groups: Array.isArray(groups) && groups.length > 0 ? groups : raw.classInfo.groups,
      positions: Array.isArray(positions) && positions.length > 0 ? positions : (raw.classInfo.positions || DEFAULT_POSITIONS),
    };

    // Auto-update the teacher's user account name to match
    const teacherUser = raw.users.find(u => u.role === 'TEACHER');
    if (teacherUser) {
      teacherUser.fullName = homeroomTeacher.trim();
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT THÔNG TIN LỚP', 'CLASS_INFO', `Cập nhật thông tin lớp ${className}`);

    return res.json({ success: true, classInfo: raw.classInfo });
  });

  // 5b. Update Class Positions (Teacher Only)
  app.post('/api/class/positions', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { positions } = req.body;
    if (!Array.isArray(positions) || positions.length === 0) {
      return res.status(400).json({ error: 'Danh sách chức vụ không được để trống.' });
    }

    const raw = await db.getRawData();
    raw.classInfo.positions = positions.map((p: any) => String(p).trim()).filter(Boolean);
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT CHỨC VỤ', 'CLASS_INFO', 'Cập nhật danh sách chức vụ trong lớp');

    return res.json({ success: true, positions: raw.classInfo.positions });
  });

  // 6. Custom Banner Upload & Save (Teacher Only)
  app.post('/api/class/banner', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { customBannerUrl, bannerConfig } = req.body;
    const raw = await db.getRawData();
    raw.classInfo.customBannerUrl = customBannerUrl || undefined;
    if (bannerConfig) {
      raw.classInfo.bannerConfig = bannerConfig;
    }
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT BANNER', 'BANNER', customBannerUrl ? 'Cập nhật ảnh banner mới' : 'Khôi phục banner mặc định');

    return res.json({ success: true, classInfo: raw.classInfo });
  });

  // 7. Custom Monthly Theme (Teacher Only)
  app.post('/api/class/theme', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { month, customTitle, customMessage, competitionGoal, accentColor, bannerUrl, reset } = req.body;
    const raw = await db.getRawData();
    const idx = raw.themes.findIndex(t => t.month === Number(month));

    if (idx !== -1) {
      if (reset) {
        delete raw.themes[idx].customTitle;
        delete raw.themes[idx].customMessage;
        delete raw.themes[idx].competitionGoal;
        delete raw.themes[idx].accentColor;
        delete raw.themes[idx].bannerUrl;
      } else {
        if (customTitle !== undefined) raw.themes[idx].customTitle = customTitle;
        if (customMessage !== undefined) raw.themes[idx].customMessage = customMessage;
        if (competitionGoal !== undefined) raw.themes[idx].competitionGoal = competitionGoal;
        if (accentColor !== undefined) raw.themes[idx].accentColor = accentColor;
        if (bannerUrl !== undefined) raw.themes[idx].bannerUrl = bannerUrl;
      }
      await db.commit();
      await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT CHỦ ĐỀ THÁNG', 'THEME', `Chỉnh sửa chủ đề Tháng ${month}`);
      return res.json({ success: true, currentTheme: await db.getCurrentTheme(), allThemes: raw.themes });
    }
    return res.status(404).json({ error: 'Không tìm thấy tháng yêu cầu.' });
  });

  // 8. Public Permissions (Teacher Only)
  app.post('/api/class/public-permissions', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { permissions } = req.body;
    const raw = await db.getRawData();
    raw.publicPermissions = {
      ...raw.publicPermissions,
      ...permissions,
    };
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT QUYỀN XEM CÔNG KHAI', 'PERMISSIONS', 'Thay đổi cấu hình quyền xem của khách');

    return res.json({ success: true, publicPermissions: raw.publicPermissions });
  });

  // 9. Add / Edit / Delete Student (Teacher Only)
  app.post('/api/students/add', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { fullName, gender, birthDate, group, position, parentPhone, notes } = req.body;
    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ error: 'Họ và tên học sinh là bắt buộc.' });
    }

    const raw = await db.getRawData();
    const nextIndex = raw.students.length + 1;
    const studentCode = `HS${raw.classInfo.className}${String(nextIndex).padStart(2, '0')}`;
    const newStudentId = `st-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;

    const student: Student = {
      id: newStudentId,
      studentCode,
      fullName: fullName.trim(),
      gender: gender || 'Nam',
      birthDate: birthDate || undefined,
      group: group || raw.classInfo.groups[0] || 'Tổ 1',
      position: position?.trim() || 'Thành viên',
      parentPhone: parentPhone?.trim() || undefined,
      notes: notes?.trim() || undefined,
      hasAccount: false,
    };

    raw.students.push(student);

    // If assigned an officer position like Lớp trưởng or Tổ trưởng, seed default officer permission
    const posLower = student.position.toLowerCase();
    if (posLower.includes('lớp trưởng') || posLower.includes('lớp phó')) {
      raw.officerPermissions[student.id] = { studentId: student.id, canRecord: true, scope: 'ALL_MEMBERS' };
    } else if (posLower.includes('tổ trưởng') || posLower.includes('tổ phó')) {
      raw.officerPermissions[student.id] = { studentId: student.id, canRecord: true, scope: 'OWN_GROUP_MEMBERS' };
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'THÊM HỌC SINH', 'STUDENT', `Thêm học sinh ${student.fullName} (${student.position})`, student.id);

    return res.json({ success: true, student, students: await db.getComputedStudents() });
  });

  app.post('/api/students/edit', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { id, fullName, gender, birthDate, group, position, parentPhone, notes } = req.body;
    if (!id || !fullName) {
      return res.status(400).json({ error: 'Thiếu thông tin học sinh cần sửa.' });
    }

    const raw = await db.getRawData();
    const student = raw.students.find(s => s.id === id);
    if (!student) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh này.' });
    }

    student.fullName = fullName.trim();
    if (gender) student.gender = gender;
    if (birthDate !== undefined) student.birthDate = birthDate;
    if (group) student.group = group;
    if (position !== undefined) student.position = position.trim() || 'Thành viên';
    if (parentPhone !== undefined) student.parentPhone = parentPhone.trim();
    if (notes !== undefined) student.notes = notes.trim();

    // Also update linked user account if exists
    if (student.userId) {
      const userAcc = raw.users.find(u => u.id === student.userId);
      if (userAcc) {
        userAcc.fullName = student.fullName;
        userAcc.group = student.group;
        userAcc.position = student.position;
      }
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'SỬA HỌC SINH', 'STUDENT', `Sửa thông tin học sinh ${student.fullName}`, student.id);

    return res.json({ success: true, student, students: await db.getComputedStudents() });
  });

  app.post('/api/students/delete', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { id } = req.body;
    const raw = await db.getRawData();
    const studentIndex = raw.students.findIndex(s => s.id === id);
    if (studentIndex === -1) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
    }

    const student = raw.students[studentIndex];
    if (student.userId) {
      raw.users = raw.users.filter(u => u.id !== student.userId);
    }
    delete raw.officerPermissions[student.id];
    raw.students.splice(studentIndex, 1);

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'XÓA HỌC SINH', 'STUDENT', `Xóa học sinh ${student.fullName}`, id);

    return res.json({ success: true, students: await db.getComputedStudents() });
  });

  // 10. Batch Import Students (Teacher Only)
  app.post('/api/students/import', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { studentsList, replaceAll } = req.body;
    if (!Array.isArray(studentsList) || studentsList.length === 0) {
      return res.status(400).json({ error: 'Danh sách import không được rỗng.' });
    }

    const raw = await db.getRawData();

    if (replaceAll) {
      raw.students = [];
      // Keep only teacher user
      raw.users = raw.users.filter(u => u.role === 'TEACHER');
      raw.officerPermissions = {};
    }

    let addedCount = 0;
    studentsList.forEach((item: any, idx: number) => {
      const name = item.fullName || item['Họ và tên'] || item['Họ tên'] || item['Ho va ten'];
      if (!name || !String(name).trim()) return;

      const group = item.group || item['Tổ'] || item['To'] || 'Tổ 1';
      const position = item.position || item['Chức vụ'] || item['Chuc vu'] || 'Thành viên';
      const gender = item.gender || item['Giới tính'] || item['Gioi tinh'] || 'Nam';
      const birthDate = item.birthDate || item['Ngày sinh'] || item['Ngay sinh'];
      const parentPhone = item.parentPhone || item['SĐT phụ huynh'] || item['SDT'];
      const notes = item.notes || item['Ghi chú'] || item['Ghi chu'];
      const studentCode = item.studentCode || item['Mã học sinh'] || `HS${raw.classInfo.className}${String(raw.students.length + 1).padStart(2, '0')}`;

      const newId = `st-imp-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`;

      // Normalize position
      let normalizedPos = String(position).trim();
      const posLower = normalizedPos.toLowerCase();
      if (!normalizedPos || posLower === 'thành viên' || posLower === 'học sinh' || posLower === 'hs' || posLower === 'member') {
        normalizedPos = 'Thành viên';
      }

      const newStudent: Student = {
        id: newId,
        studentCode: String(studentCode).trim(),
        fullName: String(name).trim(),
        gender: gender === 'Nữ' || gender === 'Nu' || gender === 'Female' ? 'Nữ' : 'Nam',
        birthDate: birthDate ? String(birthDate).trim() : undefined,
        group: String(group).trim(),
        position: normalizedPos,
        parentPhone: parentPhone ? String(parentPhone).trim() : undefined,
        notes: notes ? String(notes).trim() : undefined,
        hasAccount: false,
      };

      raw.students.push(newStudent);

      // Add officer permission candidate if position is officer
      if (normalizedPos !== 'Thành viên') {
        if (posLower.includes('lớp trưởng') || posLower.includes('lớp phó')) {
          raw.officerPermissions[newId] = { studentId: newId, canRecord: true, scope: 'ALL_MEMBERS' };
        } else if (posLower.includes('tổ trưởng') || posLower.includes('tổ phó')) {
          raw.officerPermissions[newId] = { studentId: newId, canRecord: true, scope: 'OWN_GROUP_MEMBERS' };
        }
      }

      addedCount++;
    });

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'IMPORT HỌC SINH', 'IMPORT', `Import thành công ${addedCount} học sinh từ file Excel/CSV`);

    return res.json({ success: true, addedCount, students: await db.getComputedStudents() });
  });

  // 11. Create / Reset / Toggle Student Account (Teacher Only)
  app.post('/api/students/account/create', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { studentId, username, password } = req.body;
    if (!studentId || !username || !password) {
      return res.status(400).json({ error: 'Vui lòng điền đầy đủ tên đăng nhập và mật khẩu.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    const raw = await db.getRawData();
    const student = raw.students.find(s => s.id === studentId);
    if (!student) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const existingUser = raw.users.find(u => u.username.toLowerCase() === cleanUsername);
    if (existingUser && existingUser.studentId !== studentId) {
      return res.status(400).json({ error: 'Tên đăng nhập này đã tồn tại trong hệ thống. Vui lòng chọn tên khác.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    // Determine Role: Officer if has Officer permissions and non-member position, else MEMBER
    const isOfficer = student.position !== 'Thành viên' && raw.officerPermissions[student.id]?.canRecord;
    const role: UserRole = isOfficer ? 'OFFICER' : 'MEMBER';

    let userRecordId = student.userId;
    if (!userRecordId) {
      userRecordId = `usr-st-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      raw.users.push({
        id: userRecordId,
        username: cleanUsername,
        passwordHash,
        role,
        fullName: student.fullName,
        studentId: student.id,
        group: student.group,
        position: student.position,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
    } else {
      const u = raw.users.find(x => x.id === userRecordId);
      if (u) {
        u.username = cleanUsername;
        u.passwordHash = passwordHash;
        u.role = role;
        u.isActive = true;
      }
    }

    student.hasAccount = true;
    student.userId = userRecordId;
    student.username = cleanUsername;
    student.isAccountActive = true;

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'TẠO TÀI KHOẢN HỌC SINH', 'ACCOUNT', `Tạo/Cập nhật tài khoản cho ${student.fullName} (User: ${cleanUsername})`, student.id);

    return res.json({ success: true, student, students: await db.getComputedStudents() });
  });

  app.post('/api/students/account/reset-password', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { studentId, newPassword } = req.body;
    if (!studentId) {
      return res.status(400).json({ error: 'Thiếu mã học sinh cần đổi mật khẩu.' });
    }
    if (!newPassword || newPassword.trim().length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }

    const raw = await db.getRawData();
    const student = raw.students.find(s => s.id === studentId);
    if (!student) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh trong danh sách lớp.' });
    }

    let userAcc = student.userId ? raw.users.find(u => u.id === student.userId) : undefined;
    if (!userAcc && student.username) {
      userAcc = raw.users.find(u => u.username.toLowerCase() === student.username!.toLowerCase());
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPassword.trim(), salt);

    if (!userAcc) {
      // Auto-create user account if not exists
      const cleanUsername = (student.username || student.fullName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '') + (student.studentCode ? '_' + student.studentCode.toLowerCase() : '')).replace(/[^a-z0-9_]/g, '');
      const userRecordId = `usr-st-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      const isOfficer = student.position !== 'Thành viên' && raw.officerPermissions[student.id]?.canRecord;
      const role: UserRole = isOfficer ? 'OFFICER' : 'MEMBER';
      userAcc = {
        id: userRecordId,
        username: cleanUsername,
        passwordHash,
        role,
        fullName: student.fullName,
        studentId: student.id,
        group: student.group,
        position: student.position,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      raw.users.push(userAcc);
      student.hasAccount = true;
      student.userId = userRecordId;
      student.username = cleanUsername;
      student.isAccountActive = true;
    } else {
      userAcc.passwordHash = passwordHash;
      userAcc.isActive = true;
      student.hasAccount = true;
      student.userId = userAcc.id;
      student.username = userAcc.username;
      student.isAccountActive = true;
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'RESET MẬT KHẨU', 'ACCOUNT', `Đổi mật khẩu tài khoản học sinh ${student.fullName} (User: ${userAcc.username})`, student.id);

    return res.json({ success: true, message: `Đã đổi mật khẩu thành công cho ${student.fullName}!`, students: await db.getComputedStudents() });
  });

  // Batch Create / Reset All Student Accounts (Teacher Only)
  app.post('/api/students/account/batch-create', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { defaultPassword = '123456', resetExisting = false } = req.body;
    if (defaultPassword.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mặc định phải có ít nhất 6 ký tự.' });
    }

    const raw = await db.getRawData();
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(defaultPassword, salt);
    let count = 0;

    raw.students.forEach((st, idx) => {
      let userAcc = st.userId ? raw.users.find(u => u.id === st.userId) : undefined;
      if (!userAcc && st.username) {
        userAcc = raw.users.find(u => u.username.toLowerCase() === st.username!.toLowerCase());
      }

      if (!userAcc) {
        const cleanName = st.fullName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
        let cleanUsername = cleanName;
        // Check uniqueness
        if (raw.users.some(u => u.username === cleanUsername)) {
          cleanUsername = `${cleanName}_${st.studentCode ? st.studentCode.toLowerCase() : idx + 1}`;
        }
        const userRecordId = `usr-st-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`;
        const isOfficer = st.position !== 'Thành viên' && raw.officerPermissions[st.id]?.canRecord;
        const role: UserRole = isOfficer ? 'OFFICER' : 'MEMBER';
        
        userAcc = {
          id: userRecordId,
          username: cleanUsername,
          passwordHash,
          role,
          fullName: st.fullName,
          studentId: st.id,
          group: st.group,
          position: st.position,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        raw.users.push(userAcc);
        st.hasAccount = true;
        st.userId = userRecordId;
        st.username = cleanUsername;
        st.isAccountActive = true;
        count++;
      } else if (resetExisting) {
        userAcc.passwordHash = passwordHash;
        userAcc.isActive = true;
        st.isAccountActive = true;
        count++;
      }
    });

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẤP TÀI KHOẢN HÀNG LOẠT', 'ACCOUNT', `Đã cấp/khởi tạo tài khoản cho ${count} học sinh với mật khẩu "${defaultPassword}"`);

    return res.json({ success: true, count, message: `Đã cấp tài khoản thành công cho ${count} học sinh!`, students: await db.getComputedStudents() });
  });

  app.post('/api/students/account/toggle-status', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { studentId } = req.body;
    const raw = await db.getRawData();
    const student = raw.students.find(s => s.id === studentId);
    if (!student || !student.userId) {
      return res.status(404).json({ error: 'Học sinh chưa có tài khoản.' });
    }

    const userAcc = raw.users.find(u => u.id === student.userId);
    if (userAcc) {
      userAcc.isActive = !userAcc.isActive;
      student.isAccountActive = userAcc.isActive;
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'ĐỔI TRẠNG THÁI TÀI KHOẢN', 'ACCOUNT', `${userAcc?.isActive ? 'Kích hoạt' : 'Vô hiệu hóa'} tài khoản học sinh ${student.fullName}`, student.id);

    return res.json({ success: true, isAccountActive: userAcc?.isActive, students: await db.getComputedStudents() });
  });

  // 12. Officer Permissions Update (Teacher Only)
  app.post('/api/officers/permissions', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { studentId, canRecord, scope, selectedGroups, selectedMemberIds } = req.body;
    if (!studentId) {
      return res.status(400).json({ error: 'Thiếu studentId.' });
    }

    const raw = await db.getRawData();
    const student = raw.students.find(s => s.id === studentId);
    if (!student) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
    }

    raw.officerPermissions[studentId] = {
      studentId,
      canRecord: Boolean(canRecord),
      scope: scope || 'ALL_MEMBERS',
      selectedGroups: Array.isArray(selectedGroups) ? selectedGroups : [],
      selectedMemberIds: Array.isArray(selectedMemberIds) ? selectedMemberIds : [],
    };

    // If student has a user account, update role to OFFICER if canRecord=true, else MEMBER
    if (student.userId) {
      const userAcc = raw.users.find(u => u.id === student.userId);
      if (userAcc) {
        userAcc.role = canRecord ? 'OFFICER' : 'MEMBER';
      }
    }

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'PHÂN QUYỀN BAN CÁN SỰ', 'PERMISSIONS', `Phân quyền ghi nhận cho ${student.fullName} (Scope: ${scope}, CanRecord: ${canRecord})`, studentId);

    return res.json({ success: true, permissions: raw.officerPermissions });
  });

  // 13. Criteria Management (Teacher Only)
  app.post('/api/criteria/add', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { name, type, points, category } = req.body;
    if (!name || points === undefined || !type) {
      return res.status(400).json({ error: 'Vui lòng nhập tên tiêu chí, loại và điểm số.' });
    }

    const raw = await db.getRawData();
    const newCriterion: Criterion = {
      id: `crit-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: name.trim(),
      type: type === 'REMINDER' ? 'REMINDER' : 'PRAISE',
      points: type === 'REMINDER' ? -Math.abs(Number(points)) : Math.abs(Number(points)),
      category: category?.trim() || (type === 'REMINDER' ? 'Nhắc nhở' : 'Tuyên dương'),
      isActive: true,
      order: raw.criteria.length + 1,
    };

    raw.criteria.push(newCriterion);
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'THÊM TIÊU CHÍ', 'CRITERIA', `Thêm tiêu chí "${newCriterion.name}" (${newCriterion.points > 0 ? '+' : ''}${newCriterion.points} điểm)`, newCriterion.id);

    return res.json({ success: true, criteria: raw.criteria });
  });

  app.post('/api/criteria/update', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { id, name, type, points, category, isActive } = req.body;
    const raw = await db.getRawData();
    const crit = raw.criteria.find(c => c.id === id);
    if (!crit) {
      return res.status(404).json({ error: 'Không tìm thấy tiêu chí.' });
    }

    if (name) crit.name = name.trim();
    if (type) crit.type = type;
    if (points !== undefined) {
      crit.points = crit.type === 'REMINDER' ? -Math.abs(Number(points)) : Math.abs(Number(points));
    }
    if (category !== undefined) crit.category = category.trim();
    if (isActive !== undefined) crit.isActive = Boolean(isActive);

    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'CẬP NHẬT TIÊU CHÍ', 'CRITERIA', `Cập nhật tiêu chí "${crit.name}" (${crit.points > 0 ? '+' : ''}${crit.points} điểm)`, id);

    return res.json({ success: true, criteria: raw.criteria });
  });

  app.post('/api/criteria/delete', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { id } = req.body;
    const raw = await db.getRawData();
    const idx = raw.criteria.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Không tìm thấy tiêu chí.' });
    }
    const removed = raw.criteria.splice(idx, 1)[0];
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'XÓA TIÊU CHÍ', 'CRITERIA', `Xóa tiêu chí "${removed.name}"`, id);

    return res.json({ success: true, criteria: raw.criteria });
  });

  app.post('/api/criteria/reset-defaults', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const raw = await db.getRawData();
    raw.criteria = JSON.parse(JSON.stringify(DEFAULT_CRITERIA));
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'KHÔI PHỤC TIÊU CHÍ MẶC ĐỊNH', 'CRITERIA', 'Khôi phục 12 tiêu chí tuyên dương và 10 tiêu chí nhắc nhở mặc định');

    return res.json({ success: true, criteria: raw.criteria });
  });

  // 14. Activity Recording (Teacher or Officer)
  app.post('/api/activities/record', async (req, res) => {
    const user = await getAuthUser(req);
    const raw = await db.getRawData();
    
    let hasOfficerPerm = false;
    if (user && user.studentId) {
      if (!raw.officerPermissions[user.studentId]) {
        const posLower = (user.position || '').toLowerCase();
        const isOfficerPos = posLower !== 'thành viên' && posLower !== 'học sinh' && posLower !== 'member' && posLower !== '';
        if (isOfficerPos) hasOfficerPerm = true;
      } else {
        hasOfficerPerm = raw.officerPermissions[user.studentId].canRecord;
      }
    }
    
    const isTeacher = user?.role === 'TEACHER';
    const isOfficerMode = user?.role === 'OFFICER' || hasOfficerPerm;

    if (!user || (!isTeacher && !isOfficerMode)) {
      return res.status(403).json({ error: 'Bạn không có quyền ghi nhận thi đua.' });
    }

    const { studentId, criterionId, note } = req.body;
    if (!studentId || !criterionId) {
      return res.status(400).json({ error: 'Vui lòng chọn học sinh và tiêu chí.' });
    }

    const targetStudent = raw.students.find(s => s.id === studentId);
    if (!targetStudent) {
      return res.status(404).json({ error: 'Không tìm thấy học sinh được chọn.' });
    }

    const criterion = raw.criteria.find(c => c.id === criterionId && c.isActive);
    if (!criterion) {
      return res.status(400).json({ error: 'Tiêu chí này không hợp lệ hoặc đã bị vô hiệu hóa.' });
    }

    // Strict Officer Permission Checks
    if (isOfficerMode && !isTeacher) {
      if (!user.studentId) {
        return res.status(403).json({ error: 'Tài khoản cán sự chưa được liên kết với hồ sơ học sinh.' });
      }

      if (!raw.officerPermissions[user.studentId]) {
        const posLower = (user.position || '').toLowerCase();
        const isAllScope = posLower.includes('lớp trưởng') || posLower.includes('bí thư');
        raw.officerPermissions[user.studentId] = {
          studentId: user.studentId,
          canRecord: true,
          scope: isAllScope ? 'ALL_MEMBERS' : 'OWN_GROUP_MEMBERS',
        };
        await db.commit();
      }

      const perm = raw.officerPermissions[user.studentId];
      if (!perm || !perm.canRecord) {
        return res.status(403).json({ error: 'Bạn chưa được Giáo viên chủ nhiệm cấp quyền ghi nhận.' });
      }

      if (perm.scope === 'NONE') {
        return res.status(403).json({ error: 'Quyền ghi nhận của bạn hiện đang bị tạm khóa.' });
      }

      // 1. Officer cannot record self
      if (user.studentId === studentId) {
        return res.status(403).json({ error: 'Ban cán sự không được tự ghi nhận điểm cho chính mình.' });
      }

      // 2. Officer cannot record other officers or teachers UNLESS they have ALL_MEMBERS scope
      if (perm.scope !== 'ALL_MEMBERS') {
        const targetPos = (targetStudent.position || 'Thành viên').toLowerCase();
        const isTargetOfficer = targetPos !== 'thành viên' && targetPos !== 'học sinh' && targetPos !== 'member' && targetPos !== '';
        if (isTargetOfficer) {
          return res.status(403).json({ error: 'Ban cán sự chỉ được ghi nhận cho các thành viên thông thường trong tổ.' });
        }
      }

      // 3. Officer permission & scope check
      const userGroup = user.group || raw.students.find(s => s.id === user.studentId)?.group;
      if (perm.scope === 'OWN_GROUP_MEMBERS' && userGroup && targetStudent.group !== userGroup) {
        return res.status(403).json({ error: `Bạn chỉ có quyền ghi nhận học sinh thuộc ${userGroup}.` });
      }
      if (perm.scope === 'SELECTED_GROUPS' && (!perm.selectedGroups || !perm.selectedGroups.includes(targetStudent.group))) {
        return res.status(403).json({ error: `Học sinh này không thuộc các tổ bạn được phân công ghi nhận.` });
      }
      if (perm.scope === 'SELECTED_MEMBERS' && (!perm.selectedMemberIds || !perm.selectedMemberIds.includes(studentId))) {
        return res.status(403).json({ error: `Học sinh này không nằm trong danh sách được phân công ghi nhận của bạn.` });
      }
    }

    const now = new Date();
    const vnNow = getVNDate(now);
    const currentWeek = getWeekNumber(vnNow);
    const currentMonth = vnNow.getMonth() + 1;
    const currentYear = vnNow.getFullYear();

    // Teacher records are APPROVED immediately; Officer records are PENDING
    // removed isTeacher redeclaration
    const status = isTeacher ? 'APPROVED' : 'PENDING';

    const newActivity: ActivityRecord = {
      id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      studentId: targetStudent.id,
      studentName: targetStudent.fullName,
      studentGroup: targetStudent.group,
      criterionId: criterion.id,
      criterionName: criterion.name,
      activityType: criterion.type,
      points: criterion.points,
      note: note?.trim() || undefined,
      reportedByUserId: user.id,
      reportedByName: user.fullName,
      reportedByRole: user.role,
      reportedByPosition: user.position || (isTeacher ? 'GVCN' : 'Cán sự'),
      createdAt: now.toISOString(),
      status,
      reviewedByUserId: isTeacher ? user.id : undefined,
      reviewedByName: isTeacher ? user.fullName : undefined,
      reviewedAt: isTeacher ? now.toISOString() : undefined,
      weekNumber: currentWeek,
      monthNumber: currentMonth,
      year: currentYear,
    };

    raw.activities.unshift(newActivity);
    await db.commit();

    await db.logAudit(
      user.id,
      user.fullName,
      user.role,
      'GHI NHẬN THI ĐUA',
      'ACTIVITY',
      `Ghi nhận "${criterion.name}" (${criterion.points > 0 ? '+' : ''}${criterion.points}) cho ${targetStudent.fullName} [Trạng thái: ${status}]`,
      newActivity.id
    );

    return res.json({
      success: true,
      activity: newActivity,
      students: await db.getComputedStudents(),
      status,
      message: isTeacher
        ? `Đã ghi nhận và cộng điểm thành công cho ${targetStudent.fullName}.`
        : `Ghi nhận đã được gửi thành công và đang chờ Giáo viên duyệt.`,
    });
  });

  // 15. Approve / Reject Activity (Teacher Only)
  app.post('/api/activities/approve', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền duyệt ghi nhận.' });
    }
    const { activityId, isApproved } = req.body;
    const raw = await db.getRawData();
    const act = raw.activities.find(a => a.id === activityId);
    if (!act) {
      return res.status(404).json({ error: 'Không tìm thấy ghi nhận này.' });
    }

    act.status = isApproved ? 'APPROVED' : 'REJECTED';
    act.reviewedByUserId = user.id;
    act.reviewedByName = user.fullName;
    act.reviewedAt = new Date().toISOString();

    await db.commit();
    await db.logAudit(
      user.id,
      user.fullName,
      user.role,
      isApproved ? 'DUYỆT GHI NHẬN' : 'TỪ CHỐI GHI NHẬN',
      'ACTIVITY',
      `${isApproved ? 'Duyệt' : 'Từ chối'} ghi nhận "${act.criterionName}" của học sinh ${act.studentName} do ${act.reportedByName} báo cáo`,
      act.id
    );

    return res.json({
      success: true,
      activity: act,
      students: await db.getComputedStudents(),
      pendingActivities: raw.activities.filter(a => a.status === 'PENDING'),
    });
  });

  // Delete Activity (Teacher Only)
  app.post('/api/activities/delete', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    const { activityId } = req.body;
    const raw = await db.getRawData();
    const idx = raw.activities.findIndex(a => a.id === activityId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Không tìm thấy ghi nhận.' });
    }
    const removed = raw.activities[idx];
    removed.status = 'DELETED';
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'XÓA GHI NHẬN', 'ACTIVITY', `Xóa ghi nhận "${removed.criterionName}" của học sinh ${removed.studentName}`, activityId);

    return res.json({ success: true, students: await db.getComputedStudents() });
  });

  // 16. Audit Logs (Teacher Only)
  app.get('/api/audit-logs', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Bạn không có quyền xem nhật ký hệ thống.' });
    }
    const raw = await db.getRawData();
    return res.json({ logs: raw.auditLogs });
  });

  // 17. AI Homeroom Assistant (Teacher Only)
  app.post('/api/ai/analyze', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền sử dụng Trợ lý AI.' });
    }
    const { actionType, customPrompt } = req.body;
    try {
      const result = await generateAiPedagogyAnalysis(actionType || 'WEEKLY_ANALYSIS', customPrompt);
      await db.logAudit(user.id, user.fullName, user.role, 'SỬ DỤNG TRỢ LÝ AI', 'AI_ASSISTANT', `Yêu cầu phân tích: ${result.title}`);
      return res.json(result);
    } catch (err: any) {
      console.error('Error generating AI analysis:', err);
      return res.status(500).json({ error: 'Không thể kết nối với mô hình AI. Vui lòng thử lại sau.' });
    }
  });

  // 18. Database Backup & Multi-Device Sync (Teacher Only)
  
  // 19. Class Fund
  app.post('/api/funds/add', async (req, res) => {
    const user = await getAuthUser(req);
    const isTreasurer = user && (user.position || '').toLowerCase().includes('thủ quỹ');
    if (!user || (user.role !== 'TEACHER' && !isTreasurer)) {
      return res.status(403).json({ error: 'Bạn không có quyền quản lý quỹ lớp.' });
    }
    const { type, amount, reason, date } = req.body;
    if (!type || !amount || !reason || !date) {
      return res.status(400).json({ error: 'Vui lòng điền đủ thông tin.' });
    }
    db.addFundTransaction({ type, amount: Number(amount), reason, date }, user);
    await db.logAudit(user.id, user.fullName, user.role, 'THÊM THU CHI', 'FUND', 'Thêm giao dịch quỹ: ' + type + ' ' + amount);
    const raw = await db.getRawData();
    return res.json({ success: true, fundTransactions: raw.fundTransactions });
  });

  app.post('/api/funds/delete', async (req, res) => {
    const user = await getAuthUser(req);
    const isTreasurer = user && (user.position || '').toLowerCase().includes('thủ quỹ');
    if (!user || (user.role !== 'TEACHER' && !isTreasurer)) {
      return res.status(403).json({ error: 'Bạn không có quyền quản lý quỹ lớp.' });
    }
    const { txnId } = req.body;
    db.deleteFundTransaction(txnId);
    await db.logAudit(user.id, user.fullName, user.role, 'XÓA THU CHI', 'FUND', 'Xóa giao dịch quỹ: ' + txnId);
    const raw = await db.getRawData();
    return res.json({ success: true, fundTransactions: raw.fundTransactions });
  });

  app.get('/api/database/backup', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền sao lưu cơ sở dữ liệu.' });
    }
    const raw = await db.getRawData();
    await db.logAudit(user.id, user.fullName, user.role, 'SAO LƯU DỮ LIỆU', 'DATABASE', 'Xuất bản sao lưu cơ sở dữ liệu lớp học');
    
    // Omit sensitive password hashes from export, provide clean backup
    const sanitizedUsers = raw.users.map(u => ({
      id: u.id,
      username: u.username,
      role: u.role,
      fullName: u.fullName,
      studentId: u.studentId,
      group: u.group,
      position: u.position,
      isActive: u.isActive,
      createdAt: u.createdAt,
    }));

    return res.json({
      exportDate: new Date().toISOString(),
      version: raw.version || 1,
      classInfo: raw.classInfo,
      students: raw.students,
      criteria: raw.criteria,
      activities: raw.activities,
      officerPermissions: raw.officerPermissions,
      publicPermissions: raw.publicPermissions,
      themes: raw.themes,
      users: sanitizedUsers,
      totalStudents: raw.students.length,
      totalActivities: raw.activities.length,
    });
  });

  app.post('/api/database/restore', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền khôi phục dữ liệu.' });
    }
    const { backupData } = req.body;
    if (!backupData || !backupData.classInfo || !Array.isArray(backupData.students)) {
      return res.status(400).json({ error: 'Dữ liệu sao lưu không hợp lệ hoặc bị lỗi cấu trúc.' });
    }

    try {
      const raw = await db.getRawData();
      if (backupData.classInfo) raw.classInfo = backupData.classInfo;
      if (Array.isArray(backupData.students)) raw.students = backupData.students;
      if (Array.isArray(backupData.criteria)) raw.criteria = backupData.criteria;
      if (Array.isArray(backupData.activities)) raw.activities = backupData.activities;
      if (backupData.officerPermissions) raw.officerPermissions = backupData.officerPermissions;
      if (backupData.publicPermissions) raw.publicPermissions = backupData.publicPermissions;
      if (Array.isArray(backupData.themes)) raw.themes = backupData.themes;

      await db.commit();
      await db.logAudit(user.id, user.fullName, user.role, 'KHÔI PHỤC DỮ LIỆU', 'DATABASE', `Đã khôi phục cơ sở dữ liệu (${backupData.students.length} học sinh, ${backupData.activities?.length || 0} ghi nhận)`);

      return res.json({
        success: true,
        message: 'Khôi phục cơ sở dữ liệu thành công!',
        students: await db.getComputedStudents(),
      });
    } catch (err: any) {
      console.error('Error restoring database:', err);
      return res.status(500).json({ error: 'Không thể khôi phục dữ liệu: ' + err.message });
    }
  });

  // 19. Create New School Year / Archive Previous Class (Teacher Only)
  app.post('/api/class/new-school-year', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền tạo năm học mới.' });
    }
    const {
      newClassName,
      newAcademicYear,
      newGrade,
      newSchoolName,
      copyCriteria,
      copyTheme,
      copyBanner,
      copyPositions,
      copyPermissions,
    } = req.body;

    if (!newClassName || !newAcademicYear) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Tên lớp và Năm học mới.' });
    }

    try {
      const result = db.archiveCurrentClassAndCreateNewYear({
        newClassName,
        newAcademicYear,
        newGrade,
        newSchoolName,
        copyCriteria: copyCriteria ?? true,
        copyTheme: copyTheme ?? true,
        copyBanner: copyBanner ?? true,
        copyPositions: copyPositions ?? true,
        copyPermissions: copyPermissions ?? true,
        teacherUser: user,
      });

      return res.json({
        success: true,
        message: `Đã lưu trữ năm học cũ và khởi tạo năm học mới ${result.newClass.academicYear} - Lớp ${result.newClass.className} thành công!`,
        newClass: result.newClass,
        archivedClass: result.archivedClass,
        classes: await db.getClasses(),
        classInfo: await db.getRawData().classInfo,
        students: await db.getComputedStudents(),
      });
    } catch (err: any) {
      console.error('Error creating new school year:', err);
      return res.status(500).json({ error: err.message || 'Lỗi khi tạo năm học mới' });
    }
  });

  // 20. Hard Reset with Password Confirmation (Teacher Only)
  app.post('/api/system/hard-reset', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền thực hiện xóa dữ liệu vĩnh viễn.' });
    }
    const { password, confirmationPhrase } = req.body;
    if (confirmationPhrase !== 'XÓA VĨNH VIỄN') {
      return res.status(400).json({ error: 'Cụm từ xác nhận không chính xác. Thầy/Cô vui lòng nhập đúng "XÓA VĨNH VIỄN".' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu tài khoản GVCN để xác thực bảo mật.' });
    }

    try {
      const result = db.secureHardReset(user, password);
      return res.json({
        success: true,
        message: 'Đã xóa dữ liệu thành công! Bản sao lưu khẩn cấp trước khi xóa đã được tạo tự động.',
        backupSnapshot: result.backupSnapshot,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Lỗi khi thực hiện xóa dữ liệu' });
    }
  });

  app.post('/api/system/reset', async (req, res) => {
    const user = await getAuthUser(req);
    if (!user || user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Chỉ Giáo viên chủ nhiệm mới có quyền reset dữ liệu.' });
    }
    const raw = await db.getRawData();
    raw.students = [];
    raw.activities = [];
    raw.hotNews = [];
    raw.pageViews = 0;
    raw.officerPermissions = {};
    raw.publicPermissions = { showStudentList: true, showPositions: true, showCompetitions: true, showTopPodium: true, showPraiseBoard: true, showBasicStats: true, showDetailedTimeline: true, showPersonalReminders: false };
    // Keep only teacher accounts, remove all student accounts
    raw.users = raw.users.filter(u => u.role === 'TEACHER');
    // Keep criteria and themes to avoid redefining
    // Keep classes to allow creating a new active class
    
    await db.commit();
    await db.logAudit(user.id, user.fullName, user.role, 'RESET HỆ THỐNG', 'DATABASE', 'Khởi tạo lại ứng dụng cho năm học mới');
    
    return res.json({ success: true, message: 'Đã reset toàn bộ dữ liệu thành công!' });
  });

  app.get('/api/database/status', async (req, res) => {
    const raw = await db.getRawData();
    return res.json({
      status: 'ONLINE',
      engine: 'Cloud Persistent Database & Firestore Integration',
      serverTime: new Date().toISOString(),
      studentCount: raw.students.length,
      activityCount: raw.activities.length,
      pendingCount: raw.activities.filter(a => a.status === 'PENDING').length,
      lastModified: new Date().toISOString(),
    });
  });

  // ==========================================
  // VITE / STATIC SERVING
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', async (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  
  try {
    await db.loadFromFirestore();
    db.subscribeToSync();
  } catch (e) {
    console.error('Failed to load from Firestore on boot', e);
  }
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
