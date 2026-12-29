import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, AlertTriangle, MapPin, ShieldCheck, Star } from 'lucide-react';
import {
  ISSUE_CATEGORY_LABELS,
  STATUS_LABELS,
  type AppUserProfile,
  type ComplaintItem,
  type Department,
} from '../types/civic.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatDate, severityTextClass, statusTextClass, humanize } from '../lib/formatters.ts';
import { CivicMap } from './CivicMap.tsx';

interface ComplaintDetailProps {
  complaintId: number;
  departments: Department[];
  user: AppUserProfile | null;
  activeRoleView: string;
  onBack: () => void;
  onSelectComplaintId: (id: number) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onDataChanged: () => void;
}

interface DetailPayload {
  complaint: ComplaintItem;
  images: Array<{ id: number; imageUrl: string; caption: string | null; isCompletionEvidence: boolean; createdAt: string }>;
  history: Array<{ id: number; fromStatus: string | null; toStatus: string; actorName: string; actorRole: string; note: string; createdAt: string }>;
  assignments: Array<{ id: number; assignedToTeam: string; notes: string | null; targetDate: string | null; status: string; createdAt: string }>;
  inspections: Array<{ id: number; inspectorName: string; findings: string; recommendedAction: string; conditionRating: string; verifiedSeverity: string; createdAt: string }>;
  duplicates: Array<{
    id: number;
    similarityScore: number;
    distanceMeters: number;
    sameCategory: boolean;
    status: string;
    matchedComplaint: { id: number; complaintNumber: string; title: string; category: string; status: string } | null;
  }>;
  riskAssessment: {
    severityScore: number;
    safetyScore: number;
    recurrenceScore: number;
    durationScore: number;
    densityScore: number;
    weatherMultiplier: number;
    compositeScore: number;
    explanation: string[];
  } | null;
}

