import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileArchive,
  Laptop,
  Package,
  Share2,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { getDistributionConfig, getShareableDownloadUrl } from '../../config/distribution';
import { useApp } from '../../context/AppContext';
import { PWAInstallButton } from './PWAInstallButton';

const APK_COMMAND =
  'npm install && npm run build && npm install --no-save @capacitor/core @capacitor/cli @capacitor/android && npx cap add android && npx cap sync android && cd android && ./gradlew assembleDebug';

const EXE_COMMAND =
  'npm install && npm run build && npm install --no-save electron electron-builder && npx electron-builder --win nsis --x64';

export function DownloadAppSection() {
  const { openDownloadPage, showToast } = useApp();
  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'apk' | 'exe' | 'share' | null>(null);

  const shareUrl = getShareableDownloadUrl(getDistributionConfig());

  const handleDownloadZip = async () => {
    if (zipBusy) return;
    setZipBusy(true);
    setZipProgress(4);
    setZipError(null);
    setZipStatus('Preparing project files...');
    try {
      const { downloadArcadeBoxSourceZip } = await import('../../utils/sourceExport');
      const { fileCount } = await downloadArcadeBoxSourceZip((pct, label) => {
        setZipProgress(pct);
        setZipStatus(label);
      });
      setZipStatus(`Downloaded (${fileCount} project files)`);
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setZipBusy(false);
    }
  };

  const copyText = async (key: 'apk' | 'exe' | 'share', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (key === 'share') {
        showToast('Shareable download link copied!');
      }
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore if clipboard API blocked
    }
  };

  return (
    <section
      id="download-packages"
      className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80"
    >
      <div className="p-5 flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Download &amp; App Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Share the public Android APK &amp; Windows EXE download page, install offline, or build native packages.
          </p>
        </div>
      </div>

      {/* 1. Public Download Page */}
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-blue-600/5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-500 shrink-0" />
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Arcade Box by RID1 Labs — Download Page
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Open the branded landing page for Android (.APK) &amp; Windows (.EXE) downloads and share one clean link.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => copyText('share', shareUrl)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080D1B] hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedKey === 'share' ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-blue-500" />
            )}
            <span>{copiedKey === 'share' ? 'Copied' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={openDownloadPage}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Open Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Quick Install & Source Code (Balanced 2-Card Grid) */}
      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Offline App (PWA)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Install straight to Android, iPhone, or desktop and cache all games offline.
            </p>
          </div>
          <div className="w-full [&>div]:w-full [&_button]:w-full [&_button]:justify-center">
            <PWAInstallButton />
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <FileArchive className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Source Bundle (.ZIP)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Complete project ZIP (no secrets) with Capacitor Android, Electron Windows &amp; build workflow.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={zipBusy}
              onClick={handleDownloadZip}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileArchive className="w-4 h-4 shrink-0" />
              <span>{zipBusy ? `Packing ${zipProgress}%` : 'Download Source (.ZIP)'}</span>
            </button>

            {(zipBusy || zipStatus || zipError) && (
              <div className="rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px]">
                {zipError ? (
                  <p className="text-rose-500 font-semibold">{zipError}</p>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5 truncate">
                      {!zipBusy && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                      <span className="truncate">{zipStatus}</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">{zipProgress}%</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Native Android APK & Windows EXE */}
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Laptop className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Android (.APK) &amp; Windows (.EXE) Local Build Commands
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Push the Source <strong>.ZIP</strong> to GitHub and{' '}
          <code className="font-mono">.github/workflows/build-native.yml</code> automatically compiles
          and publishes real <code className="font-mono">ArcadeBox-Android.apk</code> and{' '}
          <code className="font-mono">ArcadeBox-Windows.exe</code> files, or build locally:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-500" />
                Android .APK (Capacitor)
              </span>
              <button
                type="button"
                onClick={() => copyText('apk', APK_COMMAND)}
                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'apk' ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedKey === 'apk' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all leading-relaxed">
              {APK_COMMAND}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-blue-500" />
                Windows .EXE (Electron)
              </span>
              <button
                type="button"
                onClick={() => copyText('exe', EXE_COMMAND)}
                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'exe' ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedKey === 'exe' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all leading-relaxed">
              {EXE_COMMAND}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
