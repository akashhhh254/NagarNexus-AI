import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, MapPin, Mic, MicOff, Sparkles, CheckCircle2, AlertTriangle, Loader2, Upload } from 'lucide-react';
import {
  ISSUE_CATEGORY_LABELS,
  SAMPLE_CIVIC_PHOTOS,
  type AiAnalysisResponse,
  type AppUserProfile,
  type IssueCategory,
  type SeverityLevel,
  type Ward,
} from '../types/civic.ts';
import { authFetch } from '../lib/firebase.ts';
import { CivicMap } from './CivicMap.tsx';
import { severityTextClass } from '../lib/formatters.ts';

interface ReportIssueViewProps {
  wards: Ward[];
  user: AppUserProfile | null;
  onRequireSignIn: () => void;
  onCreated: (complaintId: number, duplicatesFound: number) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ReportIssueView({
  wards,
  user,
  onRequireSignIn,
  onCreated,
  onToast,
}: ReportIssueViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('pothole');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [address, setAddress] = useState('Kanpur Road near Alambagh Metro Station, Lucknow');
  const [wardId, setWardId] = useState<string>(wards[2] ? String(wards[2].id) : '');
  const [lat, setLat] = useState(26.8108);
  const [lng, setLng] = useState(80.9049);
  const [affectedEst, setAffectedEst] = useState(650);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [source, setSource] = useState<'web' | 'voice'>('web');
  const [listening, setListening] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AiAnalysisResponse | null>(null);
  const [nearbyCount, setNearbyCount] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Image size must be 3 MB or smaller.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setAiResult(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickSample = (sample: (typeof SAMPLE_CIVIC_PHOTOS)[number]) => {
    setImageUrl(sample.path);
    setCategory(sample.category);
    if (!description.trim()) setDescription(sample.suggestedDesc);
    if (!title.trim()) setTitle(`${sample.label} reported on city corridor`);
    setAiResult(null);
    setError(null);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      onToast('Geolocation is not supported in this browser. Click the map to place a pin.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        onToast('GPS coordinates captured.', 'success');
      },
      () => {
        onToast('GPS access declined — click directly on the map to choose the location.', 'info');
      },
    );
  };

  const handleVoiceInput = () => {
    const SpeechRec = (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      onToast('Voice-to-text is unavailable in this browser. Please type your description.', 'info');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const recognition = new (SpeechRec as any)();
      recognition.lang = 'en-IN';
      recognition.interimResults = false;
      setListening(true);
      recognition.onresult = (event: { results: ArrayLike<{ 0: { transcript: string } }> }) => {
        const transcript = event.results[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
          setSource('voice');
        }
        setListening(false);
      };
      recognition.onerror = () => {
        setListening(false);
        onToast('Voice capture stopped. You can type or retry.', 'info');
      };
      recognition.onend = () => setListening(false);
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    if (!description.trim() && !imageUrl) {
      setError('Attach a photo or describe the infrastructure issue before running AI analysis.');
      return;
    }
    setError(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: description.trim(),
          imageUrl,
          categoryHint: category,
          latitude: lat,
          longitude: lng,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI analysis failed.');
      }
      const result: AiAnalysisResponse = data.analysis;
      setAiResult(result);
      setNearbyCount(data.nearbyCount ?? 0);
      setCategory(result.issue_type);
      setSeverity(result.severity);
      if (!title.trim()) {
        setTitle(`${ISSUE_CATEGORY_LABELS[result.issue_type] ?? result.issue_type} — ${address.split(',')[0]}`);
      }
      onToast(
        result.image_verified
          ? 'Multimodal AI inspection complete (image verified).'
          : 'Classification complete (text-only / fallback noted).',
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI analysis error.';
      setError(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (title.trim().length < 4 || description.trim().length < 8) {
      setError('Please enter a concise title and at least a short description.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          severity,
          latitude: lat,
          longitude: lng,
          address: address.trim() || `Lat ${lat}, Lng ${lng}`,
          wardId: wardId ? Number(wardId) : null,
          imageUrl,
          source,
          affectedCitizensEst: affectedEst,
          aiMeta: aiResult
            ? {
                analyzed: true,
                imageVerified: aiResult.image_verified,
                confidence: aiResult.confidence,
                engineMode: aiResult.engine_mode,
                summary: aiResult.structured_description,
                explanation: aiResult.explanation,
                recommendedAction: aiResult.recommended_action,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit report.');
      const dupesCount = Array.isArray(data.duplicates) ? data.duplicates.length : 0;
      onCreated(data.complaint.id, dupesCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#14243A] dark:text-white">Report an Infrastructure Issue</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload a photograph, capture GPS or click on the Lucknow map, run AI issue classification, and submit directly
          to the municipal PostgreSQL ledger.
        </p>
      </div>

      {!user && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-5 py-3.5 text-sm text-amber-900 dark:text-amber-200">
          <span>You can test AI photo inspection right now. Sign in with Google to save your complaint record.</span>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="rounded-md bg-[#14243A] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign In to Submit
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* Evidence Upload & Demo Samples */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#14243A] dark:text-white">01. Photographic Evidence</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">JPG, PNG, or WebP · Max 3 MB</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-6 text-center hover:border-[#2563EB] transition-colors cursor-pointer min-h-[160px]">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Selected issue evidence preview"
                    referrerPolicy="no-referrer"
                    className="h-36 w-full object-cover rounded-md"
                  />
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-[#14243A] dark:text-slate-200">
                      Click to upload field photograph
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Multimodal AI only verifies images when a photo is attached
                    </p>
                  </>
                )}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileUpload} className="hidden" />
              </label>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5" /> Try a sample demonstration photo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_CIVIC_PHOTOS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handlePickSample(s)}
                      className={`group relative overflow-hidden rounded-md border text-left transition-colors cursor-pointer ${
                        imageUrl === s.path
                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={s.path}
                        alt={s.label}
                        referrerPolicy="no-referrer"
                        className="h-16 w-full object-cover"
                      />
                      <span className="block px-2 py-1 text-[11px] font-medium text-[#14243A] dark:text-slate-200 truncate bg-white dark:bg-slate-900">
                        {s.label}
                      </span>
                    </button>
                  ))}
                </div>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl(null);
                      setAiResult(null);
                    }}
                    className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    Remove attached image
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Issue Description */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-bold text-[#14243A] dark:text-white">02. Issue Description</h2>
              <button
                type="button"
                onClick={handleVoiceInput}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  listening
                    ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{listening ? 'Stop voice input' : 'Voice report'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Report Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Waterlogging near Alambagh underpass lane"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-[#14243A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Detailed Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe road condition, water depth, safety risk, or how long the issue has persisted…"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-[#14243A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IssueCategory)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                >
                  {Object.entries(ISSUE_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Severity Estimate</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Estimated Affected Citizens</label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  value={affectedEst}
                  onChange={(e) => setAffectedEst(Number(e.target.value) || 250)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-[#14243A] dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Ward</label>
                <select
                  value={wardId}
                  onChange={(e) => setWardId(e.target.value)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                >
                  <option value="">Auto-detect nearest ward</option>
                  {wards.map((w) => (
                    <option key={w.id} value={String(w.id)}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Location Picker */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14243A] dark:text-white">03. Location &amp; Coordinates</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click anywhere on the map to pin the exact location or use GPS.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-[#14243A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Use GPS Location</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street landmark or address"
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-[#14243A] dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
                <span>{lat.toFixed(5)},</span>
                <span>{lng.toFixed(5)}</span>
              </div>
            </div>

            <CivicMap
              center={[lat, lng]}
              zoom={13}
              heightClass="h-[290px]"
              showZones={false}
              interactivePicker
              pickedLocation={[lat, lng]}
              onPickLocation={(newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
              }}
            />
          </div>
        </div>

        {/* Right Panel: AI Inspection & Submit */}
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2E] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#14243A] dark:text-white">AI Issue Analysis</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Runs server-side Gemini multimodal inspection when a photo is attached. Text-only reports are explicitly
              marked as unverified visually.
            </p>

            <button
              type="button"
              disabled={analyzing}
              onClick={handleRunAiAnalysis}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#2563EB] bg-[#2563EB]/10 hover:bg-[#2563EB]/15 px-4 py-2.5 text-sm font-semibold text-[#1D4ED8] dark:text-blue-300 transition-colors cursor-pointer disabled:opacity-60"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{analyzing ? 'Analyzing with AI…' : 'Analyze with AI'}</span>
            </button>

            {aiResult && (
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-sm">
                <div className="flex items-start gap-2 text-xs font-medium">
                  {aiResult.image_verified ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <span className={aiResult.image_verified ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    {aiResult.model_note}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Detected Type</p>
                    <p className="font-semibold text-[#14243A] dark:text-white mt-0.5">
                      {ISSUE_CATEGORY_LABELS[aiResult.issue_type] ?? aiResult.issue_type}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Severity</p>
                    <p className={`font-semibold capitalize mt-0.5 ${severityTextClass(aiResult.severity)}`}>
                      {aiResult.severity}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Confidence</p>
                    <p className="font-mono font-semibold tabular-nums text-[#14243A] dark:text-white mt-0.5">
                      {Math.round(aiResult.confidence * 100)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Est. Risk Score</p>
                    <p className="font-mono font-semibold tabular-nums text-[#14243A] dark:text-white mt-0.5">
                      {aiResult.risk_score}/100
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <p className="text-slate-500 dark:text-slate-400">Recommended Department</p>
                  <p className="font-semibold text-[#14243A] dark:text-white mt-0.5">{aiResult.recommended_department}</p>
                </div>

                <div className="text-xs">
                  <p className="text-slate-500 dark:text-slate-400">Recommended Action</p>
                  <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">{aiResult.recommended_action}</p>
                </div>

                {nearbyCount > 0 && (
                  <div className="rounded-md bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/50 p-3 text-xs text-orange-800 dark:text-orange-200">
                    {nearbyCount} existing complaint(s) found within 350m. On submission, duplicate suggestions will be
                    flagged for officer review rather than discarded.
                  </div>
                )}

                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {aiResult.explanation.map((line, idx) => (
                    <li key={idx}>• {line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-[#14243A] hover:bg-[#1C3250] dark:bg-[#2563EB] dark:hover:bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Submitting to Database…' : 'Submit Infrastructure Report'}
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Upon submission, NagarNexus AI calculates an explainable priority score, checks proximity duplicates, and
            queues your report for human municipal verification.
          </p>
        </div>
      </form>
    </div>
  );
}
