import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

interface AnalyticsData {
  kpis: {
    totalComplaints: number;
    resolvedComplaints: number;
    pendingComplaints: number;
    criticalIssues: number;
    avgResolutionHours: number;
    recurringZones: number;
  };
  byCategory: Array<{ category: string; count: number }>;
  byWard: Array<{ wardCode: string; wardName: string; total: number; open: number; riskScore: number }>;
  byDepartment: Array<{ department: string; code: string; total: number; resolved: number; pending: number; slaHours: number; activeCrews: number }>;
  riskDistribution: Array<{ tier: string; count: number }>;
  maintenanceComparison: Array<{ type: string; count: number; avgRiskReduction: number }>;
}

const RISK_COLORS: Record<string, string> = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D69E16',
  Low: '#16A34A',
};

export function AnalyticsView() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/analytics/summary')
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-80 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Civic Analytics &amp; Reports</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live metrics computed directly from PostgreSQL complaints, ward risk zones, and maintenance tasks (Lucknow
            demonstration dataset).
          </p>
        </div>
        <a
          href="/api/analytics/export"
          download="nagarnexus-lucknow-report.csv"
          className="inline-flex items-center gap-2 rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>Download CSV Report</span>
        </a>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total', value: data.kpis.totalComplaints },
          { label: 'Resolved', value: data.kpis.resolvedComplaints },
          { label: 'Pending', value: data.kpis.pendingComplaints },
          { label: 'Critical', value: data.kpis.criticalIssues },
          { label: 'Avg Resolution', value: `${data.kpis.avgResolutionHours}h` },
          { label: 'Risk Zones', value: data.kpis.recurringZones },
        ].map((k) => (
          <div key={k.label} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Ward Distribution */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
          <h2 className="text-sm font-bold text-[#14243A] dark:text-white mb-4">Ward-wise Risk Score &amp; Complaints</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byWard} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                <XAxis dataKey="wardCode" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14243A',
                    border: 'none',
                    borderRadius: 6,
                    color: '#fff',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="riskScore" name="Risk Score" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="open" name="Open Reports" fill="#0F9F92" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Risk Distribution Pie */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
          <h2 className="text-sm font-bold text-[#14243A] dark:text-white mb-4">Priority Risk Distribution</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.riskDistribution}
                  dataKey="count"
                  nameKey="tier"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {data.riskDistribution.map((entry) => (
                    <Cell key={entry.tier} fill={RISK_COLORS[entry.tier] ?? '#2563EB'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14243A',
                    border: 'none',
                    borderRadius: 6,
                    color: '#fff',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Department Workload */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
          <h2 className="text-sm font-bold text-[#14243A] dark:text-white mb-4">Department Pending vs Resolved</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byDepartment} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} width={64} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14243A',
                    border: 'none',
                    borderRadius: 6,
                    color: '#fff',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="pending" name="Pending" fill="#EA580C" stackId="a" />
                <Bar dataKey="resolved" name="Resolved" fill="#16A34A" stackId="a" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Preventive vs Reactive */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
          <h2 className="text-sm font-bold text-[#14243A] dark:text-white mb-4">Preventive vs Reactive Maintenance Impact</h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.maintenanceComparison} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                <XAxis dataKey="type" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14243A',
                    border: 'none',
                    borderRadius: 6,
                    color: '#fff',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="avgRiskReduction" name="Avg Risk Reduction (pts)" fill="#0F9F92" radius={[4, 4, 0, 0]} />
                <Bar dataKey="count" name="Task Count" fill="#14243A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
