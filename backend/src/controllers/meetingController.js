const { v4: uuidv4 } = require('uuid');
const prisma = require('../config/database');
const { success, error, notFound } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapMeeting } = require('../utils/mappers');

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  avatarColor: true,
};

function hasProjectAccess(project, user) {
  if (!project || !user) return false;
  if (['admin', 'sysadmin'].includes(user.role)) return true;
  if (user.role === 'student') {
    return project.ownerId === user.id || (project.memberIds || []).includes(user.id);
  }
  if (user.role === 'advisor') return project.advisorId === user.id;
  if (user.role === 'examiner') return project.examinerId === user.id;
  return false;
}

async function listMeetings(req, res, next) {
  try {
    const where = {};
    if (req.user.role === 'student') {
      where.project = {
        OR: [{ ownerId: req.user.id }, { memberIds: { has: req.user.id } }],
      };
    } else if (req.user.role === 'advisor') {
      where.project = { advisorId: req.user.id };
    } else if (req.user.role === 'examiner') {
      where.project = { examinerId: req.user.id };
    }

    const meetings = await prisma.meetingAttendance.findMany({
      where,
      include: {
        user: { select: USER_PUBLIC_SELECT },
        project: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return success(res, meetings.map(mapMeeting));
  } catch (err) {
    next(err);
  }
}

async function getProjectMeetings(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return notFound(res, 'Project not found.');
    if (!hasProjectAccess(project, req.user)) {
      return error(res, "You don't have permission to access this project's meetings.", 'FORBIDDEN', 403);
    }

    const meetings = await prisma.meetingAttendance.findMany({
      where: { projectId },
      include: {
        user: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    return success(res, meetings.map(mapMeeting));
  } catch (err) {
    next(err);
  }
}

async function recordMeeting(req, res, next) {
  try {
    const { projectId, date, time = null, topic = '', attendance, notes = '', userId = null } = req.body;
    if (!projectId) return error(res, 'projectId is required.', 'VALIDATION_ERROR');

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    const isAuthorized =
      project
      && (project.ownerId === req.user.id
        || (project.memberIds || []).includes(req.user.id)
        || project.advisorId === req.user.id);

    if (!isAuthorized) {
      return error(res, 'Project not found or access denied.', 'FORBIDDEN', 403);
    }

    if (!date || !attendance || !['Attended', 'Absent', 'Excused'].includes(attendance)) {
      return error(res, 'Meeting date and valid attendance status (Attended, Absent, Excused) are required.', 'INVALID_MEETING');
    }

    const targetUserId = req.user.role === 'advisor' && userId ? userId : req.user.id;

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.meetingAttendance.create({
        data: {
          projectId,
          userId: targetUserId,
          recordedById: req.user.id,
          date: String(date),
          time: time ? String(time) : null,
          topic: String(topic || '').trim(),
          attendance,
          notes: String(notes || '').trim(),
          recordedAt: new Date(),
        },
        include: { user: { select: USER_PUBLIC_SELECT } },
      });

      await createAuditLog(
        tx,
        req.user.id,
        'Project',
        projectId,
        'CREATE',
        `Recorded meeting attendance: ${created.attendance}`,
      );

      return created;
    });

    return success(res, mapMeeting(record), 201);
  } catch (err) {
    next(err);
  }
}

async function sendGroupMeetingAlert(req, res, next) {
  try {
    const { projectId, date, time, topic } = req.body;
    const actorId = req.user.id;

    if (!projectId) return error(res, 'projectId is required.', 'VALIDATION_ERROR');

    // The assigned advisor schedules in the advisor channel and the assigned
    // examiner in the examiner channel; the organizer (recordedById) keeps
    // the two channels' meetings and attendance separate.
    const channel = req.user.role;
    const project = await prisma.project.findFirst({
      where: channel === 'examiner'
        ? { id: projectId, examinerId: actorId }
        : { id: projectId, advisorId: actorId },
    });
    if (!project) {
      return error(
        res,
        `Only the assigned ${channel} can schedule a meeting in this project group chat.`,
        'FORBIDDEN',
        403,
      );
    }

    const trimmedTopic = String(topic || '').trim();
    const startsAt = new Date(`${date}T${time}`);
    if (!date || !time || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now() || !trimmedTopic) {
      return error(res, 'Enter a future meeting date and time and a meeting topic.', 'INVALID_MEETING');
    }

    const studentIds = [...new Set([project.ownerId, ...(project.memberIds || [])])];
    if (!studentIds.length) {
      return error(res, 'This project has no group members to notify.', 'NO_GROUP_MEMBERS');
    }

    const meetingId = `group-meeting-${uuidv4()}`;

    const result = await prisma.$transaction(async (tx) => {
      const records = [];
      for (const studentId of studentIds) {
        const rec = await tx.meetingAttendance.create({
          data: {
            meetingId,
            projectId,
            userId: studentId,
            recordedById: actorId,
            date: String(date),
            time: String(time),
            topic: trimmedTopic,
            attendance: 'Pending',
            notes: '',
          },
          include: { user: { select: USER_PUBLIC_SELECT } },
        });
        records.push(rec);
      }

      const message = await tx.message.create({
        data: {
          projectId,
          channel,
          fromId: actorId,
          body: `Meeting reminder: ${trimmedTopic} — ${date} at ${time}.`,
          type: 'meeting_alert',
          meetingId,
          readBy: [actorId],
        },
        include: { from: { select: USER_PUBLIC_SELECT } },
      });

      for (const studentId of studentIds) {
        await createNotification(
          tx,
          studentId,
          'message',
          `${req.user.name} scheduled a group meeting for “${project.title}” on ${date} at ${time}.`,
          '/app/messages',
          projectId,
        );
      }

      await createAuditLog(
        tx,
        actorId,
        'Project',
        project.id,
        'CREATE',
        `Scheduled group meeting: ${trimmedTopic}`,
      );

      return { meetingId, message, records };
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`${projectId}:${channel}`).emit('new-message', result.message);
      io.to(`project:${projectId}`).emit('new-message', result.message);
      studentIds.forEach((uid) => {
        io.to(`user:${uid}`).emit('new-message', result.message);
      });
    }

    return success(
      res,
      {
        meetingId: result.meetingId,
        message: result.message,
        records: result.records.map(mapMeeting),
      },
      201,
    );
  } catch (err) {
    next(err);
  }
}

async function saveGroupAttendance(req, res, next) {
  try {
    const { meetingId } = req.params;
    const { attendanceByStudent } = req.body;
    const actorId = req.user.id;

    const attendanceRecords = await prisma.meetingAttendance.findMany({
      where: { meetingId },
      include: { project: true },
    });

    if (!attendanceRecords.length) {
      return notFound(res, 'Group meeting not found.');
    }

    const project = attendanceRecords[0].project;
    // Only the organizer who scheduled the meeting (the assigned advisor for
    // advisor-channel meetings, the assigned examiner for examiner-channel
    // meetings) can mark its attendance.
    const organizerId = attendanceRecords[0].recordedById;
    const isAssignedOrganizer = project
      && organizerId === actorId
      && (req.user.role === 'examiner' ? project.examinerId === actorId : project.advisorId === actorId)
      && attendanceRecords.every((item) => item.recordedById === organizerId);
    if (!isAssignedOrganizer) {
      return error(
        res,
        `Only the assigned ${req.user.role} who scheduled this meeting can record its group attendance.`,
        'FORBIDDEN',
        403,
      );
    }

    const validAttendance = ['Attended', 'Absent', 'Excused'];
    if (
      !attendanceByStudent
      || attendanceRecords.some((item) => !validAttendance.includes(attendanceByStudent[item.userId]))
    ) {
      return error(res, 'Select an attendance status for every group member.', 'INVALID_ATTENDANCE');
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of attendanceRecords) {
        const rec = await tx.meetingAttendance.update({
          where: { id: item.id },
          data: {
            attendance: attendanceByStudent[item.userId],
            recordedById: actorId,
            recordedAt: now,
          },
          include: { user: { select: USER_PUBLIC_SELECT } },
        });
        results.push(rec);
      }

      await createAuditLog(
        tx,
        actorId,
        'Project',
        project.id,
        'UPDATE',
        `Recorded group attendance for ${attendanceRecords.length} student(s) at ${attendanceRecords[0].topic}`,
      );

      return results;
    });

    return success(res, updated.map(mapMeeting));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMeetings,
  getProjectMeetings,
  recordMeeting,
  sendGroupMeetingAlert,
  saveGroupAttendance,
};
