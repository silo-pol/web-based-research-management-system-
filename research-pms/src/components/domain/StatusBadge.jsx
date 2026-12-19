import { Badge } from '@/components/ui/Badge';
import { STATUS_TONE } from '@/data/constants';
export function StatusBadge({ status, ...props }) { return <Badge tone={STATUS_TONE[status] ?? 'neutral'} dot {...props}>{status ?? 'Unknown'}</Badge>; }
export default StatusBadge;
