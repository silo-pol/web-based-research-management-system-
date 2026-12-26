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
    // Group chats can no longer be hidden/deleted by advisors or examiners:
    // they stay for the whole semester until a system admin clears them.
    // Restore any chats hidden under the old behaviour so they reappear.
    await prisma.chatPreference.updateMany({
      where: { userId: req.user.id, hiddenAt: { not: null } },
      data: { hiddenAt: null },
    });
    const prefs = await prisma.chatPreference.findMany({
      where: { userId: req.user.id },
    });
    const pinnedChats = prefs
      .filter((p) => Boolean(p.pinnedAt))
      .map((p) => ({ userId: p.userId, projectId: p.projectId, channel: p.channel, pinnedAt: p.pinnedAt }));
    return success(res, { pinnedChats, hiddenChats: [] });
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
  // Hiding/deleting a group chat from your list is no longer allowed for
  // advisors, examiners, or anyone else. Chats remain for the whole semester;
  // only a system admin can clear them (see clearGroupChats below).
  return error(
    res,
    'Group chats cannot be deleted or hidden. They stay until a system admin clears them at the end of the semester.',
    'FORBIDDEN',
    403,
  );
}

// ---------------------------------------------------------------------------
// System-admin manual end-of-semester chat clearing.
// There is deliberately no semester entity or automatic end date: the system
// admin decides manually when the semester is over (including prolonging or
// shortening abnormalities) and clears chats then.
// ---------------------------------------------------------------------------

const CLEAR_SCOPES = ['completed', 'all'];

function parseClearScope(value) {
  return CLEAR_SCOPES.includes(value) ? value : null;
}

async function projectsInClearScope(client, scope) {
  return client.project.findMany({
    where: scope === 'completed' ? { status: { in: ['Completed', 'Closed'] } } : {},
    select: {
      id: true, title: true, status: true, phase: true,
      ownerId: true, memberIds: true, advisorId: true, examinerId: true,
    },
    orderBy: { title: 'asc' },
  });
}

async function clearScopeStats(client, scope) {
  const projects = await projectsInClearScope(client, scope);
  const projectIds = projects.map((project) => project.id);
  const grouped = projectIds.length
    ? await client.message.groupBy({
      by: ['projectId', 'channel'],
      where: { projectId: { in: projectIds } },
      _count: { _all: true },
    })
    : [];
  const messageCountByProject = new Map();
  let messageCount = 0;
  for (const row of grouped) {
    messageCount += row._count._all;
    messageCountByProject.set(row.projectId, (messageCountByProject.get(row.projectId) || 0) + row._count._all);
  }
  const projectsWithChats = projects.filter((project) => messageCountByProject.has(project.id));
  const senders = projectIds.length
    ? await client.message.findMany({
      where: { projectId: { in: projectIds } },
      select: { fromId: true },
      distinct: ['fromId'],
    })
    : [];
  const affectedUserIds = new Set(senders.map((row) => row.fromId));
  for (const project of projectsWithChats) {
    [project.ownerId, ...(project.memberIds || []), project.advisorId, project.examinerId]
      .filter(Boolean)
      .forEach((id) => affectedUserIds.add(id));
  }
  return {
    scope,
    projects,
    projectIds,
    projectsWithChats,
    messageCountByProject,
    messageCount,
    chatCount: grouped.length,
    affectedUserIds: [...affectedUserIds],
  };
}

function previewPayload(stats) {
  return {
    scope: stats.scope,
    projectCount: stats.projectsWithChats.length,
    totalProjectsInScope: stats.projects.length,
    chatCount: stats.chatCount,
    messageCount: stats.messageCount,
    affectedUserCount: stats.affectedUserIds.length,
    projects: stats.projectsWithChats.map((project) => ({
      id: project.id,
      title: project.title,
      status: project.status,
      phase: project.phase,
      messageCount: stats.messageCountByProject.get(project.id) || 0,
    })),
  };
}

async function getClearChatsPreview(req, res, next) {
  try {
    const scope = parseClearScope(req.query.scope || 'completed');
    if (!scope) return error(res, 'Scope must be "completed" or "all".', 'INVALID_SCOPE');
    const stats = await clearScopeStats(prisma, scope);
    return success(res, previewPayload(stats));
  } catch (err) {
    next(err);
  }
}

