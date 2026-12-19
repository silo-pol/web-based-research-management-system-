const prisma = require('../config/database');
const { success, error } = require('../utils/response');
const { createNotification, createAuditLog } = require('../utils/notifications');
const { mapProject } = require('../utils/mappers');

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
  avatarColor: true,
  status: true,
};

async function validateChannelAccess(projectId, channel, userId) {
  if (!['advisor', 'examiner'].includes(channel)) {
    return { allowed: false, reason: 'Invalid message channel.' };
  }

  const [project, user] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, status: true } }),
  ]);

  if (!project || !user || user.status !== 'Active') {
    return { allowed: false, reason: 'Project or active user not found.' };
  }

  const advisorId = channel === 'advisor' ? project.advisorId : project.examinerId;
  if (!advisorId) {
    return { allowed: false, reason: `No ${channel} is assigned to this project yet.` };
  }

  const advisor = await prisma.user.findFirst({
    where: { id: advisorId, role: channel, status: 'Active' },
    select: USER_PUBLIC_SELECT,
  });
  if (!advisor) {
    return { allowed: false, reason: 'Assigned advisor is not active.' };
  }

  const groupIds = [...new Set([project.ownerId, ...(project.memberIds || [])])];
  const isGroupMember = user.role === 'student' && groupIds.includes(userId);
  const isAssignedAdvisor = advisor.id === userId;

  if (!isGroupMember && !isAssignedAdvisor) {
    return { allowed: false, reason: 'You are not a member of this project group chat.' };
  }

  return { allowed: true, project, user, advisorId, advisor, groupIds };
}

async function getUserRooms(user) {
  let projects = [];
  if (user.role === 'student') {
    projects = await prisma.project.findMany({
      where: { OR: [{ ownerId: user.id }, { memberIds: { has: user.id } }] },
      include: {
        owner: { select: USER_PUBLIC_SELECT },
        advisor: { select: USER_PUBLIC_SELECT },
        examiner: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { updatedAt: 'desc' },
    });
  } else if (user.role === 'advisor') {
    projects = await prisma.project.findMany({
      where: { advisorId: user.id },
      include: {
        owner: { select: USER_PUBLIC_SELECT },
        advisor: { select: USER_PUBLIC_SELECT },
        examiner: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { updatedAt: 'desc' },
    });
  } else if (user.role === 'examiner') {
    projects = await prisma.project.findMany({
      where: { examinerId: user.id },
      include: {
        owner: { select: USER_PUBLIC_SELECT },
        advisor: { select: USER_PUBLIC_SELECT },
        examiner: { select: USER_PUBLIC_SELECT },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  const rooms = [];
  for (const project of projects) {
    if (
      (user.role === 'student' || user.role === 'advisor')
      && project.advisorId
      && project.advisor?.status === 'Active'
    ) {
      rooms.push({ project, channel: 'advisor', advisorId: project.advisorId });
    }
    if (
      (user.role === 'student' || user.role === 'examiner')
      && project.examinerId
      && project.examiner?.status === 'Active'
    ) {
      rooms.push({ project, channel: 'examiner', advisorId: project.examinerId });
    }
  }
  return rooms;
}

async function listRooms(req, res, next) {
  try {
    const rooms = await getUserRooms(req.user);

    const enriched = await Promise.all(
      rooms.map(async ({ project, channel, advisorId }) => {
        const [unreadCount, lastMessage] = await Promise.all([
          prisma.message.count({
            where: {
              projectId: project.id,
              channel,
              fromId: { not: req.user.id },
              NOT: { readBy: { has: req.user.id } },
            },
          }),
          prisma.message.findFirst({
            where: { projectId: project.id, channel },
            include: { from: { select: USER_PUBLIC_SELECT } },
            orderBy: { createdAt: 'desc' },
          }),
        ]);

        return {
          projectId: project.id,
          channel,
          project: mapProject(project),
          advisorId,
          unreadCount,
          lastMessage,
        };
      }),
    );

    return success(res, enriched);
  } catch (err) {
    next(err);
  }
}

async function getUnreadCount(req, res, next) {
  try {
    const rooms = await getUserRooms(req.user);
    if (!rooms.length) return success(res, { unreadCount: 0 });

    const counts = await Promise.all(
      rooms.map(({ project, channel }) =>
        prisma.message.count({
          where: {
            projectId: project.id,
            channel,
            fromId: { not: req.user.id },
            NOT: { readBy: { has: req.user.id } },
          },
        }),
      ),
    );

    const total = counts.reduce((sum, c) => sum + c, 0);
    return success(res, { unreadCount: total });
  } catch (err) {
    next(err);
  }
}

async function getMessages(req, res, next) {
  try {
    const { projectId, channel } = req.params;
    const access = await validateChannelAccess(projectId, channel, req.user.id);
    if (!access.allowed) {
      return error(res, access.reason, 'FORBIDDEN', 403);
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { projectId, channel },
        include: { from: { select: USER_PUBLIC_SELECT } },
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit,
      }),
      prisma.message.count({ where: { projectId, channel } }),
    ]);

    return success(res, {
      messages,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const { projectId, channel } = req.params;
    const { body = '', type = 'text', attachment = null, meetingId = null } = req.body;

    const access = await validateChannelAccess(projectId, channel, req.user.id);
    if (!access.allowed) {
      return error(res, access.reason, 'FORBIDDEN', 403);
    }

    const trimmedBody = String(body || '').trim();
    if (!trimmedBody && !attachment) {
      return error(res, 'Write a message or attach a file before sending.', 'INVALID_MESSAGE');
    }

    const { project, user, advisorId, groupIds } = access;
    const recipients = [...new Set([...groupIds, advisorId].filter((id) => id && id !== req.user.id))];

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          projectId,
          channel,
          fromId: req.user.id,
          body: trimmedBody,
          type: type || 'text',
          attachment: attachment ? (typeof attachment === 'string' ? attachment : JSON.stringify(attachment)) : null,
          meetingId: meetingId || null,
          readBy: [req.user.id],
        },
        include: { from: { select: USER_PUBLIC_SELECT } },
      });

      for (const recipientId of recipients) {
        await createNotification(
          tx,
          recipientId,
          'message',
          `${user.name} sent a message in the ${channel} group chat for “${project.title}”.`,
          '/app/messages',
          projectId,
        );
      }

      await createAuditLog(
        tx,
        req.user.id,
        'Session',
        created.id,
        'CREATE',
        `Sent a message to the ${channel} group chat for project ${projectId}`,
      );

      return created;
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`${projectId}:${channel}`).emit('new-message', message);
      io.to(`project:${projectId}`).emit('new-message', message);
      recipients.forEach((uid) => {
        io.to(`user:${uid}`).emit('new-message', message);
      });
    }

    return success(res, message, 201);
  } catch (err) {
    next(err);
  }
}

