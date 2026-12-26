import { NavLink } from 'react-router-dom';
import { Archive, BarChart3, Bell, BookOpenCheck, ClipboardCheck, ClipboardList, FileText, Flag, FolderKanban, Gauge, Inbox, MessageSquare, ScrollText, Settings, Shield, UserPlus, UserRound, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ROLE_HOME, ROLE_LABELS, ROLES, ROUTES } from '@/data/constants';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';

/* Grouped navigation, following Simon's Stitch student dashboard:
   Overview / Research Work / Communication. Other roles keep the same
   grouping rhythm with their own destinations. */
const NAV = {
  [ROLES.STUDENT]: [
    ['Overview', [['Dashboard', ROLE_HOME[ROLES.STUDENT], Gauge], ['My Projects', ROUTES.projects, FolderKanban]]],
    ['Research Work', [['Past Projects Archive', ROUTES.historicalProjects, Archive], ['Submit Title & Proposal', ROUTES.submitTitle, FileText], ['Progress Reports', ROUTES.progress, BarChart3], ['Documents', ROUTES.documents, FileText], ['Research Group', ROUTES.group, Users]]],
    ['Communication', [['Messages', ROUTES.messages, MessageSquare], ['Notifications', ROUTES.notifications, Bell]]],
  ],
  [ROLES.ADVISOR]: [
    ['Overview', [['Dashboard', ROLE_HOME[ROLES.ADVISOR], Gauge], ['Assigned Projects', ROUTES.assignedProjects, FolderKanban]]],
    ['Review Work', [['Progress Reviews', ROUTES.progressReviews, ClipboardList], ['Assessments', ROUTES.assessments, ClipboardCheck]]],
    ['Communication', [['Messages', ROUTES.messages, MessageSquare], ['Reports to Department', ROUTES.departmentReports, Flag], ['Notifications', ROUTES.notifications, Bell]]],
  ],
  [ROLES.EXAMINER]: [
    ['Overview', [['Dashboard', ROLE_HOME[ROLES.EXAMINER], Gauge], ['Assigned Assessments', ROUTES.assessments, ClipboardCheck]]],
    ['Communication', [['Messages', ROUTES.messages, MessageSquare], ['Reports to Department', ROUTES.departmentReports, Flag], ['Notifications', ROUTES.notifications, Bell]]],
  ],
  [ROLES.ADMIN]: [
    ['Overview', [['Dashboard', ROLE_HOME[ROLES.ADMIN], Gauge], ['Projects', ROUTES.allProjects, FolderKanban]]],
    ['Department Work', [['Title Reviews', ROUTES.titleReviews, ClipboardCheck], ['Advisor Assignment', ROUTES.advisorAssignment, UserPlus], ['Reports', ROUTES.reports, BarChart3]]],
    ['Communication', [['Department Reports', ROUTES.departmentReports, Inbox], ['Notifications', ROUTES.notifications, Bell]]],
  ],
  [ROLES.SYSADMIN]: [
    ['Overview', [['Dashboard', ROLE_HOME[ROLES.SYSADMIN], Gauge], ['Past Projects Archive', ROUTES.historicalProjects, Archive]]],
    ['Administration', [['User Management', ROUTES.users, Users], ['Audit Logs', ROUTES.auditLogs, ScrollText], ['System Settings', ROUTES.systemSettings, Settings]]],
    ['Communication', [['Department Reports', ROUTES.departmentReports, Inbox], ['Notifications', ROUTES.notifications, Bell]]],
  ],
};

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 pb-4 pt-5">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_8px_18px_-8px_var(--brand)]">
        <BookOpenCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[0.9375rem] font-bold leading-tight text-foreground">ResearchHub</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">St. Mary&rsquo;s University</p>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate }) {
  const { currentUser, logout } = useAuth();
  const groups = NAV[currentUser?.role] ?? [];
  return (
    <aside className="glass flex h-full w-64 flex-col border-y-0 border-l-0">
      <Brand />
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 pb-3">
        {groups.map(([heading, items]) => (
          <div key={heading} className="mt-4 first:mt-1">
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{heading}</p>
            <div className="space-y-0.5">
              {items.map(([label, to, Icon]) => (
                <NavLink
                  key={to}
                  to={to}
                  end
                  onClick={onNavigate}
                  className={({ isActive }) => `relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 sm:min-h-10 ${isActive ? 'bg-primary-soft/80 font-medium text-primary shadow-[inset_0_1px_0_var(--glass-sheen)] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary' : 'text-muted-foreground hover:bg-surface/70 hover:text-foreground'}`}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-border/70 p-3">
        <NavLink to={ROUTES.profile} onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-surface/70">
          <Avatar user={currentUser} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{currentUser?.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {currentUser?.idNumber ? <span className="rh-mono">{currentUser.idNumber}</span> : ROLE_LABELS[currentUser?.role]}
            </span>
          </span>
          <UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </NavLink>
        <Button variant="ghost" className="mt-1 w-full justify-start text-muted-foreground" onClick={logout}>
          <Shield className="size-4" aria-hidden="true" />Sign out
        </Button>
      </div>
    </aside>
  );
}
export default Sidebar;
