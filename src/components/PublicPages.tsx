import { useMemo, useState } from 'react';
import { Search, Layers, ShieldAlert, ArrowRight, Flame } from 'lucide-react';
import type { ComplaintItem, Department, GeographicZone, PredictionItem, Ward } from '../types/civic.ts';
import { ISSUE_CATEGORY_LABELS } from '../types/civic.ts';
import { CivicMap } from './CivicMap.tsx';
import { severityTextClass, formatDate } from '../lib/formatters.ts';

interface PublicMapViewProps {
  complaints: ComplaintItem[];
  zones: GeographicZone[];
  wards: Ward[];
  departments: Department[];
  onSelectComplaint: (c: ComplaintItem) => void;
}

export function PublicMapView({
  complaints,
  zones,
  wards,
  departments,
  onSelectComplaint,
}: PublicMapViewProps) {
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [wardId, setWardId] = useState('all');
  const [deptId, setDeptId] = useState('all');
  const [query, setQuery] = useState('');
  const [showZones, setShowZones] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (severity !== 'all' && c.priorityTier !== severity && c.severity !== severity) return false;
      if (wardId !== 'all' && String(c.wardId) !== wardId) return false;
      if (deptId !== 'all' && String(c.departmentId) !== deptId) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${c.complaintNumber} ${c.title} ${c.address} ${c.wardName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, category, severity, wardId, deptId, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Geospatial Issue Map</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Interactive OpenStreetMap view of reported infrastructure defects, recurring hotspots, and baseline risk zones.
            Displaying {filtered.length} of {complaints.length} records (Lucknow demonstration dataset).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showZones
                ? 'border-[#0F9F92] bg-[#0F9F92]/10 text-[#0F766E] dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Risk Zones</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showHeatmap
                ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Heatmap Density</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search address, ID, ward…"
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-[#14243A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-slate-100"
        >
          <option value="all">All categories</option>
          {Object.entries(ISSUE_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-slate-100"
        >
          <option value="all">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          value={wardId}
          onChange={(e) => setWardId(e.target.value)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-slate-100"
        >
          <option value="all">All wards</option>
          {wards.map((w) => (
            <option key={w.id} value={String(w.id)}>
              {w.code} — {w.name}
            </option>
          ))}
        </select>
        <select
          value={deptId}
          onChange={(e) => setDeptId(e.target.value)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-slate-100"
        >
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={String(d.id)}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <CivicMap
        heightClass="h-[540px]"
        complaints={filtered}
        zones={zones}
        showZones={showZones}
        showHeatmap={showHeatmap}
        onSelectComplaint={onSelectComplaint}
      />

      {/* Compact Tabular Index Below Map */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
              <th className="px-4 py-3">Report ID</th>
              <th className="px-4 py-3">Issue</th>
              <th className="px-4 py-3">Ward</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3 text-right">Priority</th>
              <th className="px-4 py-3">Reported</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filtered.map((c) => (
              <tr
                key={c.id}
                onClick={() => onSelectComplaint(c)}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {c.complaintNumber}
                </td>
                <td className="px-4 py-3 font-medium text-[#14243A] dark:text-white max-w-xs truncate">
                  {c.title}
                </td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {c.wardName ?? '—'}
                </td>
                <td className={`px-4 py-3 text-xs font-semibold capitalize whitespace-nowrap ${severityTextClass(c.priorityTier)}`}>
                  {c.priorityTier}
                </td>
                <td className="px-4 py-3 font-mono tabular-nums text-right text-[#14243A] dark:text-white">
                  {c.priorityScore}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {formatDate(c.createdAt)}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No complaints match the current map filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (p: string) => void }) {
  return (
    <div className="mx-auto max-w-[1040px] px-6 py-16 space-y-12">
      <div>
        <p className="text-xs font-semibold text-[#0F9F92]">Hack Uttar Pradesh 2026 · Spatial Web &amp; Smart Civic Infrastructure</p>
        <h1 className="mt-2 text-3xl lg:text-4xl font-bold text-[#14243A] dark:text-white">About NagarNexus AI</h1>
        <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
          Cities lose significant public resources fixing the same recurring potholes, waterlogged intersections, and
          waste hotspots only after citizens raise complaints. NagarNexus AI shifts municipal operations from reactive
          ticket queues to proactive, spatially aware, and explainable preventive maintenance.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-[#14243A] dark:text-white">The Problem We Solve</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            <li>Repeated citizen reports for the exact same deteriorating road or choked drain.</li>
            <li>Delayed manual sorting across Road, Drainage, Water, Sanitation, and Electrical departments.</li>
            <li>No integrated geospatial visibility into recurring failure clusters or rainfall exposure.</li>
            <li>Opaque prioritization without safety, recurrence, or citizen-impact justification.</li>
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#14243A] dark:text-white">Transparency Commitments</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            <li>Text-only submissions are never falsely labeled as visually verified by an image model.</li>
            <li>Baseline risk scores are clearly documented as transparent heuristic estimates, not black-box ML claims.</li>
            <li>Potential duplicate complaints are suggested for human officer confirmation — never auto-discarded.</li>
            <li>All Lucknow demonstration data is synthetic and cleanly separated from user-submitted records.</li>
          </ul>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <h3 className="text-lg font-bold text-[#14243A] dark:text-white">Configured for Lucknow, Ready for Any City</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Administrators can define custom wards, geographic bounds, departments, and priority thresholds via the Admin Portal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('public-map')}
          className="inline-flex items-center gap-2 rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Explore Public Map</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function HowItWorksPage({ onNavigate }: { onNavigate: (p: string) => void }) {
  const steps = [
    {
      num: '01',
      title: 'Citizen Issue Capture',
      desc: 'Attach a real photo (or try a sample civic image), enter text or use voice-to-text, and capture GPS or manual map coordinates.',
    },
    {
      num: '02',
      title: 'Multimodal Gemini Inspection',
      desc: 'Our server-side endpoint sends actual image bytes + description to Gemini for structured classification, severity scoring, and action guidance.',
    },
    {
      num: '03',
      title: 'Proximity Duplicate Detection',
      desc: 'Haversine distance and token similarity compare new reports against existing PostgreSQL complaints within 450 meters.',
    },
    {
      num: '04',
      title: 'Explainable Priority Scoring',
      desc: 'Weighted formula combines severity (35%), public safety (25%), recurrence (20%), duration (10%), density (10%), and rainfall multiplier.',
    },
    {
      num: '05',
      title: 'Human-Reviewed Department Routing',
      desc: 'The system recommends Road Maintenance, Drainage, Water, Sanitation, Electrical, or Public Works. Official dispatch requires officer confirmation.',
    },
    {
      num: '06',
      title: 'Preventive Maintenance & Feedback',
      desc: 'Risk zones feed the maintenance planner and What-If simulator. Citizens track live status changes and rate resolved repairs.',
    },
  ];

  return (
    <div className="mx-auto max-w-[1040px] px-6 py-16 space-y-12">
      <div>
        <h1 className="text-3xl lg:text-4xl font-bold text-[#14243A] dark:text-white">How NagarNexus AI Works</h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 max-w-2xl">
          A six-stage operational architecture turning raw field observations into auditable municipal maintenance decisions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {steps.map((s) => (
          <div key={s.num} className="pt-5 border-t border-slate-200 dark:border-slate-800">
            <span className="font-mono text-xs font-semibold text-[#0F9F92]">{s.num}</span>
            <h2 className="mt-2 text-lg font-bold text-[#14243A] dark:text-white">{s.title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 pt-4">
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="rounded-md bg-[#2563EB] hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Try Reporting Workflow
        </button>
        <button
          type="button"
          onClick={() => onNavigate('predictive')}
          className="rounded-md border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-[#14243A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Open Predictive Dashboard
        </button>
      </div>
    </div>
  );
}

export function IntelligenceOverviewPage({
  predictions,
  onNavigate,
}: {
  predictions: PredictionItem[];
  onNavigate: (p: string) => void;
}) {
  return (
    <div className="mx-auto max-w-[1160px] px-6 py-16 space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F9F92]">Transparent Baseline Risk Modeling</p>
          <h1 className="mt-2 text-3xl lg:text-4xl font-bold text-[#14243A] dark:text-white">
            Infrastructure Intelligence Overview
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Every risk indicator exposes its supporting historical complaint counts, recent recurrence velocity, and
            recommended preventive action. Scores below reflect transparent heuristic baselines on Lucknow demo data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('predictive')}
          className="rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Launch Interactive Simulator
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {predictions.map((p) => (
          <div key={p.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {p.wardName ?? 'Lucknow Ward'} · {ISSUE_CATEGORY_LABELS[p.category] ?? p.category}
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#14243A] dark:text-white">
                  {p.riskCategory} Risk — <span className="font-mono tabular-nums">{p.riskScore}/100</span>
                </h2>
              </div>
              <ShieldAlert className={`h-5 w-5 shrink-0 ${severityTextClass(p.riskCategory)}`} />
            </div>

            <div className="mt-4 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${p.riskScore}%`,
                  backgroundColor:
                    p.riskScore >= 80 ? '#DC2626' : p.riskScore >= 65 ? '#EA580C' : p.riskScore >= 45 ? '#D69E16' : '#16A34A',
                }}
              />
            </div>

            <ul className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
              {p.evidence.map((ev, i) => (
                <li key={i}>• {ev}</li>
              ))}
            </ul>

            <p className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Recommended: <span className="font-medium text-[#14243A] dark:text-slate-200">{p.recommendedAction}</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
