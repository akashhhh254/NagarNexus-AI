import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, Plus } from 'lucide-react';
import type { AppUserProfile, Department, Ward } from '../types/civic.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatDate } from '../lib/formatters.ts';

interface AdminPortalProps {
  section: 'admin-dashboard' | 'admin-users' | 'admin-departments' | 'admin-wards' | 'admin-ai' | 'admin-audit' | 'admin-settings';
  user: AppUserProfile | null;
  departments: Department[];
  wards: Ward[];
  onRefreshBootstrap: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AdminPortal({
  section,
  user,
  departments,
  wards,
  onRefreshBootstrap,
  onToast,
}: AdminPortalProps) {
  const [usersList, setUsersList] = useState<Array<{ id: number; name: string; email: string; role: string; isDemoAccount: boolean; createdAt: string }>>([]);
  const [auditList, setAuditList] = useState<Array<{ id: number; actorEmail: string; actorRole: string; action: string; entityType: string; entityId: string; createdAt: string }>>([]);

  // Settings states
  const [cityName, setCityName] = useState('Lucknow');
  const [cityState, setCityState] = useState('Uttar Pradesh');
  const [criticalThreshold, setCriticalThreshold] = useState(82);
  const [highThreshold, setHighThreshold] = useState(65);
  const [dupRadius, setDupRadius] = useState(250);
  const [rainfallMm, setRainfallMm] = useState(38);

  // Add department form
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptEmail, setDeptEmail] = useState('');
  const [deptSla, setDeptSla] = useState(48);

  // Add ward form
  const [wardCode, setWardCode] = useState('');
  const [wardName, setWardName] = useState('');
  const [wardZone, setWardZone] = useState('West Zone');
  const [wardLat, setWardLat] = useState(26.865);
  const [wardLng, setWardLng] = useState(80.915);

