import { useMemo, useState } from 'react';
import { Flag, Inbox, Plus, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import {
  DEPT_REPORT_CATEGORY,
  DEPT_REPORT_CATEGORY_LABELS,
  DEPT_REPORT_PRIORITY,
  DEPT_REPORT_PRIORITY_LABELS,
  DEPT_REPORT_STATUS,
  DEPT_REPORT_STATUS_LABELS,
  ROLE_LABELS,
  ROLES,
} from '@/data/constants';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

/**
 * Department reports: advisors and examiners report to / communicate with
 * department administrators. Admins get an inbox with filters, replies and
 * status control. Students never see this page.
 */
export function DepartmentReportsPage() {
  const { currentUser } = useAuth();
  const {
    users,
    projects,
    departmentReports = [],
    loading,
    createDepartmentReport,
    replyDepartmentReport,
    setDepartmentReportStatus,
  } = useData();
  const toast = useToast();

  const isAdmin = [ROLES.ADMIN, ROLES.SYSADMIN].includes(currentUser.role);
  const canSend = [ROLES.ADVISOR, ROLES.EXAMINER].includes(currentUser.role);

  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [form, setForm] = useState({
    subject: '',
    category: DEPT_REPORT_CATEGORY.ASSESSMENT_ISSUE,
    priority: DEPT_REPORT_PRIORITY.NORMAL,
    projectId: '',
    message: '',
  });

  const myProjects = useMemo(
    () => projects.filter((project) => (currentUser.role === ROLES.ADVISOR
      ? project.advisorId === currentUser.id
      : project.examinerId === currentUser.id)),
    [projects, currentUser],
  );

  const visibleReports = useMemo(() => {
    const mine = isAdmin
      ? departmentReports
      : departmentReports.filter((report) => report.senderId === currentUser.id);
    return mine
      .filter((report) => statusFilter === 'all' || report.status === statusFilter)
      .filter((report) => categoryFilter === 'all' || report.category === categoryFilter)
      .filter((report) => priorityFilter === 'all' || report.priority === priorityFilter)
      .slice()
      .sort((a, b) => String(b.updatedAt ?? b.createdAt).localeCompare(String(a.updatedAt ?? a.createdAt)));
  }, [departmentReports, isAdmin, currentUser.id, statusFilter, categoryFilter, priorityFilter]);

  const selected = visibleReports.find((report) => report.id === selectedId)
    ?? departmentReports.find((report) => report.id === selectedId)
    ?? null;

  const userName = (id, fallback) => fallback?.name
    ?? users.find((user) => user.id === id)?.name
    ?? 'Unknown user';
  const projectTitle = (report) => report.project?.title
    ?? projects.find((project) => project.id === report.projectId)?.title
    ?? null;

  const submitReport = async () => {
    if (!form.subject.trim()) { toast.error('Enter a subject for the report.'); return; }
    if (!form.message.trim()) { toast.error('Write a message for the department admin.'); return; }
    setBusy(true);
    const result = await createDepartmentReport({
      subject: form.subject.trim(),
      category: form.category,
      priority: form.priority,
      projectId: form.projectId || null,
      message: form.message.trim(),
    }, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Report sent to the department admin.');
    setForm({
      subject: '',
      category: DEPT_REPORT_CATEGORY.ASSESSMENT_ISSUE,
      priority: DEPT_REPORT_PRIORITY.NORMAL,
      projectId: '',
      message: '',
    });
    setShowForm(false);
    if (result.data?.id) setSelectedId(result.data.id);
  };

  const submitReply = async () => {
    if (!selected || !replyBody.trim()) return;
    setBusy(true);
    const result = await replyDepartmentReport(selected.id, replyBody.trim(), currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    setReplyBody('');
    toast.success('Reply sent.');
  };

  const changeStatus = async (status) => {
    if (!selected) return;
    setBusy(true);
    const result = await setDepartmentReportStatus(selected.id, status, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(`Report marked ${DEPT_REPORT_STATUS_LABELS[status].toLowerCase()}.`);
  };

  return <>
    <PageHeader
      eyebrow="Department communication"
      title={isAdmin ? 'Department Reports' : 'Reports to Department'}
      description={isAdmin
        ? 'Reports and messages from advisors and examiners. Reply in the thread and mark each report open, in progress, or resolved.'
        : 'Report assessment, schedule, document or student-group issues directly to the department admin and follow their replies here.'}
      actions={canSend && (
        <Button onClick={() => setShowForm((value) => !value)}>
          <Plus className="size-4" aria-hidden="true" />New report
        </Button>
      )}
    />

    {canSend && showForm && (
      <Card className="mb-5">
        <CardHeader>
          <CardTitle>New report to department admin</CardTitle>
          <CardDescription>The department admin is notified as soon as you send this.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Subject" htmlFor="dept-report-subject" required>
            <Input
              id="dept-report-subject"
              value={form.subject}
              maxLength={160}
              placeholder="e.g. Examiner unavailable for Senior II defense"
              onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category" htmlFor="dept-report-category">
              <Select
                id="dept-report-category"
                value={form.category}
                onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
              >
                {Object.values(DEPT_REPORT_CATEGORY).map((category) => (
                  <option key={category} value={category}>{DEPT_REPORT_CATEGORY_LABELS[category]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="dept-report-priority">
              <Select
                id="dept-report-priority"
                value={form.priority}
                onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
              >
                {Object.values(DEPT_REPORT_PRIORITY).map((priority) => (
                  <option key={priority} value={priority}>{DEPT_REPORT_PRIORITY_LABELS[priority]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Related project (optional)" htmlFor="dept-report-project">
              <Select
                id="dept-report-project"
                value={form.projectId}
                onChange={(event) => setForm((current) => ({ ...current, projectId: event.target.value }))}
              >
                <option value="">No specific project</option>
                {myProjects.map((project) => (
                  <option key={project.id} value={project.id}>{project.title}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Message" htmlFor="dept-report-message" required>
            <Textarea
              id="dept-report-message"
              rows={4}
              maxLength={5000}
              placeholder="Explain the issue and what you need from the department."
              value={form.message}
              onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
            />
          </Field>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button loading={busy} onClick={submitReport}>
              <Send className="size-4" aria-hidden="true" />Send report
            </Button>
          </div>
        </CardContent>
      </Card>
    )}

    <Card className="mb-5"><CardContent standalone>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status" htmlFor="dept-filter-status">
          <Select id="dept-filter-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All statuses</option>
            {Object.values(DEPT_REPORT_STATUS).map((status) => (
              <option key={status} value={status}>{DEPT_REPORT_STATUS_LABELS[status]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="dept-filter-category">
          <Select id="dept-filter-category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="all">All categories</option>
            {Object.values(DEPT_REPORT_CATEGORY).map((category) => (
              <option key={category} value={category}>{DEPT_REPORT_CATEGORY_LABELS[category]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="dept-filter-priority">
          <Select id="dept-filter-priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
            <option value="all">All priorities</option>
            {Object.values(DEPT_REPORT_PRIORITY).map((priority) => (
              <option key={priority} value={priority}>{DEPT_REPORT_PRIORITY_LABELS[priority]}</option>
            ))}
          </Select>
        </Field>
      </div>
    </CardContent></Card>

    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3">
        {visibleReports.map((report) => (
          <Card key={report.id} className={selected?.id === report.id ? 'ring-2 ring-primary/40' : ''}>
            <CardContent standalone>
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => setSelectedId(report.id)}
                aria-pressed={selected?.id === report.id}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{report.subject}</span>
                  <StatusBadge status={DEPT_REPORT_STATUS_LABELS[report.status] ?? report.status} />
                  <StatusBadge status={DEPT_REPORT_PRIORITY_LABELS[report.priority] ?? report.priority} />
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {DEPT_REPORT_CATEGORY_LABELS[report.category] ?? report.category}
                  {' · '}{userName(report.senderId, report.sender)}
                  {' ('}{ROLE_LABELS[report.senderRole] ?? report.senderRole}{')'}
                  {' · '}{formatDateTime(report.updatedAt ?? report.createdAt)}
                </span>
                {projectTitle(report) && (
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{projectTitle(report)}</span>
                )}
                <span className="mt-2 line-clamp-2 block text-sm text-muted-foreground">{report.message}</span>
                <span className="mt-2 block text-xs text-muted-foreground">
                  {(report.replies ?? []).length} repl{(report.replies ?? []).length === 1 ? 'y' : 'ies'}
                </span>
              </button>
            </CardContent>
          </Card>
        ))}
        {!visibleReports.length && (
          <Card>
            <EmptyState
              icon={isAdmin ? Inbox : Flag}
              title={loading ? 'Loading reports…' : 'No department reports'}
              description={isAdmin
                ? 'Reports from advisors and examiners will appear here.'
                : 'You have not sent any reports yet. Use “New report” to contact the department admin.'}
            />
          </Card>
        )}
      </div>

      <div>
        {selected ? (
          <Card>
            <CardHeader
              action={isAdmin && (
                <Field label="Status" htmlFor="dept-report-status" className="w-40">
                  <Select
                    id="dept-report-status"
                    value={selected.status}
                    disabled={busy}
                    onChange={(event) => changeStatus(event.target.value)}
                  >
                    {Object.values(DEPT_REPORT_STATUS).map((status) => (
                      <option key={status} value={status}>{DEPT_REPORT_STATUS_LABELS[status]}</option>
                    ))}
                  </Select>
                </Field>
              )}
            >
              <CardTitle>{selected.subject}</CardTitle>
              <CardDescription>
                {DEPT_REPORT_CATEGORY_LABELS[selected.category] ?? selected.category}
                {' · '}{DEPT_REPORT_PRIORITY_LABELS[selected.priority] ?? selected.priority} priority
                {' · '}{DEPT_REPORT_STATUS_LABELS[selected.status] ?? selected.status}
                {projectTitle(selected) ? ` · ${projectTitle(selected)}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ThreadMessage
                name={userName(selected.senderId, selected.sender)}
                role={ROLE_LABELS[selected.senderRole] ?? selected.senderRole}
                user={selected.sender ?? users.find((user) => user.id === selected.senderId)}
                date={selected.createdAt}
                body={selected.message}
              />
              {(selected.replies ?? []).map((reply) => (
                <ThreadMessage
                  key={reply.id}
                  name={userName(reply.authorId, reply.author)}
                  role={ROLE_LABELS[reply.author?.role ?? users.find((user) => user.id === reply.authorId)?.role] ?? ''}
                  user={reply.author ?? users.find((user) => user.id === reply.authorId)}
                  date={reply.createdAt}
                  body={reply.body}
                />
              ))}

              <div className="border-t border-border pt-4">
                <Field label="Reply" htmlFor="dept-report-reply">
                  <Textarea
                    id="dept-report-reply"
                    rows={3}
                    maxLength={5000}
                    placeholder={isAdmin
                      ? 'Reply to the advisor/examiner…'
                      : 'Add more information for the department admin…'}
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.target.value)}
                  />
                </Field>
                <div className="mt-3 flex justify-end">
                  <Button loading={busy} disabled={!replyBody.trim()} onClick={submitReply}>
                    <Send className="size-4" aria-hidden="true" />Send reply
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={Inbox}
              title="Select a report"
              description="Choose a report from the list to read the full thread and reply."
            />
          </Card>
        )}
      </div>
    </div>
  </>;
}

function ThreadMessage({ name, role, user, date, body }) {
  return (
    <div className="flex gap-3">
      <Avatar user={user ?? { name }} size="sm" />
      <div className="min-w-0 flex-1 rounded-lg border border-border/70 bg-surface/60 p-3">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{name}</span>
          {role && <Badge tone="neutral">{role}</Badge>}
          <span className="text-xs text-muted-foreground">{formatDateTime(date)}</span>
        </p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{body}</p>
      </div>
    </div>
  );
}

export default DepartmentReportsPage;
