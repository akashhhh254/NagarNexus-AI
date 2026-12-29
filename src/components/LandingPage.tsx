import { ArrowRight, MapPin, ShieldAlert, Sun, Moon } from 'lucide-react';
import type { ComplaintItem, GeographicZone } from '../types/civic.ts';
import { CivicMap } from './CivicMap.tsx';

const HERO_IMG = '/src/assets/images/hero_smart_city_lucknow_1798547690102.jpg';
const OPS_IMG = '/src/assets/images/intelligence_command_center_1798547692168.jpg';
const IMG_POTHOLE = '/src/assets/images/civic_road_pothole_1798547691628.jpg';
const IMG_WATERLOG = '/src/assets/images/civic_waterlogging_1798547692952.jpg';
const IMG_STREETLIGHT = '/src/assets/images/civic_streetlight_night_1798547690991.jpg';
const IMG_WASTE = '/src/assets/images/civic_waste_zone_1798547693544.jpg';

interface LandingPageProps {
  summary: {
    totalComplaints: number;
    resolvedComplaints: number;
    pendingComplaints: number;
    criticalOpen: number;
    highRiskZones: number;
    activePredictions: number;
  };
  complaints: ComplaintItem[];
  zones: GeographicZone[];
  darkMode: boolean;
  onToggleTheme: () => void;
  onNavigate: (page: string) => void;
  onSelectComplaint: (complaint: ComplaintItem) => void;
}

