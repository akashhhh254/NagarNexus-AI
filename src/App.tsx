import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  TrendingUp,
  User,
  Users,
  Wrench,
  X,
  MapPin,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AppUserProfile,
  ComplaintItem,
  Department,
  GeographicZone,
  MaintenanceTaskItem,
  PredictionItem,
  Ward,
} from './types/civic.ts';
import { ISSUE_CATEGORY_LABELS, STATUS_LABELS } from './types/civic.ts';
import { formatDate, humanize, severityTextClass, statusTextClass } from './lib/formatters.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { AboutPage, HowItWorksPage, IntelligenceOverviewPage, PublicMapView } from './components/PublicPages.tsx';
import { AuthView } from './components/AuthView.tsx';
import { ReportIssueView } from './components/ReportIssueView.tsx';
import { ComplaintDetail } from './components/ComplaintDetail.tsx';
import { PredictiveDashboard } from './components/PredictiveDashboard.tsx';
import { MaintenancePlanner } from './components/MaintenancePlanner.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { AdminPortal } from './components/AdminPortal.tsx';

type ToastState = { id: number; message: string; tone: 'success' | 'error' | 'info' } | null;

const PUBLIC_PAGES = new Set(['landing', 'about', 'how-it-works', 'intelligence', 'login', 'register']);

