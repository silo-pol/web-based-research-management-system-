import { useEffect, useState } from 'react';
import { Activity, Download, HardDrive, ShieldCheck, Trash2, Upload, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { DEPARTMENTS, ROLE_LABELS, ROLES, USER_STATUS } from '@/data/constants';
import { formatDateTime } from '@/lib/format';
import { parseUserCsv, userCsvTemplateHeaders } from '@/lib/userCsv';
import { PageHeader } from '@/components/layout/PageHeader';
import { UserCell } from '@/components/domain/UserCell';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { Table } from '@/components/ui/Table';

const MANAGEABLE_ROLES = [ROLES.STUDENT, ROLES.ADVISOR, ROLES.EXAMINER, ROLES.ADMIN];

export function SystemDashboard() {
  const { users, projects, documents, auditLogs } = useData();
  const activeUsers = users.filter((user) => user.status === USER_STATUS.ACTIVE).length;
  const roles = Object.values(ROLES).map((role) => ({ role, count: users.filter((user) => user.role === role).length }));
  const storageBytes = documents.reduce((sum, document) => sum + (document.fileSize ?? 0), 0);
  return <>
    <PageHeader title="System administration" description="Account, audit, and prototype system-health overview." />
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={Users} label="User accounts" value={users.length} detail={`${activeUsers} active`} />
      <Metric icon={Activity} label="Audit entries" value={auditLogs.length} detail="In-memory prototype log" />
      <Metric icon={HardDrive} label="Document metadata" value={documents.length} detail={`${(storageBytes / 1048576).toFixed(1)} MB recorded`} />
      <Metric icon={ShieldCheck} label="Availability" value="Demo" detail={`${projects.length} seeded projects`} />
    </div>
    <div className="grid gap-5 lg:grid-cols-2"><Card><CardHeader><CardTitle>Accounts by role</CardTitle></CardHeader><CardContent className="space-y-3">{roles.map(({ role, count }) => <div className="flex items-center justify-between" key={role}><span className="text-sm">{ROLE_LABELS[role]}</span><Badge tone="neutral">{count}</Badge></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>Recent audit activity</CardTitle></CardHeader><CardContent className="space-y-3">{auditLogs.slice(0, 6).map((entry) => <div className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-0" key={entry.id}><div><p className="text-sm">{entry.detail}</p><p className="text-xs text-muted-foreground">{entry.entityType} · {formatDateTime(entry.timestamp)}</p></div><StatusBadge status={entry.action} /></div>)}</CardContent></Card>
    </div>
  </>;
}

export function UserManagementPage() {
  const { currentUser } = useAuth();
  const { users, settings, addUser, addUsers, updateUser, setUserStatus, deleteUserAccount, updateDepartments } = useData();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('All');
  const [status, setStatus] = useState('All');
  const [editing, setEditing] = useState(null);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [pendingDeletion, setPendingDeletion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRole, setImportRole] = useState(ROLES.STUDENT);
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [newDepartment, setNewDepartment] = useState('');
  const departments = settings?.departments ?? DEPARTMENTS;
  const emptyForm = { name: '', email: '', idNumber: '', department: departments[0] ?? '', role: ROLES.STUDENT, password: 'Temp@1234', expertise: '', capacity: '' };
  const [form, setForm] = useState(emptyForm);
  const filtered = users.filter((user) => (role === 'All' || user.role === role) && (status === 'All' || user.status === status) && `${user.name} ${user.email} ${user.idNumber ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const openAdd = () => { setEditing({ mode: 'add' }); setForm({ ...emptyForm, department: departments[0] ?? '' }); };
  const openEdit = (user) => { setEditing({ mode: 'edit', user }); setForm({ name: user.name, email: user.email, idNumber: user.idNumber ?? '', department: user.department ?? departments[0] ?? '', role: user.role, password: '', expertise: (user.expertise ?? []).join(', '), capacity: user.capacity ?? '' }); };
  const resetImport = () => {
    setImportOpen(false);
    setImportRows([]);
    setImportFileName('');
    setImportError('');
    setImportResult(null);
  };
  const selectCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportFileName(file.name);
    setImportRows([]);
    setImportResult(null);
    setImportError('');
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setImportError('Choose a .csv file.');
      return;
    }
    try {
      const parsed = parseUserCsv(await file.text());
      if (parsed.error) {
        setImportError(parsed.error);
        return;
      }
      setImportRows(parsed.rows);
    } catch (error) {
      setImportError(error instanceof Error ? `Could not read the CSV file: ${error.message}` : 'Could not read the CSV file.');
    }
  };
  const downloadTemplate = () => {
    const headers = userCsvTemplateHeaders(importRole);
    const blob = new Blob([`${headers.join(',')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `researchhub-${importRole}-users-template.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const importCsv = async () => {
    setImportBusy(true);
    const result = await addUsers(importRows.map(({ rowNumber, user }) => ({
      rowNumber,
      user: {
        ...user,
        role: importRole,
        capacity: user.capacity === '' ? null : user.capacity,
      },
    })), currentUser.id);
    setImportBusy(false);
    setImportResult(result);
    if (result.ok) {
      toast.success(`${result.created.length} account${result.created.length === 1 ? '' : 's'} imported${result.errors.length ? `; ${result.errors.length} row${result.errors.length === 1 ? '' : 's'} need attention` : ''}.`);
    } else {
      toast.error(result.error);
    }
  };
  const saveUser = async (event) => {
    event.preventDefault();
    setBusy(true);
    const payload = { ...form, expertise: form.expertise.split(',').map((item) => item.trim()).filter(Boolean), capacity: form.capacity === '' ? null : Number(form.capacity) };
    const result = editing.mode === 'add' ? await addUser(payload, currentUser.id) : await updateUser(editing.user.id, payload, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(editing.mode === 'add' ? 'User account created.' : 'User account updated.');
    setEditing(null);
  };
  const changeStatus = async () => {
    if (!pendingStatus) return;
    setBusy(true);
    const next = pendingStatus.user.status === USER_STATUS.ACTIVE ? USER_STATUS.INACTIVE : USER_STATUS.ACTIVE;
    const result = await setUserStatus(pendingStatus.user.id, next, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(`Account ${next.toLowerCase()}.`);
    setPendingStatus(null);
  };
  const deleteAccount = async () => {
    if (!pendingDeletion) return;
    setBusy(true);
    const result = await deleteUserAccount(pendingDeletion.id, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(`${pendingDeletion.name}'s sign-in account was deleted. Academic and audit records are retained.`);
    setPendingDeletion(null);
  };
  const addDepartment = async () => {
    const trimmed = newDepartment.trim();
    if (!trimmed) return;
    const nextList = Array.from(new Set([...departments, trimmed]));
    const result = await updateDepartments(nextList, currentUser.id);
    if (!result.ok) { toast.error(result.error); return; }
    setNewDepartment('');
    toast.success('Department added to the system list.');
  };
  const removeDepartment = async (department) => {
    const nextList = departments.filter((item) => item !== department);
    if (nextList.length === 0) {
      toast.error('You must keep at least one department in the catalog.');
      return;
    }
    const result = await updateDepartments(nextList, currentUser.id);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(`Department removed: ${department}.`);
  };
  const columns = [
    { key: 'user', label: 'User' },
    { key: 'role', label: 'Role' },
    { key: 'status', label: 'Status' },
    { key: 'lastLogin', label: 'Last login' },
    { key: 'actions', label: 'Actions' },
  ];
  return <>
    <PageHeader title="User management" description="Create, update, deactivate, reactivate, or delete user sign-in accounts. Deleted accounts retain their academic and audit records." actions={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="size-4" />Import CSV</Button><Button onClick={openAdd}>Add user</Button></div>} />
    <div className="mb-4 grid gap-3 sm:grid-cols-3"><Input aria-label="Search users" placeholder="Search name, email, ID" value={query} onChange={(event) => setQuery(event.target.value)} /><Select aria-label="Filter role" value={role} onChange={(event) => setRole(event.target.value)}><option>All</option>{Object.values(ROLES).map((item) => <option value={item} key={item}>{ROLE_LABELS[item]}</option>)}</Select><Select aria-label="Filter status" value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option>{Object.values(USER_STATUS).map((item) => <option key={item}>{item}</option>)}</Select></div>
    <Card className="mb-5"><CardHeader><CardTitle>Department catalog</CardTitle></CardHeader><CardContent className="space-y-4"><div className="flex flex-wrap gap-2">
      <Input aria-label="New department name" placeholder="Add department" value={newDepartment} onChange={(event) => setNewDepartment(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addDepartment(); } }} />
      <Button variant="outline" onClick={addDepartment}>Add department</Button>
    </div><div className="flex flex-wrap gap-2">{departments.map((department) => <Badge key={department} tone="neutral" className="flex items-center gap-2">{department}{departments.length > 1 && <button type="button" aria-label={`Remove ${department}`} className="text-muted-foreground transition hover:text-danger" onClick={() => removeDepartment(department)}>×</button>}</Badge>)}</div></CardContent></Card>
    <Card><CardContent standalone><Table columns={columns} rows={filtered} pageSize={10} renderCell={(user, key) => {
      if (key === 'user') return <UserCell user={user} secondary={`${user.email}${user.idNumber ? ` · ${user.idNumber}` : ''}`} />;
      if (key === 'role') return ROLE_LABELS[user.role];
      if (key === 'status') return <StatusBadge status={user.status} />;
      if (key === 'lastLogin') return formatDateTime(user.lastLogin);
      if (key === 'actions') return <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={user.status === USER_STATUS.DELETED} onClick={() => openEdit(user)}>Edit</Button><Button size="sm" variant="ghost" disabled={user.id === currentUser.id || user.status === USER_STATUS.DELETED} onClick={() => setPendingStatus({ user })}>{user.status === USER_STATUS.DELETED ? 'Deleted' : user.status === USER_STATUS.ACTIVE ? 'Deactivate' : 'Activate'}</Button><Button size="sm" variant="danger" disabled={user.id === currentUser.id || user.role === ROLES.SYSADMIN || user.status === USER_STATUS.DELETED} onClick={() => setPendingDeletion(user)}><Trash2 className="size-3.5" />Delete</Button></div>;
      return '—';
    }} empty={<EmptyState icon={Users} title="No users match" description="Try changing your search or filters." />} /></CardContent></Card>
    <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.mode === 'add' ? 'Create user account' : 'Edit user account'} description="Account changes are applied to the in-memory prototype data." footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" form="user-form" loading={busy}>{editing?.mode === 'add' ? 'Create account' : 'Save changes'}</Button></>}>
      <form id="user-form" onSubmit={saveUser} className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Full name" htmlFor="user-name" required><Input id="user-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
        <Field label="Email address" htmlFor="user-email" required><Input id="user-email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
        <Field label="Institutional ID" htmlFor="user-id"><Input id="user-id" value={form.idNumber} onChange={(event) => setForm({ ...form, idNumber: event.target.value })} /></Field>
        <Field label="Role" htmlFor="user-role"><Select id="user-role" disabled={editing?.mode === 'edit' && editing.user.role === ROLES.SYSADMIN} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{editing?.mode === 'edit' && editing.user.role === ROLES.SYSADMIN && <option value={ROLES.SYSADMIN}>{ROLE_LABELS[ROLES.SYSADMIN]}</option>}{MANAGEABLE_ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}</Select></Field>
        <Field label="Department" htmlFor="user-department"><Select id="user-department" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>{departments.map((item) => <option key={item}>{item}</option>)}</Select></Field>
        {form.role === ROLES.ADVISOR && <>
          <Field label="Capacity" htmlFor="user-capacity"><Input id="user-capacity" type="number" min="1" value={form.capacity} onChange={(event) => setForm({ ...form, capacity: event.target.value })} /></Field>
          <Field className="sm:col-span-2" label="Expertise (comma-separated)" htmlFor="user-expertise"><Textarea id="user-expertise" rows={2} value={form.expertise} onChange={(event) => setForm({ ...form, expertise: event.target.value })} /></Field>
        </>}
        {editing?.mode === 'add' && <Field className="sm:col-span-2" label="Temporary demo password" htmlFor="user-password" hint="This is mock data only; no credentials are sent or stored securely."><Input id="user-password" required minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></Field>}
      </form>
    </Modal>
    <Modal open={Boolean(pendingStatus)} onClose={() => setPendingStatus(null)} title={`${pendingStatus?.user.status === USER_STATUS.ACTIVE ? 'Deactivate' : 'Activate'} account?`} description={`${pendingStatus?.user.name} will be ${pendingStatus?.user.status === USER_STATUS.ACTIVE ? 'unable to sign in' : 'able to sign in'} in the demo.`} footer={<><Button variant="outline" onClick={() => setPendingStatus(null)}>Cancel</Button><Button loading={busy} onClick={changeStatus}>Confirm</Button></>}><p className="text-sm text-muted-foreground">This action is recorded in the in-memory audit log. You cannot deactivate your own account.</p></Modal>
    <Modal open={Boolean(pendingDeletion)} onClose={() => setPendingDeletion(null)} title="Delete user account?" description={`Delete sign-in access for ${pendingDeletion?.name}?`} footer={<><Button variant="outline" onClick={() => setPendingDeletion(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={deleteAccount}>Delete account</Button></>}><p className="text-sm text-muted-foreground">This account will no longer be able to sign in and cannot be reactivated. The user's name and existing project, grade, message, and audit records will be retained.</p></Modal>
    <Modal open={importOpen} onClose={resetImport} title="Import users from CSV" description="Import a list of accounts with one role. System Administrator accounts are managed separately." size="lg" footer={<><Button variant="outline" onClick={resetImport}>Close</Button><Button onClick={importCsv} loading={importBusy} disabled={!importRows.length || importBusy || Boolean(importResult)}>Import {importRows.length || ''} users</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Role for this CSV" htmlFor="csv-user-role"><Select id="csv-user-role" value={importRole} onChange={(event) => { setImportRole(event.target.value); setImportResult(null); }} disabled={importBusy || Boolean(importResult)}>{MANAGEABLE_ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}</Select></Field>
          <div className="flex items-end"><Button type="button" variant="outline" onClick={downloadTemplate}><Download className="size-4" />Download {ROLE_LABELS[importRole]} template</Button></div>
        </div>
        <Field label="CSV file" htmlFor="users-csv" hint="Use UTF-8 comma-separated CSV. Name and email are required; other columns are optional.">
          <Input id="users-csv" type="file" accept=".csv,text/csv" onChange={selectCsv} disabled={importBusy} />
        </Field>
        {importFileName && <p className="text-xs text-muted-foreground">Selected file: {importFileName}</p>}
        <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          <p>Expected headers: <code>{userCsvTemplateHeaders(importRole).join(',')}</code></p>
          <p className="mt-1">Blank passwords are set to the temporary demo password <code>Temp@1234</code>. Tell users to change it after signing in. Advisor expertise values may be separated with semicolons.</p>
        </div>
        {importError && <p role="alert" className="text-sm text-danger">{importError}</p>}
        {importRows.length > 0 && !importResult && <div className="space-y-2">
          <p className="text-sm font-medium">{importRows.length} row{importRows.length === 1 ? '' : 's'} ready for preview. The selected role, {ROLE_LABELS[importRole]}, will be assigned to every row.</p>
          <div className="max-h-52 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-muted text-xs"><tr><th className="p-2">CSV row</th><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">ID</th></tr></thead>
              <tbody>{importRows.slice(0, 8).map(({ rowNumber, user }) => <tr className="border-t border-border" key={`${rowNumber}-${user.email}`}><td className="p-2">{rowNumber}</td><td className="p-2">{user.name || '—'}</td><td className="p-2">{user.email || '—'}</td><td className="p-2">{user.idNumber || '—'}</td></tr>)}</tbody>
            </table>
          </div>
          {importRows.length > 8 && <p className="text-xs text-muted-foreground">Showing the first 8 rows; all {importRows.length} rows will be checked on import.</p>}
        </div>}
        {importResult && <div className="space-y-3" role="status">
          <p className="text-sm font-semibold">{importResult.created?.length ?? 0} imported · {importResult.errors?.length ?? 0} rejected</p>
          {importResult.error && <p role="alert" className="text-sm text-danger">{importResult.error}</p>}
          {importResult.errors?.length > 0 && <div className="max-h-48 overflow-auto rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium">Correct these CSV rows and import them in a new attempt:</p>
            <ul className="space-y-1 text-sm text-danger">{importResult.errors.slice(0, 30).map((item) => <li key={`${item.rowNumber}-${item.message}`}>Row {item.rowNumber}: {item.message}</li>)}</ul>
            {importResult.errors.length > 30 && <p className="mt-2 text-xs text-muted-foreground">And {importResult.errors.length - 30} more rejected rows.</p>}
          </div>}
          {importResult.ok && <p className="text-xs text-muted-foreground">Imported accounts are active immediately. Data is held in the local demo state and resets when the app reloads.</p>}
        </div>}
      </div>
    </Modal>
  </>;
}

export function AuditLogsPage() {
  const { users, auditLogs } = useData();
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('All');
  const [entityType, setEntityType] = useState('All');
  const [actorId, setActorId] = useState('All');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filtered = auditLogs.filter((entry) => (action === 'All' || entry.action === action) && (entityType === 'All' || entry.entityType === entityType) && (actorId === 'All' || entry.userId === actorId) && (!from || entry.timestamp.slice(0, 10) >= from) && (!to || entry.timestamp.slice(0, 10) <= to) && `${entry.detail} ${entry.entityId}`.toLowerCase().includes(query.toLowerCase()));
  const actions = [...new Set(auditLogs.map((entry) => entry.action))];
  const entities = [...new Set(auditLogs.map((entry) => entry.entityType))];
  const columns = [{ key: 'timestamp', label: 'Time' }, { key: 'actor', label: 'User' }, { key: 'action', label: 'Action' }, { key: 'entity', label: 'Entity' }, { key: 'detail', label: 'Details' }];
  return <>
    <PageHeader title="Audit logs" description="Append-only activity history for important prototype actions." />
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><Input aria-label="Search audit entries" placeholder="Search details or record ID" value={query} onChange={(event) => setQuery(event.target.value)} /><Select aria-label="Filter action" value={action} onChange={(event) => setAction(event.target.value)}><option>All</option>{actions.map((item) => <option key={item}>{item}</option>)}</Select><Select aria-label="Filter entity" value={entityType} onChange={(event) => setEntityType(event.target.value)}><option>All</option>{entities.map((item) => <option key={item}>{item}</option>)}</Select><Select aria-label="Filter user" value={actorId} onChange={(event) => setActorId(event.target.value)}><option>All</option>{users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</Select><Input aria-label="Audit entries from date" type="date" max={to || undefined} value={from} onChange={(event) => setFrom(event.target.value)} /><Input aria-label="Audit entries to date" type="date" min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} /></div>
    <Card><CardContent standalone><Table columns={columns} rows={filtered} pageSize={12} renderCell={(entry, key) => {
      if (key === 'timestamp') return formatDateTime(entry.timestamp);
      if (key === 'actor') return <UserCell user={users.find((user) => user.id === entry.userId)} />;
      if (key === 'action') return <StatusBadge status={entry.action} />;
      if (key === 'entity') return <span className="text-xs">{entry.entityType} · {entry.entityId}</span>;
      if (key === 'detail') return <span className="text-sm">{entry.detail}</span>;
      return '—';
    }} empty={<EmptyState icon={Activity} title="No audit entries match" description="Try widening the filters." />} /></CardContent></Card>
    <p className="mt-3 text-xs text-muted-foreground">Audit entries are read-only in this interface. Data is held in memory and resets when the page reloads.</p>
  </>;
}

export function SystemSettingsPage() {
  const { currentUser } = useAuth();
  const { settings, updateSettings } = useData();
  const toast = useToast();
  const [form, setForm] = useState(() => ({ ...settings, allowedFileTypes: settings.allowedFileTypes.join(', ') }));
  const [busy, setBusy] = useState(false);
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const save = async (event) => {
    event.preventDefault();
    const maxFileSizeMb = Number(form.maxFileSizeMb);
    const sessionTimeoutMinutes = Number(form.sessionTimeoutMinutes);
    const maxLoginAttempts = Number(form.maxLoginAttempts);
    if (![maxFileSizeMb, sessionTimeoutMinutes, maxLoginAttempts].every((value) => Number.isFinite(value) && value > 0)) { toast.error('Numeric settings must be positive values.'); return; }
    setBusy(true);
    const result = await updateSettings({ ...form, maxFileSizeMb, sessionTimeoutMinutes, maxLoginAttempts, gradingWeights: { advisor: 50, examiner: 50 }, allowedFileTypes: form.allowedFileTypes.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean) }, currentUser.id);
    setBusy(false);
    if (!result.ok) toast.error(result.error);
    else toast.success('Settings saved to the in-memory prototype.');
  };
  return <>
    <PageHeader title="System settings" description="Review and edit simulated system configuration. These values are not connected to an external server." />
    <Card><CardContent standalone><form onSubmit={save} className="space-y-6">
      <section><h2 className="mb-3 text-sm font-semibold">Authentication and session</h2><div className="grid gap-4 sm:grid-cols-3">
        <Field label="Session timeout (minutes)" htmlFor="session-timeout"><Input id="session-timeout" type="number" min="1" value={form.sessionTimeoutMinutes} onChange={update('sessionTimeoutMinutes')} /></Field>
        <Field label="Maximum login attempts" htmlFor="login-attempts"><Input id="login-attempts" type="number" min="1" value={form.maxLoginAttempts} onChange={update('maxLoginAttempts')} /></Field>
        <Field label="Minimum password length" htmlFor="password-length"><Input id="password-length" type="number" min="8" value={form.passwordMinLength} onChange={update('passwordMinLength')} /></Field>
      </div></section>
      <section><h2 className="mb-3 text-sm font-semibold">Document policy</h2><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Maximum file size (MB)" htmlFor="file-size"><Input id="file-size" type="number" min="1" value={form.maxFileSizeMb} onChange={update('maxFileSizeMb')} /></Field>
        <Field label="Allowed extensions (comma-separated)" htmlFor="file-types"><Input id="file-types" value={form.allowedFileTypes} onChange={update('allowedFileTypes')} /></Field>
      </div></section>
      <section><h2 className="mb-3 text-sm font-semibold">Assessment weighting</h2><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Advisor maximum marks (OF/SMU/013)" htmlFor="advisor-weight" hint="Attendance 15% + Document 35%"><Input id="advisor-weight" type="number" value={50} disabled readOnly /></Field>
        <Field label="Examiner maximum marks (OF/UGP/014)" htmlFor="examiner-weight" hint="Presentation 15% + Document 35%"><Input id="examiner-weight" type="number" value={50} disabled readOnly /></Field>
      </div><p className="mt-2 text-xs text-muted-foreground">Fixed by the official St. Mary&rsquo;s University evaluation forms: advisor 50 + examiner 50 = 100%, with a letter grade. These weights cannot be changed.</p></section>
      <section><h2 className="mb-3 text-sm font-semibold">Backup schedule</h2><div className="grid gap-4 sm:grid-cols-3">
        <Field label="Schedule" htmlFor="backup-schedule"><Select id="backup-schedule" value={form.backupSchedule} onChange={update('backupSchedule')}><option>Daily</option><option>Weekly</option><option>Monthly</option></Select></Field>
        <Field label="Backup time" htmlFor="backup-time"><Input id="backup-time" type="time" value={form.backupTime} onChange={update('backupTime')} /></Field>
        <Field label="Retention (days)" htmlFor="backup-retention"><Input id="backup-retention" type="number" min="1" value={form.backupRetentionDays} onChange={update('backupRetentionDays')} /></Field>
      </div></section>
      <section><h2 className="mb-3 text-sm font-semibold">Notification services (display only)</h2><div className="space-y-3">{[['emailNotifications', 'Email notifications enabled'], ['deadlineReminders', 'Deadline reminders enabled'], ['smtpSecure', 'Secure SMTP configured']].map(([key, label]) => <label className="flex items-center justify-between gap-3 text-sm" key={key}><span>{label}</span><input type="checkbox" checked={Boolean(form[key])} onChange={update(key)} className="size-4 accent-primary" /></label>)}</div></section>
      <div className="rounded-lg bg-warning-soft p-3 text-xs text-warning">Prototype limitation: settings, users, audit events, and files are client-side mock data. Saving here does not configure authentication services, SMTP, backups, or server storage.</div>
      <Button type="submit" loading={busy}>Save settings</Button>
    </form></CardContent></Card>
    <ClearGroupChatsPanel />
  </>;
}

function ClearGroupChatsPanel() {
  const { currentUser } = useAuth();
  const { getChatClearPreview, exportChatArchive, clearGroupChats } = useData();
  const toast = useToast();
  const [scope, setScope] = useState('completed');
  const [preview, setPreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => {
    let active = true;
    setPreviewBusy(true);
    setConfirmation('');
    getChatClearPreview(scope, currentUser.id).then((result) => {
      if (!active) return;
      setPreviewBusy(false);
      if (result.ok) setPreview(result.data);
      else { setPreview(null); toast.error(result.error); }
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, currentUser.id]);

  const downloadArchive = async () => {
    setArchiveBusy(true);
    const result = await exportChatArchive(scope, currentUser.id);
    setArchiveBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `researchhub-chat-archive-${scope}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Chat archive downloaded. Keep it somewhere safe before clearing.');
  };

  const clear = async () => {
    setClearBusy(true);
    const result = await clearGroupChats(scope, confirmation, currentUser.id);
    setClearBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(`Cleared ${result.data.deletedMessages} messages from ${result.data.chatCount} group chats.`);
    setConfirmation('');
    const refreshed = await getChatClearPreview(scope, currentUser.id);
    if (refreshed.ok) setPreview(refreshed.data);
  };

  const canClear = confirmation === 'CLEAR' && preview && preview.messageCount > 0 && !clearBusy;
  return <Card className="mt-5 border-danger/40">
    <CardHeader><CardTitle>Clear group chats (end of semester)</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Advisors and examiners cannot delete or hide project group chats — chats stay for the whole semester.
        When the semester has actually ended, a system admin clears them here, manually. There is no automatic
        semester end date, so prolonging or shortening a semester needs no configuration change: clear whenever
        it truly ends. Clearing permanently deletes the messages from the database and from everyone&rsquo;s chat
        lists. Department reports and AI chat history are not touched.
      </p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Scope</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="chat-clear-scope" value="completed" checked={scope === 'completed'} onChange={() => setScope('completed')} className="mt-1 size-4 accent-primary" />
          <span><span className="font-medium">Completed / closed projects only</span><span className="block text-xs text-muted-foreground">Recommended at semester end. Chats for projects still in progress are kept.</span></span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="chat-clear-scope" value="all" checked={scope === 'all'} onChange={() => setScope('all')} className="mt-1 size-4 accent-primary" />
          <span><span className="font-medium">All project group chats</span><span className="block text-xs text-muted-foreground">Every advisor and examiner group chat, including in-progress projects.</span></span>
        </label>
      </fieldset>
      <div className="rounded-lg bg-muted p-3 text-sm" aria-live="polite">
        {previewBusy || !preview
          ? 'Loading counts…'
          : <><span className="font-semibold tabular-nums">{preview.messageCount}</span> messages in <span className="font-semibold tabular-nums">{preview.chatCount}</span> group chats across <span className="font-semibold tabular-nums">{preview.projectCount}</span> projects will be deleted, affecting <span className="font-semibold tabular-nums">{preview.affectedUserCount}</span> users.
            {preview.projects.length > 0 && <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">{preview.projects.map((project) => <li key={project.id} className="flex justify-between gap-3"><span className="min-w-0 truncate">{project.title} · {project.status}</span><span className="shrink-0 tabular-nums">{project.messageCount} messages</span></li>)}</ul>}
          </>}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="outline" loading={archiveBusy} onClick={downloadArchive}><Download className="size-4" />Download archive first</Button>
        <Field label="Type CLEAR to confirm" htmlFor="chat-clear-confirmation" hint="This cannot be undone.">
          <Input id="chat-clear-confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="CLEAR" autoComplete="off" />
        </Field>
        <Button type="button" variant="danger" loading={clearBusy} disabled={!canClear} onClick={clear}><Trash2 className="size-4" />Clear group chats</Button>
      </div>
      <p className="text-xs text-muted-foreground">Affected students, advisors and examiners get one notification, and the clearing is recorded in the audit log with your name, the scope and the counts.</p>
    </CardContent>
  </Card>;
}

function Metric({ icon: Icon, label, value, detail }) {
  return <Card className="p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-primary-soft p-2 text-primary"><Icon className="size-4" /></span><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p><p className="text-[11px] text-muted-foreground">{detail}</p></div></div></Card>;
}
