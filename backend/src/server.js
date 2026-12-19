require('dotenv').config();
const { createServer } = require('http');
const { Server: SocketIO } = require('socket.io');
const app = require('./app');
const { initSockets } = require('./sockets');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 4000;

const httpServer = createServer(app);

const io = new SocketIO(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Attach io to app so controllers can emit events
app.set('io', io);

initSockets(io);

httpServer.listen(PORT, () => {
  logger.info(`ResearchHub backend running on http://localhost:${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = { httpServer, io };