async function exportChatArchive(req, res, next) {
  try {
    const scope = parseClearScope(req.query.scope || 'completed');
    if (!scope) return error(res, 'Scope must be "completed" or "all".', 'INVALID_SCOPE');
    const stats = await clearScopeStats(prisma, scope);
    const messages = stats.projectIds.length
      ? await prisma.message.findMany({
        where: { projectId: { in: stats.projectIds } },
        include: {
          from: { select: { id: true, name: true, role: true } },
          project: { select: { id: true, title: true, status: true, phase: true } },
        },
        orderBy: [{ projectId: 'asc' }, { channel: 'asc' }, { createdAt: 'asc' }],
      })
      : [];
    const chatsByKey = new Map();
    for (const message of messages) {
      const key = `${message.projectId}:${message.channel}`;
      if (!chatsByKey.has(key)) {
        chatsByKey.set(key, { project: message.project, channel: message.channel, messages: [] });
      }
      let attachment = message.attachment;
      if (typeof attachment === 'string') {
        try { attachment = JSON.parse(attachment); } catch { /* keep raw reference */ }
      }
      chatsByKey.get(key).messages.push({
        id: message.id,
        from: message.from,
        body: message.body,
        type: message.type,
        attachment,
        meetingId: message.meetingId,
        createdAt: message.createdAt,
      });
    }
    const archive = {
      exportedAt: new Date().toISOString(),
      exportedBy: { id: req.user.id, name: req.user.name, role: req.user.role },
      scope,
      counts: {
        projects: stats.projectsWithChats.length,
        chats: stats.chatCount,
        messages: stats.messageCount,
      },
      chats: [...chatsByKey.values()],
    };
    await createAuditLog(
      prisma,
      req.user.id,
      'Session',
      `chat-archive:${scope}`,
      'EXPORT',
      `Exported group chat archive (${scope} scope, ${stats.messageCount} messages)`,
    );
    res.setHeader('Content-Disposition', `attachment; filename="researchhub-chat-archive-${scope}.json"`);
    return success(res, archive);
  } catch (err) {
    next(err);
  }
}

async function clearGroupChats(req, res, next) {
  try {
    const scope = parseClearScope(req.body?.scope);
    if (!scope) return error(res, 'Scope must be "completed" or "all".', 'INVALID_SCOPE');
    if (req.body?.confirmation !== 'CLEAR') {
      return error(res, 'Type CLEAR to confirm permanently clearing these group chats.', 'CONFIRMATION_REQUIRED');
    }

    const result = await prisma.$transaction(async (tx) => {
      const stats = await clearScopeStats(tx, scope);
      const deletedMessages = stats.projectIds.length
        ? await tx.message.deleteMany({ where: { projectId: { in: stats.projectIds } } })
        : { count: 0 };
      const deletedPreferences = stats.projectIds.length
        ? await tx.chatPreference.deleteMany({ where: { projectId: { in: stats.projectIds } } })
        : { count: 0 };
      const notifyIds = stats.affectedUserIds.filter((id) => id !== req.user.id);
      if (notifyIds.length) {
        await tx.notification.createMany({
          data: notifyIds.map((userId) => ({
            userId,
            type: 'system',
            message: 'Project group chats were cleared by the system administrator at the end of the semester.',
            link: '/app/messages',
          })),
        });
      }
      await createAuditLog(
        tx,
        req.user.id,
        'Session',
        `chat-clear:${scope}`,
        'DELETE',
        `Cleared group chats (${scope} scope): ${deletedMessages.count} messages across ${stats.chatCount} chats in ${stats.projectsWithChats.length} projects; ${deletedPreferences.count} chat preferences removed`,
        null,
        { scope, messages: deletedMessages.count, chats: stats.chatCount, projects: stats.projectsWithChats.length },
      );
      return {
        scope,
        deletedMessages: deletedMessages.count,
        deletedPreferences: deletedPreferences.count,
        chatCount: stats.chatCount,
        projectCount: stats.projectsWithChats.length,
        notifiedUserCount: notifyIds.length,
        affectedUserIds: stats.affectedUserIds,
      };
    });

    const io = req.app.get('io');
    if (io) {
      result.affectedUserIds.forEach((uid) => io.to(`user:${uid}`).emit('chats-cleared', { scope }));
    }
    const { affectedUserIds, ...payload } = result;
    return success(res, payload);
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
  getClearChatsPreview,
  exportChatArchive,
  clearGroupChats,
};
