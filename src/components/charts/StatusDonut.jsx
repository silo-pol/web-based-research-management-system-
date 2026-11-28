import { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CHART_PALETTE, readChartTheme } from './ChartTheme';
export function StatusDonut({ data = [] }) { const theme = useMemo(readChartTheme, []); return <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={3}>{data.map((entry, i) => <Cell key={entry.name} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />)}</Pie><Tooltip contentStyle={{ background: theme.surface, borderColor: theme.border, borderRadius: 12 }} /><text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" fill="var(--foreground)" className="text-xl font-bold">{data.reduce((sum, item) => sum + item.value, 0)}</text></PieChart></ResponsiveContainer></div>; }
export default StatusDonut;
