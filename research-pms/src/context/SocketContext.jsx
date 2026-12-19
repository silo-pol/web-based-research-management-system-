/**
 * SocketContext – Socket.IO real-time connection
 * Provides: socket, connected, joinRoom, leaveRoom
 * Auto-connects once an auth token exists in localStorage.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { TOKEN_KEY } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { currentUser } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token || !currentUser?.id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
      return;
    }

    const s = io(window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (err) => {
      console.warn('[Socket] connection error:', err.message);
    });

    socketRef.current = s;
    setSocket(s);

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    };
  }, [currentUser?.id]);

  const joinRoom = (projectId, channel) => {
    socketRef.current?.emit('join-room', { projectId, channel });
  };

  const leaveRoom = (projectId, channel) => {
    socketRef.current?.emit('leave-room', { projectId, channel });
  };

  return (
    <SocketContext.Provider value={{ socket, connected, joinRoom, leaveRoom }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