export default function App() {
  const [page, setPage] = useState<string>('landing');
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);
  const [previousPage, setPreviousPage] = useState<string>('municipal-complaints');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState>(null);

  // Auth state
  const [user, setUser] = useState<AppUserProfile | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeRoleView, setActiveRoleView] = useState<'citizen' | 'officer' | 'admin'>('officer');

  // Data state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cityName, setCityName] = useState('Lucknow');
  const [summary, setSummary] = useState({
    totalComplaints: 0,
    resolvedComplaints: 0,
    pendingComplaints: 0,
    criticalOpen: 0,
    highRiskZones: 0,
    activePredictions: 0,
  });
  const [wards, setWards] = useState<Ward[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [zones, setZones] = useState<GeographicZone[]>([]);
  const [predictions, setPredictions] = useState<PredictionItem[]>([]);
  const [tasks, setTasks] = useState<MaintenanceTaskItem[]>([]);
  const [notifications, setNotifications] = useState<
    Array<{ id: number; title: string; message: string; type: string; isRead: boolean; createdAt: string; complaintId: number | null }>
  >([]);

  // Complaint list filters
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatus, setTableStatus] = useState('all');
  const [tableSeverity, setTableSeverity] = useState('all');

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadAllData = useCallback(async () => {
    setLoadError(null);
    try {
      const [bootRes, compRes, zoneRes, predRes, taskRes, notifRes] = await Promise.all([
        fetch('/api/bootstrap'),
        fetch('/api/complaints'),
        fetch('/api/geospatial/zones'),
        fetch('/api/intelligence/predictions'),
        fetch('/api/maintenance/tasks'),
        fetch('/api/notifications'),
      ]);

      if (!bootRes.ok) throw new Error('Unable to reach NagarNexus AI backend.');
      const [boot, comp, zn, pr, tk, nf] = await Promise.all([
        bootRes.json(),
        compRes.json(),
        zoneRes.json(),
        predRes.json(),
        taskRes.json(),
        notifRes.json(),
      ]);

      setCityName(boot.cityConfig?.cityName || 'Lucknow');
      setSummary(boot.summary);
      setWards(boot.wards ?? []);
      setDepartments(boot.departments ?? []);
      setComplaints(comp.complaints ?? []);
      setZones(zn.zones ?? []);
      setPredictions(pr.predictions ?? []);
      setTasks(tk.tasks ?? []);
      setNotifications(nf.notifications ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Database connection unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const json = await res.json();
          setUser(json.user);
          if (json.user.role === 'citizen') setActiveRoleView('citizen');
          else if (json.user.role === 'officer') setActiveRoleView('officer');
          else setActiveRoleView('admin');
        }
      } catch {
        // Keep null if verification fails
      }
    });
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      const res = await authFetch('/api/auth/me');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not sync user account.');
      setUser(json.user);
      showToast(`Signed in as ${json.user.name}.`, 'success');
      if (json.user.role === 'citizen') {
        setActiveRoleView('citizen');
        setPage('citizen-dashboard');
      } else {
        setActiveRoleView(json.user.role === 'officer' ? 'officer' : 'admin');
        setPage('municipal-dashboard');
      }
      await loadAllData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    setPage('landing');
    showToast('Signed out successfully.', 'info');
  };

  const openComplaint = (id: number) => {
    if (page !== 'complaint-detail') setPreviousPage(page);
    setSelectedComplaintId(id);
    setPage('complaint-detail');
    setMobileMenuOpen(false);
  };

  const navigate = (nextPage: string) => {
    if (nextPage === 'login') setAuthMode('login');
    if (nextPage === 'register') setAuthMode('register');
    setPage(nextPage);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (page === 'my-complaints' && user && c.userId !== user.id) return false;
      if (tableStatus !== 'all' && c.status !== tableStatus) return false;
      if (tableSeverity !== 'all' && c.priorityTier !== tableSeverity) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.trim().toLowerCase();
        const hay = `${c.complaintNumber} ${c.title} ${c.address} ${c.wardName ?? ''} ${c.departmentName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, page, user, tableStatus, tableSeverity, tableSearch]);

  const isPublicLayout = PUBLIC_PAGES.has(page);

  const navGroups = [
    {
      heading: 'Citizen Portal',
      items: [
        { id: 'citizen-dashboard', label: 'Citizen Overview', icon: LayoutDashboard },
        { id: 'report', label: 'Report an Issue', icon: FilePlus2 },
        { id: 'my-complaints', label: 'My Complaints', icon: ClipboardList },
        { id: 'nearby', label: 'Nearby Issues', icon: MapPin },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'profile', label: 'Citizen Profile', icon: User },
      ],
    },
    {
      heading: 'Municipal Portal',
      items: [
        { id: 'municipal-dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
        { id: 'municipal-complaints', label: 'Complaint Queue', icon: ClipboardList },
        { id: 'public-map', label: 'Geospatial Intelligence', icon: MapIcon },
        { id: 'predictive', label: 'Predictive Risk', icon: TrendingUp },
        { id: 'maintenance', label: 'Maintenance Planner', icon: Wrench },
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      ],
    },
    {
      heading: 'Admin Portal',
      items: [
        { id: 'admin-dashboard', label: 'Admin Overview', icon: ShieldCheck },
        { id: 'admin-users', label: 'User Management', icon: Users },
        { id: 'admin-departments', label: 'Dept. Config', icon: Building2 },
        { id: 'admin-wards', label: 'Wards & Areas', icon: MapPin },
        { id: 'admin-ai', label: 'AI Thresholds', icon: Sliders },
        { id: 'admin-audit', label: 'Audit Logs', icon: ShieldAlert },
        { id: 'admin-settings', label: 'System Settings', icon: Settings },
      ],
    },
  ];

  const pageTitleMap: Record<string, string> = {
    'citizen-dashboard': 'Citizen Dashboard',
    report: 'Report an Issue',
    'my-complaints': 'My Complaints',
    nearby: 'Nearby Issues',
    notifications: 'Notifications',
    profile: 'Profile',
    'municipal-dashboard': 'Municipal Command Dashboard',
    'municipal-complaints': 'Complaint Management',
    'complaint-detail': 'Complaint Inspection',
    'public-map': 'Geospatial Intelligence',
    predictive: 'Predictive Risk Dashboard',
    maintenance: 'Maintenance Planner',
    departments: 'Department Directory',
    analytics: 'Analytics & Reports',
    'admin-dashboard': 'Admin Dashboard',
    'admin-users': 'User Management',
    'admin-departments': 'Department Configuration',
    'admin-wards': 'Ward & Area Management',
    'admin-ai': 'AI Configuration',
    'admin-audit': 'Audit Logs',
    'admin-settings': 'System Settings',
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1220] text-[#14243A] dark:text-slate-100">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-md px-4 py-3 text-sm font-medium shadow-lg border transition-all max-w-sm ${
            toast.tone === 'success'
              ? 'bg-[#14243A] text-white border-teal-500/40'
              : toast.tone === 'error'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-white dark:bg-[#14243A] text-[#14243A] dark:text-white border-slate-200 dark:border-slate-700'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* PUBLIC LAYOUT */}
      {isPublicLayout ? (
        <>
          <header className="sticky top-0 z-40 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1220]/95 backdrop-blur">
            <div className="mx-auto max-w-[1200px] h-full px-6 flex items-center justify-between gap-8">
              <button
                type="button"
                onClick={() => navigate('landing')}
                className="font-display text-lg font-extrabold tracking-tight text-[#14243A] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                NagarNexus AI
              </button>

              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => navigate('intelligence')}
                  className="hover:text-[#14243A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Intelligence
                </button>
                <button
                  type="button"
                  onClick={() => navigate('public-map')}
                  className="hover:text-[#14243A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Public Map
                </button>
                <button
                  type="button"
                  onClick={() => navigate('how-it-works')}
                  className="hover:text-[#14243A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  How It Works
                </button>
                <button
                  type="button"
                  onClick={() => navigate('about')}
                  className="hover:text-[#14243A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  About
                </button>
              </nav>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(user ? 'municipal-dashboard' : 'login')}
                  className="rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] dark:hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user ? 'Open Portal' : 'Sign In'}
                </button>
              </div>
            </div>
          </header>

          {loadError && (
            <div className="mx-auto max-w-[1200px] px-6 pt-4">
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div>
            </div>
          )}

          {page === 'landing' && (
            <LandingPage
              summary={summary}
              complaints={complaints}
              zones={zones}
              darkMode={darkMode}
              onToggleTheme={() => setDarkMode((d) => !d)}
              onNavigate={navigate}
              onSelectComplaint={(c) => openComplaint(c.id)}
            />
          )}
          {page === 'about' && <AboutPage onNavigate={navigate} />}
          {page === 'how-it-works' && <HowItWorksPage onNavigate={navigate} />}
          {page === 'intelligence' && <IntelligenceOverviewPage predictions={predictions} onNavigate={navigate} />}
          {(page === 'login' || page === 'register') && (
            <AuthView
              mode={authMode}
              signingIn={signingIn}
              error={authError}
              onGoogleSignIn={handleGoogleSignIn}
              onSwitchMode={(m) => {
                setAuthMode(m);
                setPage(m);
              }}
              onContinuePublic={() => navigate('public-map')}
            />
          )}
        </>
      ) : (
        /* WORKSPACE PORTAL LAYOUT */
        <div className="flex min-h-screen">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F192A]">
            <div className="h-16 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => navigate('landing')}
                className="font-display text-lg font-extrabold tracking-tight text-[#14243A] dark:text-white cursor-pointer"
              >
                NagarNexus AI
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
              {navGroups.map((group) => (
                <div key={group.heading}>
                  <p className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
                    {group.heading}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = page === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#14243A] text-white dark:bg-[#2563EB]'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              {user ? (
                <div className="space-y-2">
                  <div className="text-xs">
                    <p className="font-semibold text-[#14243A] dark:text-white truncate">{user.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 capitalize">{user.role.replace('_', ' ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="w-full rounded-md bg-[#14243A] dark:bg-[#2563EB] py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
              <div className="relative w-72 bg-white dark:bg-[#0F192A] h-full flex flex-col p-4 overflow-y-auto z-10">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-display font-extrabold text-lg text-[#14243A] dark:text-white">NagarNexus AI</span>
                  <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {navGroups.map((group) => (
                  <div key={group.heading} className="mb-5">
                    <p className="px-2 mb-1.5 text-xs font-semibold text-slate-400">{group.heading}</p>
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium ${
                          page === item.id ? 'bg-[#14243A] text-white' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F192A] px-4 lg:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer"
                  aria-label="Open menu"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
                  <span>{cityName}</span>
                  <span className="mx-2">/</span>
                  <span className="font-semibold text-[#14243A] dark:text-white">{pageTitleMap[page] ?? 'Workspace'}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Toggle color theme"
                >
                  {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('report')}
                  className="rounded-md bg-[#2563EB] hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Report Issue
                </button>
              </div>
            </header>

            <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
              {loading ? (
                <div className="space-y-4">
                  <div className="h-24 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                  <div className="h-80 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                </div>
              ) : (
                <>
                  {/* CITIZEN DASHBOARD */}
                  {page === 'citizen-dashboard' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">
                            Citizen Infrastructure Portal
                          </h1>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            Report civic problems with photos and GPS coordinates, inspect nearby issues, and track
                            verified municipal progress.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('report')}
                          className="rounded-md bg-[#14243A] dark:bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Submit New Report
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">City reports tracked</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">
                            {summary.totalComplaints}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">In progress / pending</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400">
                            {summary.pendingComplaints}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">Resolved &amp; verified</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#0F9F92]">
                            {summary.resolvedComplaints}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                        <h2 className="text-sm font-bold text-[#14243A] dark:text-white mb-3">Recent Reports in {cityName}</h2>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {complaints.slice(0, 6).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => openComplaint(c.id)}
                              className="w-full text-left py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded cursor-pointer"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#14243A] dark:text-white">{c.title}</p>
                                <p className="text-xs text-slate-500">
                                  {c.complaintNumber} · {c.wardName ?? 'Lucknow'} · {ISSUE_CATEGORY_LABELS[c.category] ?? c.category}
                                </p>
                              </div>
                              <span className={`text-xs font-semibold capitalize whitespace-nowrap ${statusTextClass(c.status)}`}>
                                {STATUS_LABELS[c.status] ?? c.status}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* REPORT ISSUE */}
                  {page === 'report' && (
                    <ReportIssueView
                      wards={wards}
                      user={user}
                      onRequireSignIn={() => navigate('login')}
                      onToast={showToast}
                      onCreated={async (id, dupes) => {
                        await loadAllData();
                        showToast(
                          dupes > 0
                            ? `Report saved. ${dupes} nearby potential duplicate(s) flagged for review.`
                            : 'Infrastructure report saved to PostgreSQL.',
                          'success',
                        );
                        openComplaint(id);
                      }}
                    />
                  )}

                  {/* MUNICIPAL DASHBOARD */}
                  {page === 'municipal-dashboard' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Municipal Command Dashboard</h1>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            Operational overview for {cityName} · Synthetic demonstration records clearly identified.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('predictive')}
                          className="rounded-md bg-[#0F9F92] hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Open Predictive Intelligence
                        </button>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">Total complaints</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">
                            {summary.totalComplaints}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">Critical open</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
                            {summary.criticalOpen}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">High-risk zones</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400">
                            {summary.highRiskZones}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5">
                          <p className="text-xs text-slate-500">Resolved cases</p>
                          <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#0F9F92]">
                            {summary.resolvedComplaints}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <div className="xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
                          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <h2 className="text-sm font-bold text-[#14243A] dark:text-white">Highest-Priority Triage Queue</h2>
                            <button
                              type="button"
                              onClick={() => navigate('municipal-complaints')}
                              className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              View all
                            </button>
                          </div>
                          <table className="w-full text-sm">
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {complaints.slice(0, 6).map((c) => (
                                <tr
                                  key={c.id}
                                  onClick={() => openComplaint(c.id)}
                                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                                >
                                  <td className="px-5 py-3">
                                    <p className="font-semibold text-[#14243A] dark:text-white">{c.title}</p>
                                    <p className="text-xs text-slate-500">
                                      {c.complaintNumber} · {c.wardName} · {c.departmentName ?? 'Pending'}
                                    </p>
                                  </td>
                                  <td className={`px-4 py-3 text-xs font-semibold capitalize whitespace-nowrap ${severityTextClass(c.priorityTier)}`}>
                                    {c.priorityTier}
                                  </td>
                                  <td className="px-5 py-3 text-right font-mono tabular-nums font-bold text-[#14243A] dark:text-white">
                                    {c.priorityScore}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-4">
                          <h2 className="text-sm font-bold text-[#14243A] dark:text-white">Top Risk Zones (Heuristic)</h2>
                          <div className="space-y-3">
                            {predictions.slice(0, 4).map((p) => (
                              <div key={p.id} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                                <div className="flex justify-between text-xs">
                                  <span className="font-semibold text-[#14243A] dark:text-white">{p.wardName}</span>
                                  <span className={`font-mono font-bold ${severityTextClass(p.riskCategory)}`}>
                                    {p.riskScore}/100
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">{ISSUE_CATEGORY_LABELS[p.category] ?? p.category}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* COMPLAINT QUEUE / MY COMPLAINTS */}
                  {(page === 'municipal-complaints' || page === 'my-complaints') && (
                    <div className="space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">
                            {page === 'my-complaints' ? 'My Submitted Complaints' : 'Complaint Management Queue'}
                          </h1>
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            {page === 'my-complaints' && !user
                              ? 'Sign in with Google to filter reports submitted by your account.'
                              : `Showing ${filteredComplaints.length} complaint record(s). Click any row to inspect AI analysis and audit history.`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('report')}
                          className="rounded-md bg-[#14243A] dark:bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          New Report
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-4">
                        <div className="relative md:col-span-2">
                          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            value={tableSearch}
                            onChange={(e) => setTableSearch(e.target.value)}
                            placeholder="Search ID, title, ward, department…"
                            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-[#14243A] dark:text-white"
                          />
                        </div>
                        <select
                          value={tableStatus}
                          onChange={(e) => setTableStatus(e.target.value)}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                        >
                          <option value="all">All statuses</option>
                          {Object.entries(STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                        <select
                          value={tableSeverity}
                          onChange={(e) => setTableSeverity(e.target.value)}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                        >
                          <option value="all">All priorities</option>
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500">
                              <th className="px-4 py-3">ID</th>
                              <th className="px-4 py-3">Title</th>
                              <th className="px-4 py-3">Category</th>
                              <th className="px-4 py-3">Department</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3 text-right">Priority</th>
                              <th className="px-4 py-3">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredComplaints.map((c) => (
                              <tr
                                key={c.id}
                                onClick={() => openComplaint(c.id)}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                              >
                                <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{c.complaintNumber}</td>
                                <td className="px-4 py-3 font-medium text-[#14243A] dark:text-white max-w-xs truncate">{c.title}</td>
                                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {ISSUE_CATEGORY_LABELS[c.category] ?? c.category}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {c.departmentName ?? 'Unassigned'}
                                </td>
                                <td className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${statusTextClass(c.status)}`}>
                                  {STATUS_LABELS[c.status] ?? c.status}
                                </td>
                                <td className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${severityTextClass(c.priorityTier)}`}>
                                  {c.priorityScore}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(c.createdAt)}</td>
                              </tr>
                            ))}
                            {filteredComplaints.length === 0 && (
                              <tr>
                                <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                                  No complaints found for the selected filter.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* COMPLAINT DETAIL */}
                  {page === 'complaint-detail' && selectedComplaintId && (
                    <ComplaintDetail
                      complaintId={selectedComplaintId}
                      departments={departments}
                      user={user}
                      activeRoleView={activeRoleView}
                      onBack={() => navigate(previousPage)}
                      onSelectComplaintId={(id) => setSelectedComplaintId(id)}
                      onToast={showToast}
                      onDataChanged={loadAllData}
                    />
                  )}

                  {/* GEOSPATIAL MAP & NEARBY */}
                  {(page === 'public-map' || page === 'nearby') && (
                    <PublicMapView
                      complaints={complaints}
                      zones={zones}
                      wards={wards}
                      departments={departments}
                      onSelectComplaint={(c) => openComplaint(c.id)}
                    />
                  )}

                  {/* PREDICTIVE DASHBOARD */}
                  {page === 'predictive' && (
                    <PredictiveDashboard predictions={predictions} user={user} onToast={showToast} />
                  )}

                  {/* MAINTENANCE PLANNER */}
                  {page === 'maintenance' && (
                    <MaintenancePlanner
                      tasks={tasks}
                      wards={wards}
                      departments={departments}
                      user={user}
                      onRefresh={loadAllData}
                      onToast={showToast}
                    />
                  )}

                  {/* DEPARTMENTS DIRECTORY */}
                  {page === 'departments' && (
                    <div className="space-y-6">
                      <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Municipal Departments</h1>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {departments.map((d) => {
                          const openCount = complaints.filter((c) => c.departmentId === d.id && c.status !== 'resolved').length;
                          return (
                            <div key={d.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 space-y-2">
                              <p className="font-mono text-xs text-[#0F9F92]">{d.code} · {d.slaHours}h SLA</p>
                              <h2 className="text-base font-bold text-[#14243A] dark:text-white">{d.name}</h2>
                              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{d.description}</p>
                              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs">
                                <span className="text-slate-500">{d.activeCrewCount} active crews</span>
                                <span className="font-mono font-semibold text-[#14243A] dark:text-white">{openCount} open</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ANALYTICS */}
                  {page === 'analytics' && <AnalyticsView />}

                  {/* NOTIFICATIONS */}
                  {page === 'notifications' && (
                    <div className="space-y-4 max-w-3xl">
                      <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Notifications</h1>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] divide-y divide-slate-100 dark:divide-slate-800">
                        {notifications.map((n) => (
                          <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-[#14243A] dark:text-white">{n.title}</p>
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{n.message}</p>
                              <p className="text-[11px] text-slate-400 mt-1">
                                {humanize(n.type)} · {formatDate(n.createdAt)}
                              </p>
                            </div>
                            {n.complaintId && (
                              <button
                                type="button"
                                onClick={() => openComplaint(n.complaintId!)}
                                className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap cursor-pointer"
                              >
                                View
                              </button>
                            )}
                          </div>
                        ))}
                        {notifications.length === 0 && (
                          <p className="p-6 text-sm text-slate-500">No notifications yet.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* CITIZEN PROFILE */}
                  {page === 'profile' && (
                    <div className="max-w-xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
                      <h1 className="text-xl font-bold text-[#14243A] dark:text-white">Account Profile</h1>
                      {user ? (
                        <div className="space-y-2 text-sm">
                          <p><span className="text-slate-500">Name:</span> <strong>{user.name}</strong></p>
                          <p><span className="text-slate-500">Email:</span> {user.email}</p>
                          <p><span className="text-slate-500">Role:</span> <span className="capitalize font-semibold">{user.role.replace('_', ' ')}</span></p>
                          <p><span className="text-slate-500">City Context:</span> {cityName}</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-sm text-slate-600 dark:text-slate-400">Sign in with Google to view your personal profile and saved submissions.</p>
                          <button
                            type="button"
                            onClick={() => navigate('login')}
                            className="rounded-md bg-[#14243A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                          >
                            Sign In
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ADMIN PORTAL */}
                  {page.startsWith('admin-') && (
                    <AdminPortal
                      section={
                        page as
                          | 'admin-dashboard'
                          | 'admin-users'
                          | 'admin-departments'
                          | 'admin-wards'
                          | 'admin-ai'
                          | 'admin-audit'
                          | 'admin-settings'
                      }
                      user={user}
                      departments={departments}
                      wards={wards}
                      onRefreshBootstrap={loadAllData}
                      onToast={showToast}
                    />
                  )}
                </>
              )}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
