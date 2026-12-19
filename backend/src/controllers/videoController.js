const prisma = require('../config/database');
const {
  getJitsiDomain,
  generateRoomName,
  buildJitsiUrl,
  generateJitsiToken,
} = require('../integrations/jitsi/jitsiClient');
const { canAccessProject, getProjectParticipantIds } = require('../services/projectAccessService');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { emitToUser } = require('../sockets');
const { success, error, notFound } = require('../utils/response');

function formatRoom(room) {
  if (!room) return room;
  return {
    ...room,
    jitsiDomain: getJitsiDomain(),
    jitsiUrl: buildJitsiUrl(room.roomName),
  };
}

/**
 * POST /api/video/rooms
 * Authorized: advisor/examiner of the project, or admin/sysadmin
 */
async function createRoom(req, res, next) {
  try {
    const { projectId, topic = '', scheduledAt } = req.body || {};
    if (!projectId) {
      return error(res, 'projectId is required.', 'VALIDATION_ERROR', 400);
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return notFound(res, 'Project not found.');
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'sysadmin';
    const isProjectAdvisor =
      req.user.role === 'advisor' && project.advisorId === req.user.id;
    const isProjectExaminer =
      req.user.role === 'examiner' && project.examinerId === req.user.id;

    if (!isAdmin && !isProjectAdvisor && !isProjectExaminer) {
      return error(
        res,
        'Only the project advisor, assigned examiner, or an administrator can create a video room.',
        'FORBIDDEN',
        403,
      );
    }

    const roomName = generateRoomName();
    const parsedSchedule = scheduledAt ? new Date(scheduledAt) : null;
    if (parsedSchedule && Number.isNaN(parsedSchedule.getTime())) {
      return error(res, 'Invalid scheduledAt date format.', 'VALIDATION_ERROR', 400);
    }

    const room = await prisma.videoRoom.create({
      data: {
        projectId,
        roomName,
        topic: String(topic || '').trim(),
        status: parsedSchedule ? 'scheduled' : 'active',
        createdById: req.user.id,
        scheduledAt: parsedSchedule,
        startedAt: parsedSchedule ? null : new Date(),
      },
    });

    const jitsiDomain = getJitsiDomain();
    const jitsiUrl = buildJitsiUrl(room.roomName);
    const token = generateJitsiToken(room.roomName, req.user);

    await createAuditLog(
      prisma,
      req.user.id,
      'Session',
      room.id,
      'CREATE',
      `Created video room ${room.roomName} for project "${project.title}"`,
    );

    const participantIds = getProjectParticipantIds(project, req.user.id);
    const topicLabel = room.topic ? `: ${room.topic}` : '';

    await Promise.all(
      participantIds.map(async (uid) => {
        const notif = await createNotification(
          prisma,
          uid,
          'message',
          `${req.user.name} started a video meeting for "${project.title}"${topicLabel}.`,
          `/projects/${project.id}`,
          project.id,
        );
        if (notif) {
          emitToUser(uid, 'notification', { notification: notif });
        }
        emitToUser(uid, 'meeting-invite', {
          room: { ...room, jitsiDomain, jitsiUrl },
          project: { id: project.id, title: project.title },
        });
      }),
    );

    const payload = {
      roomId: room.id,
      roomName: room.roomName,
      jitsiDomain,
      jitsiUrl,
      room: formatRoom(room),
    };
    if (token) {
      payload.token = token;
    }

    return success(res, payload, 201);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/video/rooms/:id
 */
async function getRoom(req, res, next) {
  try {
    const room = await prisma.videoRoom.findUnique({
      where: { id: req.params.id },
      include: {
        project: true,
        participants: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true, avatarColor: true },
            },
          },
        },
      },
    });

    if (!room) {
      return notFound(res, 'Video room not found.');
    }

    if (!canAccessProject(req.user, room.project)) {
      return error(res, 'You do not have access to this video room.', 'FORBIDDEN', 403);
    }

    return success(res, formatRoom(room));
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/video/rooms/project/:projectId
 */
async function getProjectRooms(req, res, next) {
  try {
    const { projectId } = req.params;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return notFound(res, 'Project not found.');
    }

    if (!canAccessProject(req.user, project)) {
      return error(res, 'You do not have access to this project.', 'FORBIDDEN', 403);
    }

    const rooms = await prisma.videoRoom.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      include: {
        participants: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true, avatarColor: true },
            },
          },
        },
      },
    });

    return success(res, rooms.map(formatRoom));
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/video/rooms/:id/join
 */
async function joinRoom(req, res, next) {
  try {
    const room = await prisma.videoRoom.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });

    if (!room) {
      return notFound(res, 'Video room not found.');
    }

    if (!canAccessProject(req.user, room.project)) {
      return error(res, 'You do not have access to join this video room.', 'FORBIDDEN', 403);
    }

    if (room.status === 'ended' || room.status === 'cancelled') {
      return error(res, `Cannot join a video room that is ${room.status}.`, 'ROOM_CLOSED', 400);
    }

    if (room.status === 'scheduled') {
      await prisma.videoRoom.update({
        where: { id: room.id },
        data: { status: 'active', startedAt: room.startedAt || new Date() },
      });
    }

    const existingParticipant = await prisma.videoRoomParticipant.findFirst({
      where: { roomId: room.id, userId: req.user.id, leftAt: null },
    });

    if (!existingParticipant) {
      await prisma.videoRoomParticipant.create({
        data: {
          roomId: room.id,
          userId: req.user.id,
        },
      });
    }

    const jitsiDomain = getJitsiDomain();
    const jitsiUrl = buildJitsiUrl(room.roomName);
    const token = generateJitsiToken(room.roomName, req.user);

    const response = {
      jitsiDomain,
      jitsiUrl,
      roomName: room.roomName,
    };
    if (token) {
      response.token = token;
    }

    return success(res, response);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/video/rooms/:id/end
 * Advisor/admin only
 */
async function endRoom(req, res, next) {
  try {
    const room = await prisma.videoRoom.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });

    if (!room) {
      return notFound(res, 'Video room not found.');
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'sysadmin';
    const isProjectAdvisor =
      req.user.role === 'advisor' && room.project.advisorId === req.user.id;
    const isProjectExaminer =
      req.user.role === 'examiner' && room.project.examinerId === req.user.id;

    if (!isAdmin && !isProjectAdvisor && !isProjectExaminer && room.createdById !== req.user.id) {
      return error(
        res,
        'Only the project advisor, assigned examiner, or an administrator can end this video room.',
        'FORBIDDEN',
        403,
      );
    }

    const now = new Date();
    const updated = await prisma.videoRoom.update({
      where: { id: room.id },
      data: {
        status: 'ended',
        endedAt: now,
      },
    });

    await prisma.videoRoomParticipant.updateMany({
      where: { roomId: room.id, leftAt: null },
      data: { leftAt: now },
    });

    const participantIds = getProjectParticipantIds(room.project, req.user.id);
    participantIds.forEach((uid) => {
      emitToUser(uid, 'meeting-ended', {
        roomId: room.id,
        projectId: room.projectId,
      });
    });

    return success(res, formatRoom(updated));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createRoom,
  getRoom,
  getProjectRooms,
  joinRoom,
  endRoom,
};
