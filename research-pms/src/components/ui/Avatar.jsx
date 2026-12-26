import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
export function Avatar({ user, size = 'md', className, ...props }) { const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg', xl: 'size-20 text-2xl' }; return <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white', sizes[size] ?? sizes.md, className)} style={{ backgroundColor: user?.avatarColor ?? '#5b5fef' }} aria-label={user?.name ?? 'User'} {...props}>{user?.avatarUrl ? <img className="size-full object-cover" src={user.avatarUrl} alt={user.name ?? 'User'} /> : initials(user?.name)}</span>; }
export default Avatar;
