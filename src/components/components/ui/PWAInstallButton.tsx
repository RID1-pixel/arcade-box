import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Laptop,
  QrCode,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { GAMES } from '../../data/games';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { showDownloadPage, openDownloadPage } = useApp();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    isPrivatePreview,
    swReady,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://arcadebox.app';

  useEffect(() => {
    if (!showGuide) return;
    QRCode.toDataURL(appUrl, {
      width: 176,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [appUrl, showGuide]);

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Installed · Offline Ready</span>
      </div>
    );
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const modalContent =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install ArcadeBox on your phone"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl animate-arcade-pop">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                      Install ArcadeBox v1.8
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Phone &amp; Laptop App · Opens 100% Offline
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Offline Status */}
              <div className="mt-4 px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {swReady
                    ? `Offline engine active — all ${GAMES.length} games cached on device`
                    : 'Offline caching activates automatically once opened directly in Chrome/Safari'}
                </span>
              </div>

              {isPrivatePreview && (
                <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 leading-relaxed flex gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                  <div>
                    <p className="font-bold">Private Preview Link Detected</p>
                    <p className="mt-0.5">
                      This dev preview URL requires a Google login, so Android Chrome&apos;s app
                      installer may show <em>&ldquo;This app cannot be installed&rdquo;</em>. To
                      install as an Android app, open the public <strong>Share / Published</strong>{' '}
                      link on your phone — or in Chrome choose{' '}
                      <strong>Add to Home screen → Create shortcut</strong>.
                    </p>
                  </div>
                </div>
              )}

              {!isPrivatePreview && isInIframe && (
                <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                  You&apos;re viewing inside an embedded preview. Copy the link below and open it
                  directly in <strong>Google Chrome</strong> (Android) or <strong>Safari</strong>{' '}
                  (iPhone) to install the app icon.
                </div>
              )}

              {/* QR Code for Desktop -> Phone */}
              {!isAndroid && !isIOS && qrDataUrl && (
                <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 flex items-center gap-4">
                  <img
                    src={qrDataUrl}
                    alt="Scan QR code to open ArcadeBox on your phone"
                    className="w-24 h-24 rounded-xl bg-white p-1 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-blue-500" />
                      Scan with Your Phone
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Point your phone camera at this QR code to open ArcadeBox in Chrome or Safari
                      and install it straight to your home screen.
                    </p>
                  </div>
                </div>
              )}

              {/* Copy App Link */}
              <div className="mt-4 flex items-center gap-2 p-2 rounded-2xl bg-slate-100 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800">
                <span className="flex-1 truncate px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {appUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              {/* Platform Steps */}
              <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                {!isIOS && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <p className="font-display font-bold text-slate-900 dark:text-white">
                      Android (Google Chrome · Offline App)
                    </p>
                    <p className="leading-relaxed">
                      1. Open the public <strong>Shared / Published</strong> link in{' '}
                      <strong>Google Chrome</strong> on Android.
                      <br />
                      2. Tap Chrome&apos;s <strong>⋮</strong> menu (top-right) →{' '}
                      <strong>Add to Home screen</strong> → <strong>Install</strong>.
                      <br />
                      3. If Chrome says &ldquo;cannot be installed&rdquo; on a private preview link,
                      pick <strong>Create shortcut</strong> or switch to the public Share link.
                    </p>
                  </div>
                )}

                {!isAndroid && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <p className="font-display font-bold text-slate-900 dark:text-white">
                      iPhone / iPad (Safari)
                    </p>
                    <p className="leading-relaxed">
                      1. Open ArcadeBox in <strong>Safari</strong>.<br />
                      2. Tap the <strong>Share</strong> button, then tap{' '}
                      <strong>Add to Home Screen</strong>.
                    </p>
                  </div>
                )}

                {!isAndroid && !isIOS && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <p className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Laptop className="w-3.5 h-3.5 text-blue-500" />
                      Laptop / Desktop (Chrome or Edge)
                    </p>
                    <p className="leading-relaxed">
                      1. Open the public <strong>Shared / Published</strong> link in{' '}
                      <strong>Chrome</strong> or <strong>Edge</strong>.<br />
                      2. Click the <strong>Install</strong> icon on the right side of the address bar
                      (or <strong>⋮ → Cast, save, and share → Install ArcadeBox</strong>) so it opens
                      like a native app even with no internet.
                    </p>
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-blue-600/8 border border-blue-500/25 space-y-2.5">
                  <div>
                    <p className="font-display font-bold text-slate-900 dark:text-white">
                      Android APK / Windows EXE Installers
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[11px]">
                      Need standalone <code className="font-mono">.apk</code> or{' '}
                      <code className="font-mono">.exe</code> files to share with friends? Open the
                      dedicated Arcade Box by RID1 Labs download page.
                    </p>
                  </div>
                  {!showDownloadPage && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowGuide(false);
                        openDownloadPage();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Open APK &amp; EXE Download Page</span>
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-2xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className={
          compact
            ? 'min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 py-1 rounded-lg sm:rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0'
            : 'min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        )}
        <span>
          {isInstallable
            ? compact
              ? 'Install'
              : 'Install App'
            : compact
              ? 'Get App'
              : isIOS
                ? 'Install on iPhone'
                : 'Download App'}
        </span>
      </button>

      {modalContent}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean | null>(null);
  const [bannerState, setBannerState] = useState<'offline' | 'online' | null>(() =>
    !isOnline ? 'offline' : null
  );

  useEffect(() => {
    let timerId: number | null = null;

    if (prevOnlineRef.current === null) {
      prevOnlineRef.current = isOnline;
      if (!isOnline) {
        setBannerState('offline');
        timerId = window.setTimeout(() => setBannerState(null), 4000);
      }
      return () => {
        if (timerId) window.clearTimeout(timerId);
      };
    }

    if (prevOnlineRef.current !== isOnline) {
      prevOnlineRef.current = isOnline;
      setBannerState(isOnline ? 'online' : 'offline');
      timerId = window.setTimeout(() => setBannerState(null), 4000);
    }

    return () => {
      if (timerId) window.clearTimeout(timerId);
    };
  }, [isOnline]);

  if (!bannerState) return null;

  const showingOffline = bannerState === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-lg transition-all animate-arcade-pop ${
        showingOffline
          ? 'bg-amber-500 text-slate-950'
          : 'bg-emerald-500 text-slate-950'
      }`}
    >
      {showingOffline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode — All {GAMES.length} games ready</span>
        </>
      ) : (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>Back Online — Cloud sync &amp; lobbies ready</span>
        </>
      )}
    </div>
  );
}
