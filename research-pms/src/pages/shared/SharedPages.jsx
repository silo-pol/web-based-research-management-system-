import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CalendarPlus, CheckCheck, ChevronDown, Mail, Paperclip, Pin, PinOff, Send, Settings as SettingsIcon, Trash2, UserRound, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useSocket } from '@/context/SocketContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { VideoConference } from '@/components/ai/VideoConference';
import { authService, messageService } from '@/lib/apiService';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { NotificationItem } from '@/components/domain/NotificationItem';
import { UserCell } from '@/components/domain/UserCell';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROLE_LABELS, ROLES, USER_STATUS } from '@/data/constants';
import { getPasswordChecks, isPasswordValid } from '@/lib/validators';
import { dateGroupLabel, formatDateTime } from '@/lib/format';

export function NotFound() { return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md text-center"><p className="text-sm font-semibold text-primary">404 · NOT FOUND</p><h1 className="mt-2 text-3xl font-bold text-foreground">This page isn’t here</h1><p className="mt-2 text-sm text-muted-foreground">The link may be outdated, or you may not have access.</p><Link to="/app" className="mt-6 inline-block text-sm font-semibold text-primary">Return to workspace</Link></div></main>; }

export function NotificationsPage() { const { currentUser } = useAuth(); const { notifications, markNotificationRead, markAllNotificationsRead } = useData(); const [unreadOnly,setUnreadOnly]=useState(false); const mine=notifications.filter(n=>n.userId===currentUser.id&&(!unreadOnly||!n.isRead)); const groups=useMemo(()=>mine.reduce((all,item)=>{const key=dateGroupLabel(item.sentDate);(all[key]??=[]).push(item);return all;},{}),[mine]); return <><PageHeader title="Notifications" description="Approvals, feedback, reminders and project activity." actions={<><Button variant={unreadOnly?'primary':'outline'} onClick={()=>setUnreadOnly(v=>!v)}>{unreadOnly?'Unread only':'All activity'}</Button><Button variant="outline" leftIcon={CheckCheck} onClick={()=>markAllNotificationsRead(currentUser.id)}>Mark all read</Button></>} />{mine.length===0?<Card><EmptyState icon={Bell} title="You’re all caught up" description="New activity will appear here." /></Card>:<div className="space-y-5">{Object.entries(groups).map(([group,items])=><section key={group}><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</h2><Card><div className="divide-y divide-border">{items.map(notification=><NotificationItem key={notification.id} notification={notification} onRead={id=>markNotificationRead(id,currentUser.id)} />)}</div></Card></section>)}</div>}</>; }

export function MessagingPage() {
  const { currentUser } = useAuth();
  const { users, projects, messages: contextMessages, meetings, pinnedChats = [], hiddenChats = [], sendMessage, markMessagesRead, toggleChatPin, hideGroupChat, sendGroupMeetingAlert, saveGroupMeetingAttendance } = useData();
  const { socket, joinRoom, leaveRoom } = useSocket() || {};
  const toast = useToast();
  const [selectedRoomKey, setSelectedRoomKey] = useState('');
  const [chatToHide, setChatToHide] = useState(null);
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [meetingForm, setMeetingForm] = useState({ date: '', time: '', topic: '' });
  const [meetingBusy, setMeetingBusy] = useState(false);
  const [attendanceBusyId, setAttendanceBusyId] = useState(null);
  // Real-time extra messages from socket (not yet in DataContext)
  const [socketMessages, setSocketMessages] = useState([]);
  const allRooms = projects.flatMap((project) => {
    const isStudent = project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id);
    if (currentUser.role === ROLES.STUDENT && !isStudent) return [];
    if (currentUser.role === ROLES.ADVISOR && project.advisorId !== currentUser.id) return [];
    if (currentUser.role === ROLES.EXAMINER && project.examinerId !== currentUser.id) return [];
    if (![ROLES.STUDENT, ROLES.ADVISOR, ROLES.EXAMINER].includes(currentUser.role)) return [];
    const channels = currentUser.role === ROLES.STUDENT
      ? [ROLES.ADVISOR, ROLES.EXAMINER].filter((channel) => {
        const advisorId = channel === ROLES.ADVISOR ? project.advisorId : project.examinerId;
        return users.some((user) => user.id === advisorId && user.role === channel && user.status === USER_STATUS.ACTIVE);
      })
      : [currentUser.role];
    return channels.map((channel) => ({
      key: `${project.id}:${channel}`,
      project,
      channel,
      advisorId: channel === ROLES.ADVISOR ? project.advisorId : project.examinerId,
      isPinned: pinnedChats.some((item) => item.userId === currentUser.id && item.projectId === project.id && item.channel === channel),
    }));
  });
  const rooms = allRooms.filter((item) => {
    const hidden = hiddenChats.find((entry) => entry.userId === currentUser.id && entry.projectId === item.project.id && entry.channel === item.channel);
    if (!hidden) return true;
    return contextMessages.some((message) => message.projectId === item.project.id
      && message.channel === item.channel
      && message.fromId !== currentUser.id
      && message.createdAt > hidden.hiddenAt);
  }).sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.project.title.localeCompare(b.project.title));
  const room = rooms.find((item) => item.key === selectedRoomKey) ?? rooms[0] ?? null;
  // Merge DataContext messages with real-time socket messages
  const messages = useMemo(() => {
    const all = [...contextMessages, ...socketMessages];
    const seen = new Set();
    return all.filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; });
  }, [contextMessages, socketMessages]);
  const thread = room
    ? messages.filter((message) => message.projectId === room.project.id && message.channel === room.channel)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    : [];
  const groupIds = room ? [...new Set([room.project.ownerId, ...(room.project.memberIds ?? [])])] : [];
  const participants = room
    ? [...groupIds.map((id) => users.find((user) => user.id === id)).filter(Boolean), users.find((user) => user.id === room.advisorId)].filter(Boolean)
    : [];
  const studentChannels = room && currentUser.role === ROLES.STUDENT
    ? rooms.filter((item) => item.project.id === room.project.id)
    : [];
  const isAdvisor = room && currentUser.id === room.advisorId && currentUser.role === room.channel;
  const canManageRoom = isAdvisor && [ROLES.ADVISOR, ROLES.EXAMINER].includes(currentUser.role);
  const roomMeetings = room ? Object.values((meetings ?? []).filter((item) => item.projectId === room.project.id && item.meetingId)
    .reduce((groups, item) => {
      (groups[item.meetingId] ??= []).push(item);
      return groups;
    }, {})).sort((a, b) => `${b[0].date}T${b[0].time ?? '00:00'}`.localeCompare(`${a[0].date}T${a[0].time ?? '00:00'}`)) : [];

  // Socket: join/leave room + receive real-time messages
  useEffect(() => {
    if (!room || !socket) return;
    joinRoom?.(room.project.id, room.channel);
    const handleMsg = (msg) => {
      if (msg.projectId === room.project.id && msg.channel === room.channel) {
        setSocketMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
      }
    };
    socket.on('new-message', handleMsg);
    return () => {
      leaveRoom?.(room.project.id, room.channel);
      socket.off('new-message', handleMsg);
    };
  }, [room?.key, socket]);

  useEffect(() => {
    if (room) markMessagesRead(room.project.id, room.channel, currentUser.id);
  }, [room?.key, currentUser.id, markMessagesRead]);

  const submit = async (event) => {
    event.preventDefault();
    if (!room || (!body.trim() && !file)) return;
    const result = await sendMessage(room.project.id, room.channel, body, file, currentUser.id);
    if (!result.ok) { toast.error(result.error); return; }
    // Also persist to backend asynchronously (best-effort)
    messageService.send(room.project.id, room.channel, body, null).catch(() => {});
    setBody('');
    setFile(null);
    setFileInputKey((key) => key + 1);
  };
  const selectRoom = (item) => {
    setSelectedRoomKey(item.key);
    markMessagesRead(item.project.id, item.channel, currentUser.id);
  };
  const changePin = async (item) => {
    const result = await toggleChatPin(item.project.id, item.channel, currentUser.id);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(result.data ? 'Chat pinned to the top.' : 'Chat unpinned.');
  };
  const deleteChat = async () => {
    if (!chatToHide) return;
    const result = await hideGroupChat(chatToHide.project.id, chatToHide.channel, currentUser.id);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Chat hidden from your list. Other participants keep their conversation history.');
    setChatToHide(null);
    setSelectedRoomKey('');
  };
  const sendMeetingAlert = async (event) => {
    event.preventDefault();
    if (!room) return;
    setMeetingBusy(true);
    const result = await sendGroupMeetingAlert(room.project.id, meetingForm, currentUser.id);
    setMeetingBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Meeting alert sent to the project group.');
    setMeetingForm({ date: '', time: '', topic: '' });
  };
  const saveAttendance = async (meetingId, attendance) => {
    setAttendanceBusyId(meetingId);
    const result = await saveGroupMeetingAttendance(meetingId, attendance, currentUser.id);
    setAttendanceBusyId(null);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Group attendance recorded.');
  };
  const roomName = (item) => `${item.project.phase ?? 'Project'} · ${item.project.title} · ${item.channel === ROLES.ADVISOR ? 'Advisor' : 'Examiner'}`;

  return <>
    <PageHeader title="Project group chats" description="Each chat is limited to one project team and its assigned advisor or examiner." />
    <div className="grid min-h-[60vh] gap-4 md:grid-cols-[18rem_minmax(0,1fr)]">
      <Card className="overflow-hidden">
        <CardHeader><CardTitle>Project chats</CardTitle></CardHeader>
        {rooms.length ? <div className="space-y-1 px-2 pb-3">{rooms.map((item) => <div key={item.key} className={`flex items-center gap-1 rounded-lg pr-1 ${room?.key === item.key ? 'bg-primary-soft' : 'hover:bg-muted'}`}>
          <button type="button" onClick={() => selectRoom(item)} className="min-w-0 flex-1 p-3 text-left">
            <span className="flex items-start gap-2"><Users className="mt-0.5 size-4 shrink-0 text-primary" /><span className="min-w-0"><span className="block text-sm font-medium">{item.isPinned && <Pin className="mr-1 inline size-3.5 text-primary" />}{roomName(item)}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{[...new Set([item.project.ownerId, ...(item.project.memberIds ?? [])])].map((id) => users.find((user) => user.id === id)?.name).filter(Boolean).join(', ')}</span></span></span>
          </button>
          {[ROLES.ADVISOR, ROLES.EXAMINER].includes(currentUser.role) && <div className="flex shrink-0 gap-1"><Button type="button" size="icon" variant="ghost" aria-label={item.isPinned ? 'Unpin chat' : 'Pin chat'} title={item.isPinned ? 'Unpin chat' : 'Pin chat'} onClick={() => changePin(item)}>{item.isPinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}</Button><Button type="button" size="icon" variant="ghost" aria-label="Delete chat from my list" title="Delete chat from my list" onClick={() => setChatToHide(item)}><Trash2 className="size-4 text-danger" /></Button></div>}
        </div>)}</div> : <div className="px-4 pb-4"><p className="text-sm text-muted-foreground">{currentUser.role === ROLES.STUDENT ? 'You will see your project group chats here after a advisor or examiner is assigned.' : 'No project group chats are available because no projects are assigned to you.'}</p></div>}
      </Card>
      <Card className="flex min-h-[60vh] flex-col overflow-hidden">
        {room ? <>
          <CardHeader className="border-b border-border">
            <CardTitle>{room.project.title}</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">{room.project.phase ?? 'Project'} · {participants.map((user) => user.name).join(', ')}</p>
            {canManageRoom && <div className="mt-2 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => changePin(room)}>{room.isPinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}{room.isPinned ? 'Unpin chat' : 'Pin chat'}</Button><Button type="button" size="sm" variant="outline" onClick={() => setChatToHide(room)}><Trash2 className="size-4 text-danger" />Delete chat</Button></div>}
            {room && (
              <div className="mt-2">
                <VideoConference
                  projectId={room.project.id}
                  projectTitle={room.project.title}
                  canStart={canManageRoom}
                  currentUserName={currentUser.name}
                  socket={socket}
                />
              </div>
            )}
            {studentChannels.length > 1 && <div className="mt-3 flex gap-2" role="group" aria-label="Chat with project advisor">{studentChannels.map((item) => <Button key={item.key} type="button" size="sm" variant={item.channel === room.channel ? 'primary' : 'outline'} onClick={() => selectRoom(item)}>Chat with {item.channel === ROLES.ADVISOR ? 'advisor' : 'examiner'}</Button>)}</div>}
          </CardHeader>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {currentUser.role === ROLES.ADVISOR && isAdvisor && <details className="group rounded-lg border border-primary/30 bg-primary-soft p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="flex items-center gap-2"><CalendarPlus className="size-4" />Send a group meeting alert</span>
                <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <form onSubmit={sendMeetingAlert} className="mt-3">
                <div className="grid gap-3 sm:grid-cols-3"><Field label="Date" htmlFor="meeting-alert-date" required><Input id="meeting-alert-date" type="date" required value={meetingForm.date} onChange={(event) => setMeetingForm({ ...meetingForm, date: event.target.value })} /></Field><Field label="Time" htmlFor="meeting-alert-time" required><Input id="meeting-alert-time" type="time" required value={meetingForm.time} onChange={(event) => setMeetingForm({ ...meetingForm, time: event.target.value })} /></Field><Field label="Meeting topic" htmlFor="meeting-alert-topic" required><Input id="meeting-alert-topic" required value={meetingForm.topic} onChange={(event) => setMeetingForm({ ...meetingForm, topic: event.target.value })} /></Field></div>
                <Button className="mt-3" size="sm" type="submit" loading={meetingBusy} disabled={!meetingForm.date || !meetingForm.time || !meetingForm.topic.trim()}>Send meeting reminder</Button>
              </form>
            </details>}
            {thread.length ? thread.map((message) => {
              const own = message.fromId === currentUser.id;
              const sender = users.find((user) => user.id === message.fromId);
              return <div key={message.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${own ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                {!own && <p className="mb-1 text-xs font-semibold">{sender?.name ?? 'Project participant'}</p>}
                {message.type === 'meeting_alert' && <p className="mb-1 text-xs font-semibold">Group meeting reminder</p>}
                {message.body && <p className="whitespace-pre-wrap">{message.body}</p>}
                {message.attachment && <p className="mt-2 flex items-center gap-2 rounded-lg border border-current/20 px-2 py-1.5"><Paperclip className="size-4 shrink-0" /><span className="break-all">{message.attachment.name}</span><span className="shrink-0 text-xs">{Math.ceil(message.attachment.fileSize / 1024)} KB</span></p>}
                <time className={`mt-1 block text-[10px] ${own ? 'text-white/70' : 'text-muted-foreground'}`}>{formatDateTime(message.createdAt)}</time>
              </div></div>;
            }) : <EmptyState icon={Mail} title="Start the group conversation" description="Messages are visible only to this project group and its assigned advisor." />}
            {currentUser.role === ROLES.ADVISOR && isAdvisor && roomMeetings.map((records) => <GroupMeetingAttendance key={records[0].meetingId} records={records} users={users} onSave={saveAttendance} busy={attendanceBusyId === records[0].meetingId} />)}
          </div>
          <form onSubmit={submit} className="space-y-2 border-t border-border p-3">
            <div className="flex gap-2"><Input value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write a message to this project group..." aria-label="Message" /><Button type="submit" aria-label="Send message" disabled={!body.trim() && !file}><Send className="size-4" /><span className="hidden sm:inline">Send</span></Button></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-primary"><Paperclip className="size-4" />{file ? file.name : 'Attach a file'}<input key={fileInputKey} type="file" accept={['pdf', 'doc', 'docx', 'txt', 'zip', 'rar'].map((extension) => `.${extension}`).join(',')} className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>{file && <button type="button" className="text-xs text-danger hover:underline" onClick={() => { setFile(null); setFileInputKey((key) => key + 1); }}>Remove attachment</button>}<span className="text-xs text-muted-foreground">Allowed: PDF, Word, text, or archive · up to 50 MB. Attachments store metadata only in this prototype.</span></div>
          </form>
        </> : <div className="grid flex-1 place-items-center p-6"><EmptyState icon={Users} title="No group chat selected" description="Chats are created from project teams and assigned advisor roles." /></div>}
      </Card>
    </div>
    <Modal open={Boolean(chatToHide)} onClose={() => setChatToHide(null)} title="Delete group chat from your list?" description={chatToHide ? roomName(chatToHide) : ''} footer={<><Button variant="outline" onClick={() => setChatToHide(null)}>Cancel</Button><Button variant="danger" onClick={deleteChat}><Trash2 className="size-4" />Delete chat</Button></>}><p className="text-sm text-muted-foreground">This hides the chat only for you. Other project members keep the full history, and the room may reappear when someone sends a new message.</p></Modal>
  </>;
}

function GroupMeetingAttendance({ records, users, onSave, busy }) {
  const meetingId = records[0].meetingId;
  const statusKey = records.map((record) => `${record.userId}:${record.attendance}`).join('|');
  const pendingCount = records.filter((record) => record.attendance === 'Pending').length;
  const [attendance, setAttendance] = useState(() => Object.fromEntries(records.map((record) => [record.userId, record.attendance === 'Pending' ? '' : record.attendance])));
  useEffect(() => {
    setAttendance(Object.fromEntries(records.map((record) => [record.userId, record.attendance === 'Pending' ? '' : record.attendance])));
  }, [meetingId, statusKey]);
  const submit = (event) => {
    event.preventDefault();
    void onSave(meetingId, attendance);
  };
  return <Card><details className="group">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="min-w-0"><span className="block text-sm font-semibold">Attendance · {records[0].topic}</span><span className="mt-1 block text-xs text-muted-foreground">{records[0].date} · {records[0].time} · {pendingCount ? `${pendingCount} pending` : 'Recorded'}</span></span>
      <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <CardContent><form onSubmit={submit} className="space-y-3">
      {records.map((record) => <Field key={record.userId} label={users.find((user) => user.id === record.userId)?.name ?? 'Former student'} htmlFor={`attendance-${meetingId}-${record.userId}`}><Select id={`attendance-${meetingId}-${record.userId}`} value={attendance[record.userId] ?? ''} onChange={(event) => setAttendance((current) => ({ ...current, [record.userId]: event.target.value }))} required><option value="">Select attendance</option><option>Attended</option><option>Absent</option><option>Excused</option></Select></Field>)}
      <Button size="sm" type="submit" loading={busy} disabled={records.some((record) => !attendance[record.userId])}>Save group attendance</Button>
    </form></CardContent>
  </details></Card>;
}

export function ProfilePage() { const {currentUser}=useAuth(); const {updateProfile}=useData(); const toast=useToast(); const [form,setForm]=useState({name:currentUser.name,email:currentUser.email,phone:currentUser.phone??'',department:currentUser.department??'',idNumber:currentUser.idNumber??''}); const change=key=>e=>setForm(f=>({...f,[key]:e.target.value})); const save=async(e)=>{e.preventDefault();const result=await updateProfile(currentUser.id,form);if(result.ok)toast.success('Profile updated.');else toast.error(result.error);}; return <><PageHeader title="Profile" description="Your account details." /><Card><CardHeader><CardTitle>Personal information</CardTitle></CardHeader><CardContent><form onSubmit={save} className="grid max-w-2xl gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><UserCell user={currentUser} secondary={ROLE_LABELS[currentUser.role]} /></div>{[['name','Full name'],['email','Email address'],['phone','Phone'],['department','Department'],['idNumber','Student / Staff ID']].map(([key,label])=><Field key={key} label={label} htmlFor={`profile-${key}`}><Input id={`profile-${key}`} value={form[key]} onChange={change(key)} /></Field>)}<p className="text-xs text-muted-foreground sm:col-span-2">Last sign-in: {formatDateTime(currentUser.lastLogin)}</p><div className="sm:col-span-2"><Button type="submit">Save profile</Button></div></form></CardContent></Card></>; }

export function SettingsPage() {
  const { currentUser } = useAuth();
  const { updatePreferences, updateProfile } = useData();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const preferences = currentUser.preferences ?? {};
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [savingPassword, setSavingPassword] = useState(false);
  const checks = getPasswordChecks(passwordForm.next);
  const toggle = async (key) => {
    const result = await updatePreferences(currentUser.id, { [key]: !preferences[key] });
    if (result.ok) toast.success('Preference saved.');
    else toast.error(result.error);
  };
  const changePassword = async (event) => {
    event.preventDefault();
    if (!isPasswordValid(passwordForm.next)) { toast.error('New password does not meet the required strength.'); return; }
    if (passwordForm.next !== passwordForm.confirm) { toast.error('New passwords do not match.'); return; }
    setSavingPassword(true);
    let result;
    if (currentUser.password !== undefined) {
      if (passwordForm.current !== currentUser.password) { setSavingPassword(false); toast.error('Current password is incorrect.'); return; }
      result = await updateProfile(currentUser.id, { password: passwordForm.next });
    } else {
      result = await authService.changePassword(passwordForm.current, passwordForm.next);
    }
    setSavingPassword(false);
    if (!result.ok) { toast.error(result.error); return; }
    setPasswordForm({ current: '', next: '', confirm: '' });
    toast.success('Password updated.');
  };
  return <>
    <PageHeader title="Settings" description="Personalize your workspace, notification preferences, and demo account password." />
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Appearance</CardTitle></CardHeader><CardContent><Field label="Theme" htmlFor="theme"><Select id="theme" value={theme} onChange={(event) => setTheme(event.target.value)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></Select></Field></CardContent></Card>
      <Card><CardHeader><CardTitle>Notifications</CardTitle></CardHeader><CardContent><div className="space-y-4">{[['emailNotifications', 'Email notifications'], ['proposalUpdates', 'Proposal updates'], ['deadlineReminders', 'Deadline reminders'], ['messageAlerts', 'Message alerts']].map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><input type="checkbox" checked={Boolean(preferences[key])} onChange={() => toggle(key)} className="size-4 accent-primary" /></label>)}</div></CardContent></Card>
      <Card className="lg:col-span-2"><CardHeader><CardTitle>Change password</CardTitle></CardHeader><CardContent><form onSubmit={changePassword} className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <Field label="Current password" htmlFor="current-password" required><Input id="current-password" type="password" required autoComplete="current-password" value={passwordForm.current} onChange={(event) => setPasswordForm({ ...passwordForm, current: event.target.value })} /></Field>
        <div className="hidden sm:block" />
        <Field label="New password" htmlFor="new-password" required><Input id="new-password" type="password" required autoComplete="new-password" value={passwordForm.next} onChange={(event) => setPasswordForm({ ...passwordForm, next: event.target.value })} /></Field>
        <Field label="Confirm new password" htmlFor="confirm-password" required error={passwordForm.confirm && passwordForm.next !== passwordForm.confirm ? 'Passwords do not match.' : undefined}><Input id="confirm-password" type="password" required autoComplete="new-password" value={passwordForm.confirm} onChange={(event) => setPasswordForm({ ...passwordForm, confirm: event.target.value })} /></Field>
        <ul className="grid gap-1 text-xs text-muted-foreground sm:col-span-2 sm:grid-cols-2">{checks.map((check) => <li key={check.id} className={check.passed ? 'text-success' : ''}>{check.passed ? '✓' : '○'} {check.label}</li>)}</ul>
        <div className="sm:col-span-2"><Button type="submit" loading={savingPassword} disabled={!passwordForm.current || !isPasswordValid(passwordForm.next) || passwordForm.next !== passwordForm.confirm}>Change password</Button></div>
      </form><p className="mt-4 text-xs text-warning">Prototype limitation: credentials are held in client-side mock data and are not securely hashed or stored. Do not use a real password here.</p></CardContent></Card>
    </div>
  </>;
}
