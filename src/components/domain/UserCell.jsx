import { Avatar } from '@/components/ui/Avatar';
export function UserCell({ user, secondary, className = '' }) { if (!user) return <span className="text-sm text-muted-foreground">Unassigned</span>; return <div className={`flex min-w-0 items-center gap-2.5 ${className}`}><Avatar user={user} size="sm" /><div className="min-w-0"><p className="truncate text-sm font-medium text-foreground">{user.name}</p><p className="truncate text-xs text-muted-foreground">{secondary ?? user.email}</p></div></div>; }
export default UserCell;