async function markChannelRead(req, res, next) {
  try {
    const { projectId, channel } = req.params;
    const access = await validateChannelAccess(projectId, channel, req.user.id);
    if (!access.allowed) {
      return error(res, access.reason, 'FORBIDDEN', 403);
    }

    const unread = await prisma.message.findMany({
      where: {
        projectId,
        channel,
        fromId: { not: req.user.id },
        NOT: { readBy: { has: req.user.id } },
      },
      select: { id: true, readBy: true },
    });

    await prisma.$transaction(
      unread.map((msg) =>
        prisma.message.update({
          where: { id: msg.id },
          data: { readBy: [...(msg.readBy || []), req.user.id] },
        }),
      ),
    );

    return success(res, { updatedCount: unread.length });
  } catch (err) {
    next(err);
  }
}

async function getChatPreferences(req, res, next) {
  try {
    const prefs = await prisma.chatPreference.findMany({
      where: { userId: req.user.id },
    });
    const pinnedChats = prefs
      .filter((p) => Boolean(p.pinnedAt))
      .map((p) => ({ userId: p.userId, projectId: p.projectId, channel: p.channel, pinnedAt: p.pinnedAt }));
    const hiddenChats = prefs
      .filter((p) => Boolean(p.hiddenAt))
      .map((p) => ({ userId: p.userId, projectId: p.projectId, channel: p.channel, hiddenAt: p.hiddenAt }));
    return success(res, { pinnedChats, hiddenChats });
  } catch (err) {
    next(err);
  }
}

async function validateAssignedChatModerator(projectId, channel, userId) {
  if (!['advisor', 'examiner'].includes(channel)) return null;
  const [project, user] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } }),
  ]);
  const assigned = project && user && user.status === 'Active' && user.role === channel
    && (channel === 'advisor' ? project.advisorId === userId : project.examinerId === userId);
  return assigned ? project : null;
}

async function toggleChatPin(req, res, next) {
  try {
    const { projectId, channel } = req.params;
    const project = await validateAssignedChatModerator(projectId, channel, req.user.id);
    if (!project) {
      return error(res, 'Only the assigned advisor or examiner can pin this project chat.', 'FORBIDDEN', 403);
    }

    const existing = await prisma.chatPreference.findUnique({
      where: { userId_projectId_channel: { userId: req.user.id, projectId, channel } },
    });
    const nextPinnedAt = existing?.pinnedAt ? null : new Date();

    await prisma.$transaction(async (tx) => {
      await tx.chatPreference.upsert({
        where: { userId_projectId_channel: { userId: req.user.id, projectId, channel } },
        create: { userId: req.user.id, projectId, channel, pinnedAt: nextPinnedAt },
        update: { pinnedAt: nextPinnedAt },
      });
      await createAuditLog(
        tx,
        req.user.id,
        'Session',
        `${projectId}:${channel}`,
        'UPDATE',
        `${nextPinnedAt ? 'Pinned' : 'Unpinned'} project group chat`,
      );
    });

    return success(res, Boolean(nextPinnedAt));
  } catch (err) {
    next(err);
  }
}

async function hideGroupChat(req, res, next) {
  try {
    const { projectId, channel } = req.params;
    const project = await validateAssignedChatModerator(projectId, channel, req.user.id);
    if (!project) {
      return error(res, 'Only the assigned advisor or examiner can hide this project chat.', 'FORBIDDEN', 403);
    }

    const hiddenAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.chatPreference.upsert({
        where: { userId_projectId_channel: { userId: req.user.id, projectId, channel } },
        create: { userId: req.user.id, projectId, channel, hiddenAt },
        update: { hiddenAt },
      });
      await createAuditLog(
        tx,
        req.user.id,
        'Session',
        `${projectId}:${channel}`,
        'DELETE',
        'Hid project group chat for this advisor only',
      );
    });

    return success(res, { hiddenAt });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listRooms,
  getUnreadCount,
  getMessages,
  sendMessage,
  markChannelRead,
  getChatPreferences,
  toggleChatPin,
  hideGroupChat,
};
