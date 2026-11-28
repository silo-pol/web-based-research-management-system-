import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
export function Pagination({ page, pageCount, onChange }) { if (pageCount <= 1) return null; return <nav className="flex items-center justify-between gap-3" aria-label="Pagination"><span className="text-xs text-muted-foreground">Page {page} of {pageCount}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></Button><Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Next page"><ChevronRight className="size-4" /></Button></div></nav>; }
export default Pagination;