  const isAdmin = Boolean(user && ['admin', 'super_admin'].includes(user.role));

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => r.json())
      .then((d) => {
        const s = d.settings || {};
        if (s.city_config?.cityName) setCityName(s.city_config.cityName);
        if (s.city_config?.state) setCityState(s.city_config.state);
        if (s.priority_weights?.criticalThreshold) setCriticalThreshold(s.priority_weights.criticalThreshold);
        if (s.priority_weights?.highThreshold) setHighThreshold(s.priority_weights.highThreshold);
        if (s.ai_config?.duplicateRadiusMeters) setDupRadius(s.ai_config.duplicateRadiusMeters);
        if (s.ai_config?.simulatedRainfallMm != null) setRainfallMm(s.ai_config.simulatedRainfallMm);
      })
      .catch(() => null);

    if (isAdmin) {
      authFetch('/api/admin/users')
        .then((r) => r.json())
        .then((d) => setUsersList(d.users ?? []))
        .catch(() => null);
      authFetch('/api/admin/audit-logs')
        .then((r) => r.json())
        .then((d) => setAuditList(d.logs ?? []))
        .catch(() => null);
    }
  }, [isAdmin, section]);

  const handleRoleChange = async (userId: number, role: string) => {
    try {
      const res = await authFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setUsersList((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      onToast('User role updated and audited.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Role update failed.', 'error');
    }
  };

  const saveSetting = async (key: string, value: Record<string, unknown>) => {
    try {
      const res = await authFetch(`/api/admin/settings/${key}`, {
        method: 'PATCH',
        body: JSON.stringify({ value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast('System configuration saved.', 'success');
      onRefreshBootstrap();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleCreateDept = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({
          code: deptCode.toUpperCase(),
          name: deptName,
          description: `Municipal ${deptName} unit`,
          headEmail: deptEmail,
          slaHours: deptSla,
          activeCrewCount: 4,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setDeptCode('');
      setDeptName('');
      setDeptEmail('');
      onToast('Department added.', 'success');
      onRefreshBootstrap();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create department.', 'error');
    }
  };

  const handleCreateWard = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/wards', {
        method: 'POST',
        body: JSON.stringify({
          code: wardCode.toUpperCase(),
          name: wardName,
          city: cityName,
          state: cityState,
          zone: wardZone,
          population: 50000,
          centerLat: wardLat,
          centerLng: wardLng,
          areaSqKm: 4.5,
          riskBaseline: 40,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setWardCode('');
      setWardName('');
      onToast('Ward created.', 'success');
      onRefreshBootstrap();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create ward.', 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-8 text-sm text-amber-900 dark:text-amber-200">
        <div className="flex items-center gap-2 font-bold">
          <ShieldCheck className="h-5 w-5" />
          <span>Administrator Access Required</span>
        </div>
        <p className="mt-2">
          Sign in with an Administrator or Super Admin account to manage users, departments, wards, AI priority
          thresholds, and audit logs.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {section === 'admin-dashboard' && (
        <>
          <div>
            <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Administrator Control Overview</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Platform-wide governance for {cityName}, {cityState}. Logged in as {user?.name} ({user?.role}).
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
              <p className="text-xs text-slate-500">Registered users</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{usersList.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
              <p className="text-xs text-slate-500">Departments</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{departments.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
              <p className="text-xs text-slate-500">Configured wards</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">{wards.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
              <p className="text-xs text-slate-500">Audit records</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F9F92]">{auditList.length}</p>
            </div>
          </div>
        </>
      )}

      {section === 'admin-users' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">User &amp; Role Management</h1>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium text-[#14243A] dark:text-white">{u.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{u.email}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{u.isDemoAccount ? 'Demo' : 'Verified'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs text-[#14243A] dark:text-white"
                      >
                        <option value="citizen">Citizen</option>
                        <option value="officer">Municipal Officer</option>
                        <option value="admin">Administrator</option>
                        {user?.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'admin-departments' && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Department Configuration</h1>
          <form onSubmit={handleCreateDept} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 grid grid-cols-1 md:grid-cols-5 gap-3">
            <input required value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (e.g. TRF-01)" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <input required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Department Name" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <input required type="email" value={deptEmail} onChange={(e) => setDeptEmail(e.target.value)} placeholder="Head Email" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <input required type="number" min={4} max={720} value={deptSla} onChange={(e) => setDeptSla(Number(e.target.value))} placeholder="SLA hrs" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm font-mono text-[#14243A] dark:text-white" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded bg-[#14243A] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add Department
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Lead Email</th>
                  <th className="px-4 py-3 text-right">SLA</th>
                  <th className="px-4 py-3 text-right">Active Crews</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{d.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#14243A] dark:text-white">{d.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{d.headEmail}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{d.slaHours}h</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{d.activeCrewCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'admin-wards' && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Ward &amp; Area Management</h1>
          <form onSubmit={handleCreateWard} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 grid grid-cols-1 md:grid-cols-6 gap-3">
            <input required value={wardCode} onChange={(e) => setWardCode(e.target.value)} placeholder="Code" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <input required value={wardName} onChange={(e) => setWardName(e.target.value)} placeholder="Ward Name" className="md:col-span-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <input required value={wardZone} onChange={(e) => setWardZone(e.target.value)} placeholder="Zone" className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            <div className="flex gap-1">
              <input required type="number" step="0.0001" value={wardLat} onChange={(e) => setWardLat(Number(e.target.value))} className="w-1/2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-2 text-xs font-mono text-[#14243A] dark:text-white" />
              <input required type="number" step="0.0001" value={wardLng} onChange={(e) => setWardLng(Number(e.target.value))} className="w-1/2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-2 text-xs font-mono text-[#14243A] dark:text-white" />
            </div>
            <button type="submit" className="rounded bg-[#14243A] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              Add Ward
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Ward Name</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3 text-right">Coordinates</th>
                  <th className="px-4 py-3 text-right">Baseline Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {wards.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-mono text-xs">{w.code}</td>
                    <td className="px-4 py-3 font-medium text-[#14243A] dark:text-white">{w.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{w.zone}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                      {w.centerLat.toFixed(4)}, {w.centerLng.toFixed(4)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold">{w.riskBaseline}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'admin-ai' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 max-w-2xl space-y-5">
          <h1 className="text-xl font-bold text-[#14243A] dark:text-white">AI &amp; Priority Threshold Configuration</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Critical Priority Threshold</label>
              <input type="number" value={criticalThreshold} onChange={(e) => setCriticalThreshold(Number(e.target.value))} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-[#14243A] dark:text-white" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">High Priority Threshold</label>
              <input type="number" value={highThreshold} onChange={(e) => setHighThreshold(Number(e.target.value))} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-[#14243A] dark:text-white" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Duplicate Radius (meters)</label>
              <input type="number" value={dupRadius} onChange={(e) => setDupRadius(Number(e.target.value))} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-[#14243A] dark:text-white" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Simulated Rainfall Baseline (mm)</label>
              <input type="number" value={rainfallMm} onChange={(e) => setRainfallMm(Number(e.target.value))} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-[#14243A] dark:text-white" />
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() =>
                saveSetting('priority_weights', {
                  severity: 0.35,
                  publicSafety: 0.25,
                  recurrence: 0.2,
                  duration: 0.1,
                  density: 0.1,
                  criticalThreshold,
                  highThreshold,
                  mediumThreshold: 40,
                })
              }
              className="rounded-md bg-[#14243A] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Priority Weights
            </button>
            <button
              type="button"
              onClick={() =>
                saveSetting('ai_config', {
                  modelName: 'gemini-helium',
                  duplicateRadiusMeters: dupRadius,
                  duplicateMinSimilarity: 0.65,
                  requireHumanConfirmationForWorkOrders: true,
                  weatherRiskBoostEnabled: true,
                  simulatedRainfallMm: rainfallMm,
                })
              }
              className="rounded-md bg-[#0F9F92] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save AI Settings
            </button>
          </div>
        </div>
      )}

      {section === 'admin-settings' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 max-w-2xl space-y-4">
          <h1 className="text-xl font-bold text-[#14243A] dark:text-white">City &amp; System Settings</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            NagarNexus AI is city-agnostic. Reconfigure the active municipality name and state below.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Active City</label>
              <input value={cityName} onChange={(e) => setCityName(e.target.value)} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">State / Region</label>
              <input value={cityState} onChange={(e) => setCityState(e.target.value)} className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white" />
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              saveSetting('city_config', {
                cityName,
                state: cityState,
                country: 'India',
                centerLat: 26.8467,
                centerLng: 80.9462,
                defaultZoom: 12,
                currency: 'INR',
                dataNotice: `Configured for ${cityName}, ${cityState}. Demonstration records clearly marked.`,
              })
            }
            className="rounded-md bg-[#14243A] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Save City Configuration
          </button>
        </div>
      )}

      {section === 'admin-audit' && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Audit Logs</h1>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditList.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{formatDate(a.createdAt)}</td>
                    <td className="px-4 py-3 text-xs text-[#14243A] dark:text-slate-200">
                      {a.actorEmail} <span className="text-slate-400">({a.actorRole})</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#2563EB] dark:text-blue-400">{a.action}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {a.entityType} · {a.entityId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
