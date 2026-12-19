import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { DataProvider } from '@/context/DataContext';
import { AuthProvider } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import App from '@/App';
import '@/index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider><ToastProvider><DataProvider><AuthProvider><SocketProvider><BrowserRouter><App /></BrowserRouter></SocketProvider></AuthProvider></DataProvider></ToastProvider></ThemeProvider>
  </React.StrictMode>,
);
