const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const logger = require('../utils/logger');
const { canAccessProject } = require('../services/projectAccessService');

const JWT_SECRET = process.env.JWT_SECRET || 'researchhub-secret-change-in-production';

function getRoomName(projectId, channel = 'advisor') {
  return `msg:${projectId}:${channel || 'advisor'}`;
}

function extractToken(socket) {
  if (socket.handshake?.auth?.token) {
    return socket.handshake.auth.token;
  }
  const authHeader = socket.handshake?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  return null;
}

async function authorizeProjectRoom(user, projectId) {
  if (!projectId || typeof projectId !== 'string') {
    throw new Error('projectId is required.');
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      title: true,
      ownerId: true,
      leadId: true,
      memberIds: true,
      advisorId: true,
      examinerId: true,
    },
  });

  if (!project) {
    throw new Error('Project not found.');
  }
  if (!canAccessProject(user, project)) {
    throw new Error('Access denied to this project.');
  }

  return project;
}

/**
 * Initializes Socket.IO authentication, room management, and messaging events.
 * Stores io on global so controllers can emit real-time events to users/rooms.
 */
function initSockets(io) {
  global.io = io;

  // Authenticate every socket connection via JWT
  io.use(async (socket, next) => {
    try {
      const token = extractToken(socket);
      if (!token) {
        return next(new Error('No authentication token provided.'));
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          avatarColor: true,
        },
      });

      if (!user || user.status !== 'Active') {
        return next(new Error('Account not found or inactive.'));
      }

      socket.user = user;
      next();
    } catch (err) {
      logger.warn(`Socket authentication failed: ${err.message}`);
      next(new Error('Invalid or expired authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    // Personal user room for notifications & meeting-invite events
    socket.join(`user:${user.id}`);
    logger.debug(`Socket connected: ${socket.id} (user=${user.id})`);

    socket.on('join-room', async (payload = {}) => {
      try {
        const { projectId, channel = 'advisor' } = payload;
        await authorizeProjectRoom(user, projectId);
        const room = getRoomName(projectId, channel);
        await socket.join(room);
        logger.debug(`User ${user.id} joined room ${room}`);
      } catch (err) {
        socket.emit('error', { message: err.message || 'Unable to join room.' });
      }
    });

    socket.on('leave-room', (payload = {}) => {
      const { projectId, channel = 'advisor' } = payload;
      if (!projectId) return;
      const room = getRoomName(projectId, channel);
      socket.leave(room);
      logger.debug(`User ${user.id} left room ${room}`);
    });

    socket.on('send-message', async (payload = {}) => {
      try {
        const {
          projectId,
          channel = 'advisor',
          body,
          type = 'text',
          attachment = null,
          meetingId = null,
        } = payload;

        if (!body || !String(body).trim()) {
          return socket.emit('error', { message: 'Message body cannot be empty.' });
        }

        const project = await authorizeProjectRoom(user, projectId);
        const normalizedChannel = channel || 'advisor';
        const room = getRoomName(projectId, normalizedChannel);

        const message = await prisma.message.create({
          data: {
            projectId,
            channel: normalizedChannel,
            fromId: user.id,
            body: String(body).trim(),
            type: type || 'text',
            attachment: attachment || null,
            meetingId: meetingId || null,
            readBy: [user.id],
          },
          include: {
            from: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                avatarColor: true,
              },
            },
          },
        });

        io.to(room).emit('new-message', {
          message,
          project: { id: project.id, title: project.title },
          from: message.from,
        });
      } catch (err) {
        logger.error(`Socket send-message error: ${err.message}`);
        socket.emit('error', { message: err.message || 'Failed to send message.' });
      }
    });

    socket.on('typing', (payload = {}) => {
      const { projectId, channel = 'advisor' } = payload;
      if (!projectId) return;
      const room = getRoomName(projectId, channel);
      socket.to(room).emit('user-typing', {
        userId: user.id,
        name: user.name,
        projectId,
        channel: channel || 'advisor',
      });
    });

    socket.on('read-messages', async (payload = {}) => {
      try {
        const { projectId, channel = 'advisor' } = payload;
        await authorizeProjectRoom(user, projectId);
        const normalizedChannel = channel || 'advisor';

        const unread = await prisma.message.findMany({
          where: {
            projectId,
            channel: normalizedChannel,
            NOT: { readBy: { has: user.id } },
          },
          select: { id: true },
        });

        if (unread.length > 0) {
          await prisma.message.updateMany({
            where: { id: { in: unread.map((m) => m.id) } },
            data: { readBy: { push: user.id } },
          });
        }

        const room = getRoomName(projectId, normalizedChannel);
        socket.to(room).emit('messages-read', {
          projectId,
          channel: normalizedChannel,
          userId: user.id,
        });
      } catch (err) {
        logger.error(`Socket read-messages error: ${err.message}`);
        socket.emit('error', { message: err.message || 'Failed to mark messages as read.' });
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug(`Socket disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}

function getIO() {
  return global.io || null;
}

function emitToUser(userId, event, data) {
  if (global.io && userId) {
    global.io.to(`user:${userId}`).emit(event, data);
  }
}

module.exports = {
  initSockets,
  getIO,
  emitToUser,
  getRoomName,
};
