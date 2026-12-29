export function severityTextClass(level: string): string {
  switch (level.toLowerCase()) {
    case 'critical':
      return 'text-red-700 dark:text-red-400';
    case 'high':
      return 'text-orange-700 dark:text-orange-400';
    case 'medium':
      return 'text-amber-700 dark:text-amber-400';
    case 'low':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function severityHex(level: string): string {
  switch (level.toLowerCase()) {
    case 'critical':
      return '#DC2626';
    case 'high':
      return '#EA580C';
    case 'medium':
      return '#D69E16';
    case 'low':
      return '#16A34A';
    default:
      return '#2563EB';
  }
}

export function statusTextClass(status: string): string {
  switch (status) {
    case 'resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'in_progress':
      return 'text-blue-700 dark:text-blue-400';
    case 'assigned':
      return 'text-teal-700 dark:text-teal-400';
    case 'under_review':
      return 'text-amber-700 dark:text-amber-400';
    case 'rejected':
    case 'linked_duplicate':
      return 'text-slate-500 dark:text-slate-400';
    default:
      return 'text-slate-700 dark:text-slate-300';
  }
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function humanize(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function daysSince(iso: string): number {
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diff / 86400000));
}
