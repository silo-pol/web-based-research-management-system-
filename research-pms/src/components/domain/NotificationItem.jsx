import { Bell, CheckCheck, Clock3, FileCheck2, MessageSquare, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NOTIFICATION_TONE } from '@/data/constants';
import { Badge } from '@/components/ui/Badge';
import { timeAgo } from '@/lib/format';
const ICONS = { approval: FileCheck2, message: MessageSquare, deadline: TriangleAlert, revision: Clock3, system: Bell };
export function NotificationItem({ notification, onRead }) { const Icon = ICONS[notification.type] ?? CheckCheck; const tone = NOTIFICATION_TONE[notification.type] ?? 'neutral'; const content = <div className="flex gap-3 rounded-xl p-3 transition-colors hover:bg-surface/70"><span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon className="size-4" /></span><div className="min-w-0 flex-1"><p className="text-sm text-foreground">{notification.message}</p><div className="mt-1 flex items-center gap-2"><Badge tone={tone}>{notification.type}</Badge><time className="rh-mono text-xs text-muted-foreground">{timeAgo(notification.sentDate)}</time></div></div>{!notification.isRead && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}</div>; return notification.link ? <Link onClick={() => onRead?.(notification.id)} to={notification.link} className="block">{content}</Link> : <button onClick={() => onRead?.(notification.id)} className="block w-full text-left">{content}</button>; }
export default NotificationItem;
