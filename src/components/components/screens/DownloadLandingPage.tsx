import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  Gamepad2,
  Globe,
  Link2,
  Monitor,
  Play,
  QrCode,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Swords,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  ANDROID_APK_FILENAME,
  BRAND_NAME,
  DistributionConfig,
  formatBytes,
  getDistributionConfig,
  getShareableDownloadUrl,
  LOCAL_APK_PATH,
  LOCAL_EXE_PATH,
  normalizeGithubRepo,
  probeHostedBinary,
  saveCustomDistribution,
  syncDistributionFromUrlParams,
  WINDOWS_EXE_FILENAME,
} from '../../config/distribution';
import { GAMES } from '../../data/games';
import { ArcadeLogo } from '../ui/ArcadeLogo';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface DownloadLandingPageProps {
  onOpenApp: () => void;
  showBackToApp?: boolean;
}

export function DownloadLandingPage({
  onOpenApp,
  showBackToApp = false,
}: DownloadLandingPageProps) {
  const [localProbe, setLocalProbe] = useState<{
    checked: boolean;
    hasApk: boolean;
    apkSize: number | null;
    hasExe: boolean;
    exeSize: number | null;
  }>({
    checked: false,
    hasApk: false,
    apkSize: null,
    hasExe: false,
    exeSize: null,
  });

  const [configVersion, setConfigVersion] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showPublishPanel, setShowPublishPanel] = useState(false);

  const [repoInput, setRepoInput] = useState('');
  const [apkInput, setApkInput] = useState('');
  const [exeInput, setExeInput] = useState('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  useEffect(() => {
    syncDistributionFromUrlParams();
    setConfigVersion((v) => v + 1);

    let active = true;
    Promise.all([
      probeHostedBinary(LOCAL_APK_PATH),
      probeHostedBinary(LOCAL_EXE_PATH),
    ]).then(([apkRes, exeRes]) => {
      if (!active) return;
      setLocalProbe({
        checked: true,
        hasApk: apkRes.available,
        apkSize: apkRes.sizeBytes,
        hasExe: exeRes.available,
        exeSize: exeRes.sizeBytes,
      });
    });

    return () => {
      active = false;
    };
  }, []);

  const distConfig: DistributionConfig = useMemo(() => {
    void configVersion;
    return getDistributionConfig({
      hasApk: localProbe.hasApk,
      hasExe: localProbe.hasExe,
    });
  }, [configVersion, localProbe.hasApk, localProbe.hasExe]);

  useEffect(() => {
    setRepoInput(distConfig.githubRepo);
    if (distConfig.source === 'custom') {
      setApkInput(distConfig.apkUrl ?? '');
      setExeInput(distConfig.exeUrl ?? '');
    }
  }, [distConfig.githubRepo, distConfig.source, distConfig.apkUrl, distConfig.exeUrl]);

  const shareUrl = useMemo(() => getShareableDownloadUrl(distConfig), [distConfig]);

  useEffect(() => {
    QRCode.toDataURL(shareUrl, {
      width: 200,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [shareUrl]);

  const apkSizeLabel = formatBytes(localProbe.apkSize);
  const exeSizeLabel = formatBytes(localProbe.exeSize);
  const hasRealApk = Boolean(distConfig.apkUrl);
  const hasRealExe = Boolean(distConfig.exeUrl);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const handleShareNative = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: BRAND_NAME,
          text: `Download ${BRAND_NAME} for Android (.APK) and Windows (.EXE) — ${GAMES.length} offline games + online multiplayer.`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopyShareLink();
  };

  const handleSaveDistribution = (e: React.FormEvent) => {
    e.preventDefault();
    saveCustomDistribution({
      githubRepo: repoInput,
      apkUrl: apkInput,
      exeUrl: exeInput,
    });
    setConfigVersion((v) => v + 1);
    setSavedBanner('Download links updated and embedded into your shareable URL.');
    window.setTimeout(() => setSavedBanner(null), 3500);
  };

  const handleClearDistribution = () => {
    setRepoInput('');
    setApkInput('');
    setExeInput('');
    saveCustomDistribution({ githubRepo: '', apkUrl: '', exeUrl: '' });
    setConfigVersion((v) => v + 1);
  };

  const handleDownloadZip = async () => {
    if (zipBusy) return;
    setZipBusy(true);
    setZipProgress(4);
    setZipError(null);
    setZipStatus('Bundling source & native workflows...');
    try {
      const { downloadArcadeBoxSourceZip } = await import('../../utils/sourceExport');
      const { fileCount } = await downloadArcadeBoxSourceZip((pct, label) => {
        setZipProgress(pct);
        setZipStatus(label);
      });
      setZipStatus(`Exported (${fileCount} project files)`);
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Source ZIP export failed.');
    } finally {
      setZipBusy(false);
    }
  };

  const detectedPlatform: 'android' | 'windows' | 'other' = useMemo(() => {
    if (typeof navigator === 'undefined') return 'other';
    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) return 'android';
    if (/windows|win32|win64/.test(ua)) return 'windows';
    return 'other';
  }, []);

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      {/* Clean Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060913]/92 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {showBackToApp && (
              <button
                type="button"
                onClick={onOpenApp}
                className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                aria-label="Back to Arcade Box"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <ArcadeLogo size={34} />
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                {BRAND_NAME}
              </p>
              <p className="text-[11px] font-medium text-slate-400 truncate">
                Official Installers · v1.8
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl border border-slate-700/80 bg-[#0D1426] hover:border-blue-500/60 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span className="hidden sm:inline">{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
              <span className="sm:hidden">{copiedLink ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenApp}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Play in Browser</span>
              <span className="sm:hidden">Play</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Hero */}
        <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0D1630] via-[#090F22] to-[#060913] border border-blue-500/25 p-6 sm:p-10 shadow-2xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-600/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-20 w-64 h-64 rounded-full bg-sky-500/10 blur-3xl"
          />

          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{GAMES.length} Arcade Games · Offline Ready · Online Multiplayer</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
              {BRAND_NAME}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Download the standalone installer for your device. Every single game and sound effect
              is bundled inside for offline play, while online multiplayer lobbies, global rankings,
              and cloud sync activate automatically whenever you connect to the internet.
            </p>
          </div>

          {/* Primary Download Options: Android APK & Windows EXE */}
          <div className="relative z-10 mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Android APK Card */}
            <div
              className={`rounded-2xl p-5 sm:p-6 border transition-all flex flex-col justify-between gap-5 ${
                detectedPlatform === 'android'
                  ? 'bg-[#0C192C] border-emerald-400/60 shadow-lg shadow-emerald-950/30'
                  : 'bg-[#0B1224]/95 border-slate-800 hover:border-emerald-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Android App (.APK)
                    </h2>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {ANDROID_APK_FILENAME}
                      {apkSizeLabel ? ` · ${apkSizeLabel}` : ''}
                    </p>
                  </div>
                </div>
                {detectedPlatform === 'android' && (
                  <span className="text-[11px] font-bold text-emerald-400 whitespace-nowrap">
                    Your Device
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Install directly on any Android phone or tablet (Android 7.0+). Includes touch
                joystick &amp; D-Pad controls, full offline game bundle, and Wi-Fi Hotspot play.
              </p>

              {hasRealApk && distConfig.apkUrl ? (
                <a
                  href={distConfig.apkUrl}
                  download={ANDROID_APK_FILENAME}
                  rel="noopener noreferrer"
                  className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download Android APK</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPublishPanel(true)}
                  className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Build &amp; Link Android APK</span>
                </button>
              )}
            </div>

            {/* Windows EXE Card */}
            <div
              className={`rounded-2xl p-5 sm:p-6 border transition-all flex flex-col justify-between gap-5 ${
                detectedPlatform === 'windows'
                  ? 'bg-[#0D1833] border-blue-400/60 shadow-lg shadow-blue-950/35'
                  : 'bg-[#0B1224]/95 border-slate-800 hover:border-blue-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/35 text-sky-400 flex items-center justify-center shrink-0">
                    <Monitor className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Windows Desktop (.EXE)
                    </h2>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {WINDOWS_EXE_FILENAME}
                      {exeSizeLabel ? ` · ${exeSizeLabel}` : ''}
                    </p>
                  </div>
                </div>
                {detectedPlatform === 'windows' && (
                  <span className="text-[11px] font-bold text-sky-400 whitespace-nowrap">
                    Your Device
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Standalone Windows 10/11 desktop installer (64-bit). Plays all {GAMES.length} games
                offline with full keyboard controls, desktop window, and Google cloud sync.
              </p>

              {hasRealExe && distConfig.exeUrl ? (
                <a
                  href={distConfig.exeUrl}
                  download={WINDOWS_EXE_FILENAME}
                  rel="noopener noreferrer"
                  className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 transition-all whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download Windows EXE</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPublishPanel(true)}
                  className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/45 text-sky-300 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Build &amp; Link Windows EXE</span>
                </button>
              )}
            </div>
          </div>

          {!hasRealApk && !hasRealExe && (
            <p className="relative z-10 mt-4 text-xs text-amber-200/90 text-center sm:text-left">
              Preview mode: export the Source <strong>.ZIP</strong> or link your GitHub Release below to enable 1-click direct <code className="font-mono">.apk</code> &amp; <code className="font-mono">.exe</code> downloads.
            </p>
          )}
        </section>

        {/* Publish & Link Real Installers Panel (collapsible) */}
        <section className="rounded-3xl bg-[#0D1426] border border-slate-800/90 overflow-hidden shadow-lg">
          <button
            type="button"
            onClick={() => setShowPublishPanel((prev) => !prev)}
            className="w-full p-5 sm:px-6 flex items-center justify-between gap-4 text-left hover:bg-slate-800/30 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-sky-400 flex items-center justify-center shrink-0">
                <Link2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-white">
                  {hasRealApk && hasRealExe
                    ? 'Connected Official Release Source'
                    : 'Generate & Host Real .APK and .EXE Installers'}
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  {distConfig.githubRepo
                    ? `Linked to github.com/${distConfig.githubRepo} (latest release)`
                    : distConfig.source === 'local-host'
                      ? 'Serving real installers from /downloads/'
                      : '1-click Source ZIP + free GitHub Actions automated native builds'}
                </p>
              </div>
            </div>
            {showPublishPanel ? (
              <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
            )}
          </button>

          {showPublishPanel && (
            <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-800/80 space-y-5">
              {/* Step 1: Export Source ZIP & Run GitHub Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                <div className="rounded-2xl bg-[#080D1B] border border-slate-800 p-4 space-y-3">
                  <p className="font-display text-sm font-bold text-white">
                    1. Compile Real .APK &amp; .EXE via GitHub Actions
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Download the ready-to-build project ZIP (pre-configured with Capacitor Android,
                    Electron Windows, and <code className="font-mono">.github/workflows/build-native.yml</code>
                    ). Push it to GitHub and both installers publish automatically to your public{' '}
                    <strong>Releases → latest</strong> page.
                  </p>
                  <button
                    type="button"
                    disabled={zipBusy}
                    onClick={handleDownloadZip}
                    className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <FileArchive className="w-4 h-4 shrink-0" />
                    <span>
                      {zipBusy ? `Packing Source ZIP ${zipProgress}%` : 'Download Source Bundle (.ZIP)'}
                    </span>
                  </button>
                  {(zipStatus || zipError) && (
                    <p
                      className={`text-[11px] font-medium ${
                        zipError ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {zipError || zipStatus}
                    </p>
                  )}
                </div>

                {/* Step 2: Connect GitHub Repo or Direct Binary URLs */}
                <form
                  onSubmit={handleSaveDistribution}
                  className="rounded-2xl bg-[#080D1B] border border-slate-800 p-4 space-y-3"
                >
                  <p className="font-display text-sm font-bold text-white">
                    2. Connect Your Published Release Link
                  </p>
                  <div className="space-y-2.5">
                    <div>
                      <label
                        htmlFor="dist-github-repo"
                        className="block text-[11px] font-semibold text-slate-300 mb-1"
                      >
                        GitHub Repository (auto-links latest APK &amp; EXE releases)
                      </label>
                      <input
                        id="dist-github-repo"
                        type="text"
                        value={repoInput}
                        onChange={(e) => setRepoInput(e.target.value)}
                        placeholder="e.g. rid1labs/arcadebox"
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D1426] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="dist-apk-url"
                          className="block text-[11px] font-semibold text-slate-400 mb-1"
                        >
                          Or direct .APK URL
                        </label>
                        <input
                          id="dist-apk-url"
                          type="url"
                          value={apkInput}
                          onChange={(e) => setApkInput(e.target.value)}
                          placeholder="https://.../ArcadeBox-Android.apk"
                          className="w-full min-h-[38px] px-3 rounded-xl bg-[#0D1426] border border-slate-700 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="dist-exe-url"
                          className="block text-[11px] font-semibold text-slate-400 mb-1"
                        >
                          Or direct .EXE URL
                        </label>
                        <input
                          id="dist-exe-url"
                          type="url"
                          value={exeInput}
                          onChange={(e) => setExeInput(e.target.value)}
                          placeholder="https://.../ArcadeBox-Windows.exe"
                          className="w-full min-h-[38px] px-3 rounded-xl bg-[#0D1426] border border-slate-700 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      className="flex-1 min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      Save &amp; Activate Download Buttons
                    </button>
                    {(distConfig.githubRepo || distConfig.source === 'custom') && (
                      <button
                        type="button"
                        onClick={handleClearDistribution}
                        className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {savedBanner && (
                    <p className="text-[11px] font-semibold text-emerald-400">{savedBanner}</p>
                  )}
                  {distConfig.githubRepo && (
                    <a
                      href={`https://github.com/${normalizeGithubRepo(distConfig.githubRepo)}/releases/latest`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[11px] text-sky-400 hover:underline"
                    >
                      <span>View GitHub Releases</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </form>
              </div>
            </div>
          )}
        </section>

        {/* Single Shareable Link + QR Code + Instant Web Install */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-7 rounded-3xl bg-[#0D1426] border border-slate-800/90 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
                <Share2 className="w-4 h-4" />
                <span>Single Shareable Download Link</span>
              </div>
              <h2 className="font-display text-lg font-bold text-white">
                Share Arcade Box with friends in one link
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Copy this link or scan the QR code to open this download page on Android or Windows.
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-2xl bg-[#060913] border border-slate-800">
              <span className="flex-1 min-w-0 truncate px-2 font-mono text-xs text-slate-300">
                {shareUrl}
              </span>
              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareNative}
                  aria-label="Share download link"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                <span className="font-semibold text-slate-200 block sm:inline">Prefer zero-installer browser app?</span>{' '}
                Install directly as an offline Web App.
              </div>
              <div className="shrink-0 w-full sm:w-auto [&_button]:w-full sm:[&_button]:w-auto [&_button]:justify-center">
                <PWAInstallButton />
              </div>
            </div>
          </div>

          <div className="md:col-span-5 rounded-3xl bg-[#0D1426] border border-slate-800/90 p-5 sm:p-6 flex items-center gap-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code for Arcade Box by RID1 Labs download page"
                className="w-28 h-28 rounded-2xl bg-white p-1.5 shrink-0"
              />
            ) : (
              <div className="w-28 h-28 rounded-2xl bg-slate-800 flex items-center justify-center shrink-0">
                <QrCode className="w-10 h-10 text-slate-500" />
              </div>
            )}
            <div className="min-w-0 space-y-1.5">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Scan on Mobile</span>
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Point your Android camera here to open this exact page and download the APK
                directly to your phone.
              </p>
            </div>
          </div>
        </section>

        {/* Offline Gameplay & Online Features */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-[#0D1426] border border-slate-800/90 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <WifiOff className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-white">
                  Offline Gameplay Included
                </h2>
                <p className="text-xs text-slate-400">
                  Play anywhere without Wi-Fi or mobile data
                </p>
              </div>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  All {GAMES.length} arcade, sports, puzzle, adventure, action &amp; reflex games
                  bundled locally inside the app
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Swords className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Full 5, 7, and 9-round AI Tournaments, difficulty modes, and synthesized WebAudio
                  music &amp; sound effects
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Gamepad2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Local XP, coins, store avatars/themes, daily missions, and local Wi-Fi Hotspot
                  play saved on your device
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-[#0D1426] border border-slate-800/90 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-sky-400 flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-white">
                  Online Features Preserved
                </h2>
                <p className="text-xs text-slate-400">
                  Activates seamlessly whenever internet is available
                </p>
              </div>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Real-time Online Multiplayer rooms &amp; synchronized online tournament voting
                  lobbies
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Google Sign-In authentication &amp; automatic cross-device cloud backup of high
                  scores, coins, and unlocked store items
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Global Leaderboards ranked by total XP, top scores, and category mastery
                </span>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 px-4 sm:px-6 text-center text-xs text-slate-500">
        {BRAND_NAME} · Built for Offline &amp; Online Play on Android, Windows, and Web
      </footer>
    </div>
  );
}
