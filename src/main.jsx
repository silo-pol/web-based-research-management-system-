import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { DataProvider } from '@/context/DataContext';
import { AuthProvider } from '@/context/AuthContext';
import App from '@/App';
import '@/index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider><ToastProvider><DataProvider><AuthProvider><BrowserRouter><App /></BrowserRouter></AuthProvider></DataProvider></ToastProvider></ThemeProvider>
  </React.StrictMode>,
);
