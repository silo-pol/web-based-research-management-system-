import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { Pagination } from './Pagination';
export function Table({ columns, rows = [], renderCell, empty, pageSize = 10, className }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visible = useMemo(() => rows.slice((page - 1) * pageSize, page * pageSize), [rows, page, pageSize]);
  return <div className={cn('space-y-3', className)}>{!rows.length ? empty : <><div className="rh-card overflow-hidden rounded-xl"><table className="hidden w-full text-left text-sm md:table"><thead className="sticky top-0 bg-surface-2/80 text-xs uppercase tracking-wide text-muted-foreground"><tr>{columns.map((column) => <th key={column.key} scope="col" className={cn('px-4 py-3 font-semibold', column.className)}>{column.label}</th>)}</tr></thead><tbody className="divide-y divide-border">{visible.map((row, index) => <tr key={row.id ?? index} className="odd:bg-surface-2/40 hover:bg-primary-soft/40">{columns.map((column) => <td key={column.key} className={cn('px-4 py-3 align-middle', column.cellClassName)}>{renderCell ? renderCell(row, column.key) : row[column.key]}</td>)}</tr>)}</tbody></table><div className="divide-y divide-border md:hidden">{visible.map((row, index) => <article key={row.id ?? index} className="space-y-2 p-4 odd:bg-surface-2/40">{columns.map((column) => <div key={column.key} className="flex items-start justify-between gap-3"><span className="shrink-0 text-xs text-muted-foreground">{column.label}</span><span className="min-w-0 text-right text-sm">{renderCell ? renderCell(row, column.key) : row[column.key]}</span></div>)}</article>)}</div></div><Pagination page={page} pageCount={pageCount} onChange={setPage} /></>}</div>;
}
export default Table;
