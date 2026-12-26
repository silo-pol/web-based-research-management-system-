import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
export function AppLayout() { const [mobileOpen, setMobileOpen] = useState(false); const location = useLocation(); return <div className="min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]"><div className="fixed inset-y-0 left-0 z-40 hidden lg:block"><Sidebar /></div><div className="min-w-0 lg:col-start-2"><Topbar onMenu={() => setMobileOpen(true)} /><main className="mx-auto min-h-[calc(100vh-4rem)] max-w-7xl p-4 sm:p-6 lg:p-8"><div key={location.pathname} className="animate-fade-in"><Outlet /></div></main></div>{mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-label="Close navigation" /><div className="animate-slide-in-left relative h-full w-72 max-w-[85vw] shadow-lg"><Sidebar onNavigate={() => setMobileOpen(false)} /></div></div>}</div>; }
export default AppLayout;
