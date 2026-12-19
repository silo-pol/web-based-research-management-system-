const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

function getJitsiDomain() {
  return (process.env.JITSI_DOMAIN || 'fairmeeting.net').replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

function generateRoomName() {
  return `rh-${uuidv4().toLowerCase()}`;
}

function buildJitsiUrl(roomName) {
  return `https://${getJitsiDomain()}/${roomName}`;
}

/**
 * Generates a Jitsi JWT token only when JITSI_APP_ID and JITSI_APP_SECRET are configured.
 * Returns null otherwise.
 */
function generateJitsiToken(roomName, user) {
  const appId = (process.env.JITSI_APP_ID || '').trim();
  const appSecret = (process.env.JITSI_APP_SECRET || '').trim();
  if (!appId || !appSecret) return null;

  const isModerator = ['advisor', 'examiner', 'admin', 'sysadmin'].includes(user.role);

  const payload = {
    aud: 'jitsi',
    iss: appId,
    sub: getJitsiDomain(),
    room: roomName,
    context: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        moderator: isModerator,
      },
    },
  };

  return jwt.sign(payload, appSecret, { expiresIn: '2h' });
}

module.exports = {
  getJitsiDomain,
  generateRoomName,
  buildJitsiUrl,
  generateJitsiToken,
};
