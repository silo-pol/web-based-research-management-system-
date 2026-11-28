import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
export function Spinner({ size = 'md', className, label = 'Loading' }) { const sizes = { sm: 'size-4', md: 'size-6', lg: 'size-9' }; return <LoaderCircle className={cn('animate-spin text-primary', sizes[size] ?? sizes.md, className)} role="status" aria-label={label} />; }
export default Spinner;