export function LandingPage({
  summary,
  complaints,
  zones,
  darkMode,
  onToggleTheme,
  onNavigate,
  onSelectComplaint,
}: LandingPageProps) {
  return (
    <div className="bg-[#F5F7FA] dark:bg-[#0B1220] text-[#14243A] dark:text-slate-100">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#0B1625] text-white">
        <div className="relative min-h-[540px] flex items-center">
          <img
            src={HERO_IMG}
            alt="Aerial twilight view of Lucknow riverfront road and bridge corridor"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1625]/95 via-[#0B1625]/80 to-[#0B1625]/45" />
          <div className="relative z-10 mx-auto max-w-[1200px] w-full px-6 py-20 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wide text-teal-300">
                Lucknow Demonstration City · Hack Uttar Pradesh 2026
              </p>
              <h1 className="mt-4 text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight leading-[1.1] text-white">
                Cities That Predict Problems Before They Happen.
              </h1>
              <p className="mt-5 text-base lg:text-lg text-slate-200 leading-relaxed max-w-xl">
                Transforming urban infrastructure management through artificial intelligence, geospatial intelligence,
                and preventive maintenance. Predict Today. Prevent Tomorrow.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onNavigate('intelligence')}
                  className="inline-flex items-center gap-2 rounded-md bg-[#2563EB] hover:bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Explore Intelligence</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="text-sm font-semibold text-white underline underline-offset-4 decoration-white/50 hover:decoration-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Report an Issue
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH 4-COLUMN KPI STRIP (LIVE DB METRICS, CLEARLY LABELED) */}
      <section className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E]">
        <div className="mx-auto max-w-[1200px] px-6 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tracked civic reports</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-[#14243A] dark:text-white">
                {summary.totalComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Demo dataset · Lucknow</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Critical open issues</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
                {summary.criticalOpen}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Require immediate triage</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">High-risk spatial zones</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-400">
                {summary.highRiskZones}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Heuristic baseline model</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Resolved &amp; verified</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-[#0F9F92]">
                {summary.resolvedComplaints}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Across 6 departments</p>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE MAP PREVIEW & PREDICTIVE SPOTLIGHT */}
      <section className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#0F9F92]">Spatial Web &amp; Smart Civic Infrastructure</p>
            <h2 className="mt-2 text-2xl lg:text-3xl font-bold text-[#14243A] dark:text-white">
              Live City Infrastructure Map Preview
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Explore synthetic geo-tagged road defects, drainage blockages, sanitation hotspots, and heuristic risk zones
              mapped across 8 wards of Lucknow. Click any marker to inspect evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('public-map')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open full-screen GIS map</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
          <div className="lg:col-span-2">
            <CivicMap
              heightClass="h-[430px]"
              complaints={complaints}
              zones={zones}
              showZones
              onSelectComplaint={onSelectComplaint}
            />
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                <ShieldAlert className="h-4 w-4" />
                <span>Priority Risk Indicator · Heuristic Estimate</span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-[#14243A] dark:text-white">
                Ward 12 — Alambagh Drainage Basin
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Estimated waterlogging risk: <strong className="font-mono tabular-nums text-red-700 dark:text-red-400">87 / 100</strong>
              </p>

              <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Supporting evidence</p>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <li>14 historical drainage complaints in demo ledger</li>
                  <li>6 recurring reports logged within the last 30 days</li>
                  <li>Multiple nearby waterlogging alerts inside 150m cluster</li>
                </ul>
              </div>

              <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Recommended preventive action</p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  Inspect drainage infrastructure and schedule pre-monsoon desilting before peak rainfall arrives.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('predictive')}
              className="mt-6 w-full rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] dark:hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              View Predictive Dashboard
            </button>
          </div>
        </div>
      </section>

      {/* NUMBERED WORKFLOW */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E]">
        <div className="mx-auto max-w-[1200px] px-6 py-16">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl lg:text-3xl font-bold text-[#14243A] dark:text-white">
              From Reactive Complaints to Preventive Maintenance
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every civic report moves through a transparent, human-supervised pipeline combining multimodal inspection,
              proximity duplicate matching, and explainable priority scoring.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01. Capture & Geotag',
                body: 'Citizens upload real photographs, describe defects via text or voice, and attach exact GPS or manual map coordinates.',
              },
              {
                num: '02. Multimodal Verification',
                body: 'Server-side AI inspects attached photos to classify issues, estimate severity, and explicitly flag text-only submissions.',
              },
              {
                num: '03. Spatial Clustering',
                body: 'Haversine proximity checks compare nearby reports to suggest human-reviewed duplicate links without discarding tickets.',
              },
              {
                num: '04. Preventive Dispatch',
                body: 'Officers confirm department routing, schedule preventive maintenance tasks, and monitor ward-level risk reduction.',
              },
            ].map((item) => (
              <div key={item.num} className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-[#14243A] dark:text-white">{item.num}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* REAL PHOTO EVIDENCE SHOWCASE */}
      <section className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl lg:text-3xl font-bold text-[#14243A] dark:text-white">
              Eight Supported Infrastructure Categories
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Try our live multimodal detection pipeline directly on sample field inspection photographs or upload your own.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="text-sm font-semibold text-[#0F9F92] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Test AI issue detection
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { src: IMG_POTHOLE, title: 'Potholes & Road Cracks', dept: 'Road Maintenance', sla: '48h SLA' },
            { src: IMG_WATERLOG, title: 'Waterlogging & Drains', dept: 'Water & Drainage', sla: '18–24h SLA' },
            { src: IMG_STREETLIGHT, title: 'Streetlight Failures', dept: 'Electrical Department', sla: '36h SLA' },
            { src: IMG_WASTE, title: 'Garbage Overflow', dept: 'Sanitation Department', sla: '24h SLA' },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate('report')}
              className="group text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                <img
                  src={card.src}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-4">
                <h3 className="text-sm font-bold text-[#14243A] dark:text-white">{card.title}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {card.dept} · {card.sla}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* OPERATIONS CENTER SPLIT */}
      <section className="mx-auto max-w-[1200px] px-6 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 items-stretch rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] overflow-hidden">
          <div className="min-h-[280px] bg-slate-200 dark:bg-slate-800">
            <img
              src={OPS_IMG}
              alt="Municipal urban planning operations studio overlooking the city"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-8 lg:p-12 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#2563EB] dark:text-blue-400">Human-Supervised Governance</p>
            <h2 className="mt-2 text-2xl font-bold text-[#14243A] dark:text-white">
              Built for Accountable Municipal Decision-Making
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              NagarNexus AI never silently discards citizen complaints or automatically dispatches official work orders.
              Officers review every duplicate link, inspect explainable priority weights, and record mandatory reasoning
              whenever overriding AI recommendations.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('municipal-dashboard')}
                className="rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] dark:hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Open Municipal Portal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('citizen-dashboard')}
                className="rounded-md border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-[#14243A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Open Citizen Portal
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1220]">
        <div className="mx-auto max-w-[1200px] px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold text-[#14243A] dark:text-white">NagarNexus AI</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Predict Today. Prevent Tomorrow. · All Lucknow records shown are synthetic demonstration data.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400">
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#14243A] dark:hover:text-white cursor-pointer">
              About
            </button>
            <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-[#14243A] dark:hover:text-white cursor-pointer">
              How It Works
            </button>
            <button type="button" onClick={() => onNavigate('public-map')} className="hover:text-[#14243A] dark:hover:text-white cursor-pointer">
              Public Map
            </button>
            <button type="button" onClick={() => onNavigate('admin-dashboard')} className="hover:text-[#14243A] dark:hover:text-white cursor-pointer">
              Admin Portal
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 font-medium text-[#14243A] dark:text-slate-200 cursor-pointer"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </div>
        </div>
        <div className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-3 text-center text-xs text-slate-400">
          <MapPin className="inline h-3 w-3 mr-1" />
          Configured for Lucknow, Uttar Pradesh (Extensible across Indian cities) · Hack Uttar Pradesh 2026
        </div>
      </footer>
    </div>
  );
}