export function ComplaintDetail({
  complaintId,
  departments,
  user,
  activeRoleView,
  onBack,
  onSelectComplaintId,
  onToast,
  onDataChanged,
}: ComplaintDetailProps) {
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Officer action states
  const [newStatus, setNewStatus] = useState('in_progress');
  const [statusNote, setStatusNote] = useState('');
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignTeam, setAssignTeam] = useState('Rapid Response Crew A');
  const [assignNotes, setAssignNotes] = useState('');

  // Override priority
  const [overrideScore, setOverrideScore] = useState(85);
  const [overrideTier, setOverrideTier] = useState('high');
  const [overrideReason, setOverrideReason] = useState('');

  // Inspection report
  const [findings, setFindings] = useState('');
  const [inspAction, setInspAction] = useState('');
  const [condition, setCondition] = useState('poor');
  const [verSeverity, setVerSeverity] = useState('high');

  // Citizen feedback
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');

  const canManage = user && ['officer', 'admin', 'super_admin'].includes(user.role) && activeRoleView !== 'citizen';

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/complaints/${complaintId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load complaint details.');
      setData(json);
      setNewStatus(json.complaint.status);
      setAssignDeptId(json.complaint.departmentId ? String(json.complaint.departmentId) : String(departments[0]?.id ?? ''));
      setOverrideScore(json.complaint.priorityScore);
      setOverrideTier(json.complaint.priorityTier);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [complaintId]);

  const handleStatusUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!statusNote.trim()) {
      onToast('Enter a short note explaining the status update.', 'error');
      return;
    }
    try {
      const res = await authFetch(`/api/complaints/${complaintId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, note: statusNote.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setStatusNote('');
      onToast('Status updated and recorded in history.', 'success');
      await loadDetail();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(`/api/complaints/${complaintId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          departmentId: Number(assignDeptId),
          assignedToTeam: assignTeam.trim(),
          notes: assignNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAssignNotes('');
      onToast('Routing confirmed & maintenance team assigned.', 'success');
      await loadDetail();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Assignment failed.', 'error');
    }
  };

  const handleOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (overrideReason.trim().length < 8) {
      onToast('A mandatory explanation (min 8 chars) is required for audit compliance.', 'error');
      return;
    }
    try {
      const res = await authFetch(`/api/complaints/${complaintId}/override-priority`, {
        method: 'POST',
        body: JSON.stringify({
          priorityScore: Number(overrideScore),
          priorityTier: overrideTier,
          reason: overrideReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setOverrideReason('');
      onToast('Priority overridden and logged to audit trail.', 'success');
      await loadDetail();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Override failed.', 'error');
    }
  };

  const handleInspection = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(`/api/complaints/${complaintId}/inspect`, {
        method: 'POST',
        body: JSON.stringify({
          findings: findings.trim(),
          recommendedAction: inspAction.trim(),
          conditionRating: condition,
          verifiedSeverity: verSeverity,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setFindings('');
      setInspAction('');
      onToast('Inspection report logged.', 'success');
      await loadDetail();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Inspection log failed.', 'error');
    }
  };

  const handleResolveDuplicate = async (matchId: number, action: 'confirm_duplicate' | 'dismiss') => {
    try {
      const res = await authFetch(`/api/duplicates/${matchId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(action === 'confirm_duplicate' ? 'Linked as duplicate (preserved in history).' : 'Duplicate match dismissed.', 'success');
      await loadDetail();
      onDataChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleFeedback = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(`/api/complaints/${complaintId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating, feedback: feedback.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast('Thank you for your resolution feedback.', 'success');
      await loadDetail();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save feedback.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-6 text-sm text-red-700 dark:text-red-300">
        {error || 'Complaint not found.'}
        <button type="button" onClick={onBack} className="ml-4 underline cursor-pointer">
          Go back
        </button>
      </div>
    );
  }

  const c = data.complaint;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#14243A] dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to list</span>
      </button>

      {/* Header */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono font-semibold text-[#14243A] dark:text-slate-200">{c.complaintNumber}</span>
          <span>·</span>
          <span>{ISSUE_CATEGORY_LABELS[c.category] ?? c.category}</span>
          <span>·</span>
          <span className={`font-semibold capitalize ${statusTextClass(c.status)}`}>
            {STATUS_LABELS[c.status] ?? c.status}
          </span>
          {c.isDemoData && (
            <>
              <span>·</span>
              <span>Demonstration record</span>
            </>
          )}
        </div>

        <div className="mt-2 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">{c.title}</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">{c.description}</p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> {c.address} · {c.wardName ?? 'Unassigned Ward'} · Reported {formatDate(c.createdAt)}
            </p>
          </div>
          <div className="shrink-0 text-left lg:text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">Explainable Priority</p>
            <p className={`text-3xl font-bold font-mono tabular-nums ${severityTextClass(c.priorityTier)}`}>
              {c.priorityScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </p>
            <p className={`text-xs font-semibold capitalize ${severityTextClass(c.priorityTier)}`}>
              {c.priorityTier} priority
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* AI Evidence & Transparency */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#14243A] dark:text-white">AI Assessment &amp; Priority Breakdown</h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                {c.aiImageVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                )}
                {c.aiImageVerified ? 'Image visually verified' : 'Text-only / heuristic assessment'}
              </span>
            </div>

            {c.imageUrl && (
              <div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <img
                  src={c.imageUrl}
                  alt={c.title}
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-full object-cover"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1 text-sm">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Recommended Department</p>
                <p className="font-semibold text-[#14243A] dark:text-white">{c.departmentName ?? 'Pending routing'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">Recommended Action</p>
                <p className="text-sm text-slate-700 dark:text-slate-300">{c.aiRecommendedAction || 'Inspect field condition.'}</p>
                {c.overrideReason && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                    Override note: {c.overrideReason}
                  </p>
                )}
              </div>

              {data.riskAssessment && (
                <div className="space-y-2 text-xs">
                  {[
                    { label: 'Severity', score: data.riskAssessment.severityScore },
                    { label: 'Public Safety', score: data.riskAssessment.safetyScore },
                    { label: 'Recurrence', score: data.riskAssessment.recurrenceScore },
                    { label: 'Duration Open', score: data.riskAssessment.durationScore },
                    { label: 'Spatial Density', score: data.riskAssessment.densityScore },
                  ].map((f) => (
                    <div key={f.label}>
                      <div className="flex justify-between mb-0.5 text-slate-600 dark:text-slate-400">
                        <span>{f.label}</span>
                        <span className="font-mono tabular-nums">{f.score}/100</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${Math.min(100, f.score)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <p className="text-[11px] text-slate-500 pt-1">
                    Weather multiplier: <span className="font-mono">{data.riskAssessment.weatherMultiplier.toFixed(2)}x</span>
                  </p>
                </div>
              )}
            </div>

            {c.aiExplanation?.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Explanation factors</p>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {c.aiExplanation.map((line, i) => (
                    <li key={i}>• {line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Duplicate Match Human Review */}
          {data.duplicates.length > 0 && (
            <div className="rounded-lg border border-orange-200 dark:border-orange-900/50 bg-white dark:bg-[#111C2E] p-6 space-y-3">
              <h2 className="text-base font-bold text-[#14243A] dark:text-white">
                Nearby Potential Duplicate Matches
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Suggested links are never auto-discarded. Authorized officers review and confirm or dismiss each match.
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.duplicates.map((dm) => (
                  <div key={dm.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm">
                      <button
                        type="button"
                        onClick={() => dm.matchedComplaint && onSelectComplaintId(dm.matchedComplaint.id)}
                        className="font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {dm.matchedComplaint?.complaintNumber ?? `#${dm.id}`} — {dm.matchedComplaint?.title}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {Math.round(dm.distanceMeters)}m away · Similarity {Math.round(dm.similarityScore * 100)}% · Status: {humanize(dm.status)}
                      </p>
                    </div>
                    {canManage && dm.status === 'pending_review' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleResolveDuplicate(dm.id, 'confirm_duplicate')}
                          className="rounded-md bg-[#14243A] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Confirm Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveDuplicate(dm.id, 'dismiss')}
                          className="rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mini Location Map */}
          <CivicMap center={[c.latitude, c.longitude]} zoom={14} heightClass="h-[260px]" complaints={[c]} showZones={false} />

          {/* Status History & Inspections */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-5">
            <h2 className="text-base font-bold text-[#14243A] dark:text-white">Status History &amp; Audit Timeline</h2>
            <div className="space-y-4">
              {data.history.map((h) => (
                <div key={h.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#14243A] dark:text-white">
                      {STATUS_LABELS[h.toStatus] ?? humanize(h.toStatus)} · {h.actorName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{formatDate(h.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{h.note}</p>
                </div>
              ))}
              {data.history.length === 0 && (
                <p className="text-sm text-slate-500 dark:text-slate-400">No status updates logged yet.</p>
              )}
            </div>

            {data.inspections.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white">Field Inspection Reports</h3>
                {data.inspections.map((ir) => (
                  <div key={ir.id} className="rounded-md bg-slate-50 dark:bg-slate-900 p-4 text-xs space-y-1">
                    <p className="font-semibold text-[#14243A] dark:text-white">
                      {ir.inspectorName} · Condition: {humanize(ir.conditionRating)} · Verified Severity: {humanize(ir.verifiedSeverity)}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{ir.findings}</p>
                    <p className="text-[#0F766E] dark:text-teal-400">Action: {ir.recommendedAction}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls Column */}
        <div className="space-y-6">
          {canManage ? (
            <>
              <form onSubmit={handleStatusUpdate} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white">Update Status</h3>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                >
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Update note for citizen and audit log…"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Save Status Update
                </button>
              </form>

              <form onSubmit={handleAssign} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white">Confirm Routing &amp; Assign Team</h3>
                <select
                  value={assignDeptId}
                  onChange={(e) => setAssignDeptId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={assignTeam}
                  onChange={(e) => setAssignTeam(e.target.value)}
                  placeholder="Maintenance squad name"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                />
                <input
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="Dispatch instructions (optional)"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#0F9F92] hover:bg-teal-700 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm &amp; Dispatch Work Order
                </button>
              </form>

              <form onSubmit={handleInspection} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white">Log Inspection Report</h3>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#14243A] dark:text-white"
                  >
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                    <option value="hazardous">Hazardous</option>
                  </select>
                  <select
                    value={verSeverity}
                    onChange={(e) => setVerSeverity(e.target.value)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#14243A] dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder="Field inspection findings…"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-[#14243A] dark:text-white"
                />
                <input
                  type="text"
                  required
                  value={inspAction}
                  onChange={(e) => setInspAction(e.target.value)}
                  placeholder="Recommended engineering action"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-[#14243A] dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold text-[#14243A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Submit Inspection Report
                </button>
              </form>

              <form onSubmit={handleOverride} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-amber-600" /> Override Priority Score
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={overrideScore}
                    onChange={(e) => setOverrideScore(Number(e.target.value))}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-[#14243A] dark:text-white"
                  />
                  <select
                    value={overrideTier}
                    onChange={(e) => setOverrideTier(e.target.value)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#14243A] dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Mandatory reason logged to immutable audit trail…"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-[#14243A] dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 cursor-pointer"
                >
                  Apply Audited Override
                </button>
              </form>
            </>
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#14243A] dark:text-white">Resolution Feedback</h3>
              {c.citizenRating ? (
                <div className="text-sm space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">Rated {c.citizenRating} / 5</p>
                  <p className="text-slate-600 dark:text-slate-300">{c.citizenFeedback}</p>
                </div>
              ) : user ? (
                <form onSubmit={handleFeedback} className="space-y-3">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="p-1 cursor-pointer"
                      >
                        <Star className={`h-5 w-5 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Share feedback on municipal repair quality…"
                    className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-md bg-[#14243A] py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Submit Feedback
                  </button>
                </form>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign in as a citizen or municipal officer to submit feedback or update this record.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
