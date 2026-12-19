const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createAuditLog } = require('../utils/notifications');
const { mapProject } = require('../utils/mappers');

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  idNumber: true,
  phone: true,
  status: true,
  avatarColor: true,
  expertise: true,
  capacity: true,
  preferences: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
};

async function listUsers(req, res, next) {
  try {
    const { role, status, department, search } = req.query;
    const where = {};

    if (role) where.role = role;
    if (status) where.status = status;
    if (department) where.department = department;
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { idNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      select: USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    return success(res, users);
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      role,
      department = '',
      idNumber = '',
      phone = '',
      avatarColor = '#1d4ed8',
      expertise = [],
      capacity = null,
    } = req.body;

    if (!name || !String(name).trim()) {
      return error(res, 'Name is required.', 'VALIDATION_ERROR');
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return error(res, 'Enter a valid email address.', 'INVALID_EMAIL');
    }

    const allowedRoles = ['student', 'advisor', 'examiner', 'admin'];
    if (!allowedRoles.includes(role)) {
      return error(res, 'Choose a supported role; System Administrator accounts cannot be added.', 'RESERVED_ROLE');
    }

    const rawPassword = password || 'Temp@1234';
    if (String(rawPassword).length < 6) {
      return error(res, 'Password must be at least 6 characters.', 'WEAK_PASSWORD');
    }

    const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      return error(res, 'Email already exists.', 'DUPLICATE_EMAIL', 409);
    }

    const trimmedIdNumber = String(idNumber || '').trim();
    if (trimmedIdNumber) {
      const existingId = await prisma.user.findFirst({ where: { idNumber: trimmedIdNumber } });
      if (existingId) {
        return error(res, 'Institutional ID already exists.', 'DUPLICATE_ID', 409);
      }
    }

    let parsedCapacity = null;
    if (role === 'advisor' && capacity !== '' && capacity !== null && capacity !== undefined) {
      parsedCapacity = Number(capacity);
      if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
        return error(res, 'Advisor capacity must be a positive whole number.', 'VALIDATION_ERROR');
      }
    }

    const normalizedExpertise = Array.isArray(expertise)
      ? expertise.map((e) => String(e).trim()).filter(Boolean)
      : String(expertise || '').split(';').map((e) => e.trim()).filter(Boolean);

    const hashedPassword = await bcrypt.hash(rawPassword, 12);

    const created = await prisma.user.create({
      data: {
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role,
        department: String(department || '').trim(),
        idNumber: trimmedIdNumber,
        phone: String(phone || '').trim(),
        status: 'Active',
        avatarColor: avatarColor || '#1d4ed8',
        expertise: normalizedExpertise,
        capacity: role === 'advisor' ? parsedCapacity : null,
      },
      select: USER_SELECT,
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'User',
      created.id,
      'CREATE',
      `Created ${role} account for ${created.name}`,
      null,
      { name: created.name, email: created.email, role: created.role, department: created.department },
    );

    return success(res, created, 201);
  } catch (err) {
    next(err);
  }
}

