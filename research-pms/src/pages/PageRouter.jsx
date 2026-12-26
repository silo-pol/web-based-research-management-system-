import { useEffect, useRef } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ROLE_HOME, ROLES, ROUTES } from '@/data/constants';
import { NotFound, NotificationsPage, MessagingPage, ProfilePage, SettingsPage } from '@/pages/shared/SharedPages';
import { DocumentsPage, ProgressTrackingPage, ProjectsPage, StudentDashboard, SubmitTitlePage } from '@/pages/WorkflowPages';
import { AdminDashboard, ProjectsOverviewPage, ReportsPage, AdvisorAssignmentPage, TitleReviewsPage } from '@/pages/AdminPages';
import { ExaminerDashboard } from '@/pages/ExaminerPages';
import { ProjectDetailPage, GroupsPage } from '@/pages/ProjectPages';
import { AuditLogsPage, SystemDashboard, SystemSettingsPage, UserManagementPage } from '@/pages/SystemPages';
import { HistoricalProjectsPage } from '@/pages/HistoricalProjectsPage';
import { AssignedProjectsPage, ProgressReviewsPage, AdvisorDashboard } from '@/pages/AdvisorPages';
import { AssessmentPage, AssessmentQueuePage } from '@/pages/AssessmentPages';
import { DepartmentReportsPage } from '@/pages/DepartmentReportsPage';

const rolePages = new Map([
  [ROUTES.dashboardStudent, { Page: StudentDashboard, roles: [ROLES.STUDENT] }],
  [ROUTES.dashboardAdvisor, { Page: AdvisorDashboard, roles: [ROLES.ADVISOR] }],
  [ROUTES.dashboardExaminer, { Page: ExaminerDashboard, roles: [ROLES.EXAMINER] }],
  [ROUTES.dashboardAdmin, { Page: AdminDashboard, roles: [ROLES.ADMIN] }],
  [ROUTES.dashboardSysadmin, { Page: SystemDashboard, roles: [ROLES.SYSADMIN] }],
  [ROUTES.projects, { Page: ProjectsPage, roles: [ROLES.STUDENT, ROLES.ADVISOR, ROLES.ADMIN, ROLES.SYSADMIN] }],
  [ROUTES.historicalProjects, { Page: HistoricalProjectsPage, roles: [ROLES.STUDENT, ROLES.SYSADMIN] }],
  [ROUTES.assignedProjects, { Page: AssignedProjectsPage, roles: [ROLES.ADVISOR] }],
  [ROUTES.allProjects, { Page: ProjectsOverviewPage, roles: [ROLES.ADMIN] }],
  [ROUTES.submitTitle, { Page: SubmitTitlePage, roles: [ROLES.STUDENT] }],
  [ROUTES.progress, { Page: ProgressTrackingPage, roles: [ROLES.STUDENT] }],
  [ROUTES.documents, { Page: DocumentsPage, roles: [ROLES.STUDENT] }],
  [ROUTES.group, { Page: GroupsPage, roles: [ROLES.STUDENT] }],
  [ROUTES.progressReviews, { Page: ProgressReviewsPage, roles: [ROLES.ADVISOR] }],
  [ROUTES.evaluations, { Page: AssessmentQueuePage, roles: [ROLES.EXAMINER] }],
  [ROUTES.assessments, { Page: AssessmentQueuePage, roles: [ROLES.ADVISOR, ROLES.EXAMINER] }],
  [ROUTES.titleReviews, { Page: TitleReviewsPage, roles: [ROLES.ADMIN] }],
  [ROUTES.advisorAssignment, { Page: AdvisorAssignmentPage, roles: [ROLES.ADMIN] }],
  [ROUTES.reports, { Page: ReportsPage, roles: [ROLES.ADMIN] }],
  [ROUTES.users, { Page: UserManagementPage, roles: [ROLES.SYSADMIN] }],
  [ROUTES.auditLogs, { Page: AuditLogsPage, roles: [ROLES.SYSADMIN] }],
  [ROUTES.systemSettings, { Page: SystemSettingsPage, roles: [ROLES.SYSADMIN] }],
  [ROUTES.departmentReports, { Page: DepartmentReportsPage, roles: [ROLES.ADVISOR, ROLES.EXAMINER, ROLES.ADMIN, ROLES.SYSADMIN] }],
  [ROUTES.messages, { Page: MessagingPage }],
  [ROUTES.notifications, { Page: NotificationsPage }],
  [ROUTES.profile, { Page: ProfilePage }],
  [ROUTES.settings, { Page: SettingsPage }],
]);

export function PageRouter() {
  const { pathname } = useLocation();
  const { currentUser } = useAuth();
  let route = rolePages.get(pathname);

  if (!route && pathname.startsWith('/app/projects/')) {
    route = { Page: ProjectDetailPage, roles: Object.values(ROLES) };
  } else if (!route && pathname.startsWith('/app/evaluations/')) {
    route = { Page: AssessmentPage, roles: [ROLES.EXAMINER] };
  } else if (!route && pathname.startsWith('/app/assessments/')) {
    route = { Page: AssessmentPage, roles: [ROLES.ADVISOR, ROLES.EXAMINER] };
  }

  if (!route) return <NotFound />;
  if (route.roles && !route.roles.includes(currentUser?.role)) return <UnauthorizedRedirect />;
  const Page = route.Page;
  return <Page />;
}

function UnauthorizedRedirect() {
  const toast = useToast();
  const { currentUser } = useAuth();
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current) return;
    notified.current = true;
    toast.info("You don't have access to that page.");
  }, [toast]);
  return <Navigate to={ROLE_HOME[currentUser?.role] ?? '/app'} replace />;
}
