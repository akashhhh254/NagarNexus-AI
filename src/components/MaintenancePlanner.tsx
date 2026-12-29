import { useState, type FormEvent } from 'react';
import { Plus, Calendar } from 'lucide-react';
import type { AppUserProfile, Department, MaintenanceTaskItem, Ward } from '../types/civic.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatInr, humanize, severityTextClass } from '../lib/formatters.ts';

interface MaintenancePlannerProps {
  tasks: MaintenanceTaskItem[];
  wards: Ward[];
  departments: Department[];
  user: AppUserProfile | null;
  onRefresh: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MaintenancePlanner({
  tasks,
  wards,
  departments,
  user,
  onRefresh,
  onToast,
}: MaintenancePlannerProps) {
  const [filterType, setFilterType] = useState('all');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [taskType, setTaskType] = useState<'preventive' | 'reactive' | 'inspection'>('preventive');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('high');
  const [wardId, setWardId] = useState(String(wards[0]?.id ?? ''));
  const [departmentId, setDepartmentId] = useState(String(departments[0]?.id ?? ''));
  const [scheduledDate, setScheduledDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [cost, setCost] = useState(35000);
  const [teamName, setTeamName] = useState('Preventive Unit A');
  const [description, setDescription] = useState('');

  const canEdit = Boolean(user && ['officer', 'admin', 'super_admin'].includes(user.role));

  const filtered = tasks.filter((t) => (filterType === 'all' ? true : t.taskType === filterType));
  const preventiveCount = tasks.filter((t) => t.taskType === 'preventive').length;
  const reactiveCount = tasks.filter((t) => t.taskType === 'reactive').length;
  const pendingBudget = tasks.filter((t) => t.status !== 'completed').reduce((sum, t) => sum + t.estimatedCostInr, 0);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/maintenance/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          taskType,
          priority,
          wardId: wardId ? Number(wardId) : null,
          departmentId: departmentId ? Number(departmentId) : null,
          scheduledDate,
          estimatedCostInr: cost,
          teamName,
          description: description.trim(),
          riskReductionEst: taskType === 'preventive' ? 22 : 12,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setShowCreate(false);
      setTitle('');
      setDescription('');
      onToast('Maintenance task scheduled.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create task.', 'error');
    }
  };

  const handleStatusChange = async (id: number, status: string) => {
    try {
      const res = await authFetch(`/api/maintenance/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast('Task status updated.', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Predictive Maintenance Planner</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Coordinate preventive inspections and reactive dispatches across municipal departments. Simulated planning
            records are clearly labeled.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Schedule Task</span>
          </button>
        )}
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total tasks</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{tasks.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Preventive tasks</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F9F92]">{preventiveCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Reactive tasks</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400">{reactiveCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open est. budget</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{formatInr(pendingBudget)}</p>
        </div>
      </div>

      {/* Create Form */}
      {showCreate && canEdit && (
        <form onSubmit={handleCreate} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Task Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Pre-monsoon drain clearing — Ward 19"
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Type</label>
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as 'preventive' | 'reactive' | 'inspection')}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            >
              <option value="preventive">Preventive</option>
              <option value="reactive">Reactive</option>
              <option value="inspection">Inspection</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Department</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            >
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Ward</label>
            <select
              value={wardId}
              onChange={(e) => setWardId(e.target.value)}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            >
              {wards.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'critical')}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Scheduled Date</label>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Estimated Cost (INR)</label>
            <input
              type="number"
              value={cost}
              onChange={(e) => setCost(Number(e.target.value))}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm font-mono text-[#14243A] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Assigned Squad</label>
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Scope Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Maintenance scope and expected risk reduction…"
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
            />
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0F9F92] hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Maintenance Task
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 w-fit">
        {[
          { key: 'all', label: 'All Tasks' },
          { key: 'preventive', label: 'Preventive' },
          { key: 'reactive', label: 'Reactive' },
          { key: 'inspection', label: 'Inspection' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterType(tab.key)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterType === tab.key
                ? 'bg-white dark:bg-[#14243A] text-[#14243A] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
              <th className="px-4 py-3">Task</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Ward / Dept</th>
              <th className="px-4 py-3">Scheduled</th>
              <th className="px-4 py-3 text-right">Est. Cost</th>
              <th className="px-4 py-3 text-right">Risk Delta</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filtered.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#14243A] dark:text-white">{t.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {t.taskCode} · {t.teamName}
                    {t.isSimulated ? ' · Simulated' : ''}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs capitalize text-slate-700 dark:text-slate-300">{t.taskType}</td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                  <p>{t.wardName ?? 'Citywide'}</p>
                  <p className="text-slate-400">{t.departmentName ?? '—'}</p>
                </td>
                <td className="px-4 py-3 text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  <Calendar className="inline h-3 w-3 mr-1 text-slate-400" />
                  {t.scheduledDate}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-[#14243A] dark:text-white">
                  {formatInr(t.estimatedCostInr)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#0F9F92]">
                  -{t.riskReductionEst} pts
                </td>
                <td className="px-4 py-3">
                  {canEdit ? (
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs text-[#14243A] dark:text-white"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="deferred">Deferred</option>
                    </select>
                  ) : (
                    <span className={`text-xs font-semibold capitalize ${severityTextClass(t.priority)}`}>
                      {humanize(t.status)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