async function getUser(req, res, next) {
  try {
    const { id } = req.params;
    const isAdmin = ['admin', 'sysadmin'].includes(req.user.role);
    if (req.user.id !== id && !isAdmin) {
      return error(res, "You don't have permission to view this user.", 'FORBIDDEN', 403);
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });
    if (!user) return notFound(res, 'User not found.');

    return success(res, user);
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const isSelf = req.user.id === id;
    const isAdmin = ['admin', 'sysadmin'].includes(req.user.role);
    const isSysadmin = req.user.role === 'sysadmin';

    if (!isSelf && !isAdmin) {
      return error(res, "You don't have permission to update this user.", 'FORBIDDEN', 403);
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return notFound(res, 'User not found.');

    const {
      name,
      email,
      phone,
      department,
      idNumber,
      avatarColor,
      expertise,
      capacity,
      preferences,
      role,
      status,
      password,
    } = req.body;

    // Role and status changes require admin/sysadmin
    if (role !== undefined && role !== existing.role) {
      if (!isAdmin) {
        return error(res, 'Only administrators can change user roles.', 'FORBIDDEN', 403);
      }
      if (role === 'sysadmin' || existing.role === 'sysadmin') {
        return error(res, 'The System Administrator role is reserved.', 'RESERVED_ROLE');
      }
    }

    if (status !== undefined && status !== existing.status) {
      if (!isAdmin) {
        return error(res, 'Only administrators can change user status.', 'FORBIDDEN', 403);
      }
      if (existing.status === 'Deleted') {
        return error(res, 'Deleted accounts cannot be modified.', 'ACCOUNT_DELETED');
      }
      if (id === req.user.id && status === 'Inactive') {
        return error(res, 'You cannot deactivate your own account.', 'SELF_DEACTIVATION');
      }
    }

    if (password !== undefined && !isSelf && !isSysadmin) {
      return error(res, 'You cannot change another user\'s password.', 'FORBIDDEN', 403);
    }

    const updates = {};
    if (name !== undefined) {
      if (!String(name).trim()) return error(res, 'Name cannot be empty.', 'VALIDATION_ERROR');
      updates.name = String(name).trim();
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return error(res, 'Enter a valid email address.', 'INVALID_EMAIL');
      }
      const dup = await prisma.user.findFirst({ where: { email: normalizedEmail, id: { not: id } } });
      if (dup) return error(res, 'An account with this email already exists.', 'DUPLICATE_EMAIL', 409);
      updates.email = normalizedEmail;
    }

    if (idNumber !== undefined) {
      const trimmedId = String(idNumber || '').trim();
      if (trimmedId) {
        const dupId = await prisma.user.findFirst({ where: { idNumber: trimmedId, id: { not: id } } });
        if (dupId) return error(res, 'This institutional ID is already in use.', 'DUPLICATE_ID', 409);
      }
      updates.idNumber = trimmedId;
    }

    if (phone !== undefined) updates.phone = String(phone || '').trim();
    if (department !== undefined) updates.department = String(department || '').trim();
    if (avatarColor !== undefined) updates.avatarColor = avatarColor;
    if (preferences !== undefined && typeof preferences === 'object') {
      updates.preferences = { ...(existing.preferences || {}), ...preferences };
    }
    if (expertise !== undefined) {
      updates.expertise = Array.isArray(expertise)
        ? expertise.map((e) => String(e).trim()).filter(Boolean)
        : String(expertise || '').split(';').map((e) => e.trim()).filter(Boolean);
    }
    if (capacity !== undefined && isAdmin) {
      if (capacity === null || capacity === '') {
        updates.capacity = null;
      } else {
        const cap = Number(capacity);
        if (!Number.isInteger(cap) || cap < 1) {
          return error(res, 'Capacity must be a positive whole number.', 'VALIDATION_ERROR');
        }
        updates.capacity = cap;
      }
    }
    if (role !== undefined && isAdmin) updates.role = role;
    if (status !== undefined && isAdmin) updates.status = status;
    if (password) {
      if (String(password).length < 6) {
        return error(res, 'Password must be at least 6 characters.', 'WEAK_PASSWORD');
      }
      updates.password = await bcrypt.hash(String(password), 12);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updates,
      select: USER_SELECT,
    });

    const oldSnapshot = {
      name: existing.name,
      email: existing.email,
      role: existing.role,
      department: existing.department,
      status: existing.status,
    };
    const logUpdates = { ...updates };
    if (logUpdates.password) logUpdates.password = '[redacted]';

    await createAuditLog(
      prisma,
      req.user.id,
      'User',
      id,
      'UPDATE',
      `Updated account for ${updated.name}`,
      oldSnapshot,
      logUpdates,
    );

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return error(res, 'You cannot delete your own account.', 'SELF_DELETION');
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return notFound(res, 'User account not found.');
    if (existing.role === 'sysadmin') {
      return error(res, 'The system administrator account is protected.', 'PROTECTED_ACCOUNT', 403);
    }
    if (existing.status === 'Deleted') {
      return error(res, 'This account has already been deleted.', 'ACCOUNT_DELETED');
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status: 'Deleted', password: '' },
      select: USER_SELECT,
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'User',
      id,
      'DELETE',
      `Deleted sign-in access for ${existing.name}; academic and audit records retained`,
      existing.status,
      'Deleted',
    );

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

async function getUserProjects(req, res, next) {
  try {
    const { id } = req.params;
    const isAdmin = ['admin', 'sysadmin'].includes(req.user.role);
    if (req.user.id !== id && !isAdmin) {
      return error(res, "You don't have permission to view this user's projects.", 'FORBIDDEN', 403);
    }

    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!user) return notFound(res, 'User not found.');

    const where = {
      OR: [
        { ownerId: id },
        { memberIds: { has: id } },
        { advisorId: id },
        { examinerId: id },
      ],
    };

    const projects = await prisma.project.findMany({
      where,
      include: {
        owner: { select: USER_SELECT },
        advisor: { select: USER_SELECT },
        examiner: { select: USER_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    return success(res, projects.map(mapProject));
  } catch (err) {
    next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Active', 'Inactive'].includes(status)) {
      return error(res, 'Status must be Active or Inactive.', 'VALIDATION_ERROR');
    }
    if (id === req.user.id && status === 'Inactive') {
      return error(res, 'You cannot deactivate your own account.', 'SELF_DEACTIVATION');
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return notFound(res, 'User not found.');
    if (existing.status === 'Deleted') {
      return error(res, 'Deleted accounts cannot be reactivated.', 'ACCOUNT_DELETED');
    }
    if (existing.role === 'sysadmin' && status === 'Inactive') {
      return error(res, 'The system administrator account cannot be deactivated.', 'PROTECTED_ACCOUNT', 403);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
      select: USER_SELECT,
    });

    await createAuditLog(
      prisma,
      req.user.id,
      'User',
      id,
      status === 'Active' ? 'ACTIVATE' : 'DEACTIVATE',
      `${status} account for ${existing.name}`,
      existing.status,
      status,
    );

    return success(res, updated);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/users/students
 * Returns active students (public group-selection fields only) so any
 * authenticated student can search classmates by institutional ID number.
 */
async function listStudents(req, res, next) {
  try {
    const { q } = req.query;
    const where = {
      role: 'student',
      status: 'Active',
    };

    if (q && String(q).trim()) {
      const term = String(q).trim();
      where.OR = [
        { idNumber: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
      ];
    }

    const students = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        role: true,
        department: true,
        idNumber: true,
        status: true,
        avatarColor: true,
      },
      orderBy: [{ idNumber: 'asc' }, { name: 'asc' }],
    });

    return success(res, students);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  listStudents,
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserProjects,
  updateUserStatus,
};
