/**
 * Shared project access and participant resolution helpers.
 */

function canAccessProject(user, project) {
  if (!user || !project) return false;
  if (user.role === 'admin' || user.role === 'sysadmin') return true;
  if (project.ownerId === user.id || project.leadId === user.id) return true;
  if (Array.isArray(project.memberIds) && project.memberIds.includes(user.id)) return true;
  if (project.advisorId === user.id || project.examinerId === user.id) return true;
  return false;
}

function getProjectParticipantIds(project, excludeUserId = null) {
  if (!project) return [];
  const raw = [
    project.ownerId,
    project.leadId,
    ...(Array.isArray(project.memberIds) ? project.memberIds : []),
    project.advisorId,
    project.examinerId,
  ].filter(Boolean);

  const unique = [...new Set(raw)];
  return excludeUserId ? unique.filter((id) => id !== excludeUserId) : unique;
}

module.exports = {
  canAccessProject,
  getProjectParticipantIds,
};
