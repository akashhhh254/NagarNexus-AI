import { useEffect, useState, type FormEvent } from 'react';
import { CloudRain, Search, SlidersHorizontal, ShieldAlert, Loader2, RefreshCw } from 'lucide-react';
import {
  ISSUE_CATEGORY_LABELS,
  type AppUserProfile,
  type PredictionItem,
} from '../types/civic.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatInr, severityTextClass } from '../lib/formatters.ts';

interface PredictiveDashboardProps {
  predictions: PredictionItem[];
  user: AppUserProfile | null;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface WeatherData {
  source: string;
  isSimulated: boolean;
  location: string;
  temperatureC: number;
  humidityPct: number;
  precipitationMm: number;
  windSpeedKmh: number;
  forecastNext3DaysMm: number[];
  drainageRiskModifier: number;
  note?: string;
}

interface WhatIfResult {
  isSimulated: boolean;
  label: string;
  metrics: {
    estimatedRiskReductionPoints: number;
    delayRiskEscalationPct: number;
    netRiskDeltaPoints: number;
    selectedTasksBudgetInr: number;
    deferredTaskCount: number;
  };
  recommendedFirst: Array<{
    taskCode: string;
    title: string;
    ward: string;
    priority: string;
    estimatedCostInr: number;
    adjustedRiskReduction: number;
  }>;
  deferredTasks: Array<{ taskCode: string; title: string; ward: string }>;
}

const SAMPLE_QUESTIONS = [
  'Which wards have the highest drainage risk?',
  'Which complaints are unresolved for more than seven days?',
  'Which locations have recurring pothole reports?',
  'Which department has the highest pending workload?',
];

export function PredictiveDashboard({ predictions, user, onToast }: PredictiveDashboardProps) {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [nlQuery, setNlQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    intent: string;
    answer: string;
    results: Record<string, unknown>[];
    dataLabel: string;
  } | null>(null);

  const [delayDays, setDelayDays] = useState(7);
  const [availableCrews, setAvailableCrews] = useState(3);
  const [rainfallMm, setRainfallMm] = useState(38);
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<WhatIfResult | null>(null);

  useEffect(() => {
    fetch('/api/intelligence/weather')
      .then((r) => r.json())
      .then((d) => setWeather(d))
      .catch(() => null);
    runSimulation(7, 3, 38);
  }, []);

  const runSearch = async (queryText: string) => {
    if (queryText.trim().length < 3) return;
    setSearching(true);
    try {
      const res = await fetch('/api/intelligence/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSearchResult(json);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Search failed.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(nlQuery);
  };

  const runSimulation = async (delay: number, crews: number, rain: number) => {
    setSimulating(true);
    try {
      const res = await fetch('/api/intelligence/what-if', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delayDays: delay, availableCrews: crews, rainfallMm: rain }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSimResult(json);
    } catch {
      onToast('Could not run simulation.', 'error');
    } finally {
      setSimulating(false);
    }
  };

  const handleRecompute = async () => {
    if (!user || !['officer', 'admin', 'super_admin'].includes(user.role)) {
      onToast('Sign in as a Municipal Officer or Admin to run baseline recalculation.', 'info');
      return;
    }
    try {
      const res = await authFetch('/api/intelligence/recompute', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(`Baseline heuristic scores recalculated across ${json.recomputed.length} wards.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Recompute failed.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Predictive Infrastructure Intelligence</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Explainable risk estimates derived from historical complaint frequency, proximity clustering, and rainfall
            sensitivity. Heuristic baselines and simulated scenarios are explicitly labeled.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRecompute}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C2E] px-4 py-2 text-xs font-semibold text-[#14243A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Recalculate Baseline</span>
        </button>
      </div>

      {/* Weather-Aware Risk Strip */}
      {weather && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CloudRain className="h-5 w-5 text-[#2563EB] mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-[#14243A] dark:text-white">
                Weather-Aware Drainage Risk Context — {weather.location}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {weather.isSimulated ? 'Simulated fallback scenario' : 'Live observation via Open-Meteo'}
                {weather.note ? ` · ${weather.note}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-500 block font-sans">Temp</span>
              <span className="text-sm font-bold text-[#14243A] dark:text-white">{weather.temperatureC}°C</span>
            </div>
            <div>
              <span className="text-slate-500 block font-sans">Precipitation</span>
              <span className="text-sm font-bold text-[#2563EB] dark:text-blue-400">{weather.precipitationMm} mm</span>
            </div>
            <div>
              <span className="text-slate-500 block font-sans">Humidity</span>
              <span className="text-sm font-bold text-[#14243A] dark:text-white">{weather.humidityPct}%</span>
            </div>
            <div>
              <span className="text-slate-500 block font-sans">Drainage Factor</span>
              <span className="text-sm font-bold text-[#0F9F92]">{weather.drainageRiskModifier.toFixed(2)}x</span>
            </div>
          </div>
        </div>
      )}

      {/* Natural Language Civic Search */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#14243A] dark:text-white">Natural Language Civic Search</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Queries map strictly to validated, parameterized PostgreSQL lookups — never arbitrary generated SQL.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder="Ask about drainage risk, overdue tickets, pothole hotspots, or workload…"
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-4 py-2 text-sm text-[#14243A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Search Records</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setNlQuery(q);
                runSearch(q);
              }}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1 text-xs text-slate-700 dark:text-slate-300 hover:border-[#2563EB] transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {searchResult && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-sm text-[#14243A] dark:text-slate-100 leading-relaxed">{searchResult.answer}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{searchResult.dataLabel}</p>
            {searchResult.results.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-left text-slate-500">
                      {Object.keys(searchResult.results[0]).map((key) => (
                        <th key={key} className="px-3 py-2 font-semibold capitalize">
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {searchResult.results.map((row, idx) => (
                      <tr key={idx}>
                        {Object.values(row).map((val, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                            {String(val ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Predictive Risk Zone Cards */}
      <div>
        <h2 className="text-lg font-bold text-[#14243A] dark:text-white mb-4">
          Active Ward Risk Indicators (Transparent Heuristic Baseline)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {predictions.map((p) => (
            <div key={p.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.wardName ?? 'Lucknow'} · {ISSUE_CATEGORY_LABELS[p.category] ?? p.category}
                    </p>
                    <h3 className={`mt-1 text-lg font-bold ${severityTextClass(p.riskCategory)}`}>
                      {p.riskCategory} Risk — <span className="font-mono tabular-nums">{p.riskScore}/100</span>
                    </h3>
                  </div>
                  <ShieldAlert className={`h-5 w-5 shrink-0 ${severityTextClass(p.riskCategory)}`} />
                </div>

                <ul className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  {p.evidence.map((ev, i) => (
                    <li key={i}>• {ev}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <p className="text-slate-500 dark:text-slate-400">
                  Heuristic confidence: <span className="font-mono">{Math.round(p.confidence * 100)}%</span> · Demo data
                </p>
                <p className="mt-1 font-medium text-[#14243A] dark:text-slate-200">{p.recommendedAction}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* What-If Simulation */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#14243A] dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#0F9F92]" />
              <span>What-If Maintenance Scenario Simulator</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hypothetical resource-allocation model — outputs are simulated planning estimates, not validated predictions.
            </p>
          </div>
          <button
            type="button"
            disabled={simulating}
            onClick={() => runSimulation(delayDays, availableCrews, rainfallMm)}
            className="rounded-md bg-[#0F9F92] hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {simulating ? 'Simulating…' : 'Run Simulation'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">Maintenance Delay</span>
              <span className="font-mono tabular-nums text-[#14243A] dark:text-white">{delayDays} days</span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              value={delayDays}
              onChange={(e) => setDelayDays(Number(e.target.value))}
              className="w-full accent-[#2563EB]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">Available Crews</span>
              <span className="font-mono tabular-nums text-[#14243A] dark:text-white">{availableCrews} squads</span>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              value={availableCrews}
              onChange={(e) => setAvailableCrews(Number(e.target.value))}
              className="w-full accent-[#0F9F92]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">Projected Rainfall</span>
              <span className="font-mono tabular-nums text-[#14243A] dark:text-white">{rainfallMm} mm</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={rainfallMm}
              onChange={(e) => setRainfallMm(Number(e.target.value))}
              className="w-full accent-[#2563EB]"
            />
          </div>
        </div>

        {simResult && (
          <div className="space-y-5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-slate-500">Est. risk reduction</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F9F92]">
                  -{simResult.metrics.estimatedRiskReductionPoints} pts
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Delay risk escalation</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
                  +{simResult.metrics.delayRiskEscalationPct}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Selected task budget</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">
                  {formatInr(simResult.metrics.selectedTasksBudgetInr)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Deferred tasks</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400">
                  {simResult.metrics.deferredTaskCount}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Highest-impact simulated dispatch order ({simResult.recommendedFirst.length} crews)
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-md border border-slate-200 dark:border-slate-800">
                {simResult.recommendedFirst.map((t, idx) => (
                  <div key={t.taskCode} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-mono text-xs text-slate-500 mr-2">0{idx + 1}. {t.taskCode}</span>
                      <span className="font-medium text-[#14243A] dark:text-white">{t.title}</span>
                      <p className="text-xs text-slate-500">{t.ward} · Est. {formatInr(t.estimatedCostInr)}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0F9F92] whitespace-nowrap">
                      -{t.adjustedRiskReduction} risk pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
