import { ShieldCheck, ArrowRight, UserCheck, Building2, Lock } from 'lucide-react';

interface AuthViewProps {
  mode: 'login' | 'register';
  signingIn: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onContinuePublic: () => void;
}

export function AuthView({
  mode,
  signingIn,
  error,
  onGoogleSignIn,
  onSwitchMode,
  onContinuePublic,
}: AuthViewProps) {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F5F7FA] dark:bg-[#0B1220] px-6 py-16 flex items-center justify-center">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] rounded-lg overflow-hidden">
        <div className="bg-[#14243A] text-white p-10 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-teal-300 tracking-wide">NagarNexus AI</p>
            <h1 className="mt-3 text-2xl font-bold leading-snug text-white">
              {mode === 'login'
                ? 'Access Your Civic Intelligence Workspace'
                : 'Create Your Citizen or Municipal Account'}
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Sign in securely with Google to report geo-tagged infrastructure issues, review AI inspection assessments,
              manage municipal workflows, and maintain an immutable audit trail.
            </p>
          </div>

          <div className="mt-10 space-y-4 text-sm text-slate-200">
            <div className="flex items-start gap-3">
              <UserCheck className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>Citizens submit photos, pin exact locations, track progress, and verify repairs.</span>
            </div>
            <div className="flex items-start gap-3">
              <Building2 className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>Municipal Officers review duplicates, confirm routing, and log inspections.</span>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>Administrators configure wards, priority weights, and access permissions.</span>
            </div>
          </div>
        </div>

        <div className="p-10 flex flex-col justify-center">
          <div className="flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800/80 w-fit mb-8">
            <button
              type="button"
              onClick={() => onSwitchMode('login')}
              className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#14243A] text-[#14243A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('register')}
              className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#14243A] text-[#14243A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          <h2 className="text-xl font-bold text-[#14243A] dark:text-white">
            {mode === 'login' ? 'Welcome back' : 'Join NagarNexus AI'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Authentication is verified server-side with Firebase Auth tokens. New accounts begin with Citizen access
            unless upgraded by an Administrator.
          </p>

          {error && (
            <div className="mt-5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={onGoogleSignIn}
            className="mt-7 w-full flex items-center justify-center gap-3 px-5 py-3 rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] dark:hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{signingIn ? 'Verifying Google sign-in…' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            onClick={onContinuePublic}
            className="mt-4 w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>Explore Public Map &amp; Intelligence</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Synthetic municipal records for Lucknow, Uttar Pradesh are available for evaluation without signing in.
            Actions that save reports or modify municipal state require verified authentication.
          </p>
        </div>
      </div>
    </div>
  );
}
