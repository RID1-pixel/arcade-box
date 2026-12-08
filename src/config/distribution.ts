/// <reference types="vite/client" />

export const BRAND_NAME = 'Arcade Box by RID1 Labs';
export const ANDROID_APK_FILENAME = 'ArcadeBox-Android.apk';
export const WINDOWS_EXE_FILENAME = 'ArcadeBox-Windows.exe';
export const LOCAL_APK_PATH = `/downloads/${ANDROID_APK_FILENAME}`;
export const LOCAL_EXE_PATH = `/downloads/${WINDOWS_EXE_FILENAME}`;

const STORAGE_REPO_KEY = 'arcadebox_dist_github_repo';
const STORAGE_APK_KEY = 'arcadebox_dist_apk_url';
const STORAGE_EXE_KEY = 'arcadebox_dist_exe_url';

export interface DistributionConfig {
  githubRepo: string;
  apkUrl: string | null;
  exeUrl: string | null;
  source: 'local-host' | 'env' | 'custom' | 'github-release' | 'unconfigured';
}

export function sanitizeDownloadUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/downloads/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeGithubRepo(raw: string | null | undefined): string {
  if (!raw) return '';
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  cleaned = cleaned.replace(/\.git$/i, '');
  cleaned = cleaned.replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return '';
}

export function getGithubReleaseUrls(repo: string): { apkUrl: string; exeUrl: string } | null {
  const normalized = normalizeGithubRepo(repo);
  if (!normalized) return null;
  return {
    apkUrl: `https://github.com/${normalized}/releases/latest/download/${ANDROID_APK_FILENAME}`,
    exeUrl: `https://github.com/${normalized}/releases/latest/download/${WINDOWS_EXE_FILENAME}`,
  };
}

export function syncDistributionFromUrlParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const repo = normalizeGithubRepo(params.get('repo'));
    const apk = sanitizeDownloadUrl(params.get('apk'));
    const exe = sanitizeDownloadUrl(params.get('exe'));

    if (repo) window.localStorage.setItem(STORAGE_REPO_KEY, repo);
    if (apk) window.localStorage.setItem(STORAGE_APK_KEY, apk);
    if (exe) window.localStorage.setItem(STORAGE_EXE_KEY, exe);
  } catch {
    // Ignore storage errors
  }
}

export function saveCustomDistribution(opts: {
  githubRepo?: string;
  apkUrl?: string;
  exeUrl?: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const repo = normalizeGithubRepo(opts.githubRepo);
    const apk = sanitizeDownloadUrl(opts.apkUrl);
    const exe = sanitizeDownloadUrl(opts.exeUrl);

    if (repo) window.localStorage.setItem(STORAGE_REPO_KEY, repo);
    else window.localStorage.removeItem(STORAGE_REPO_KEY);

    if (apk) window.localStorage.setItem(STORAGE_APK_KEY, apk);
    else window.localStorage.removeItem(STORAGE_APK_KEY);

    if (exe) window.localStorage.setItem(STORAGE_EXE_KEY, exe);
    else window.localStorage.removeItem(STORAGE_EXE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getDistributionConfig(localHost?: {
  hasApk: boolean;
  hasExe: boolean;
}): DistributionConfig {
  const envRepo = normalizeGithubRepo(import.meta.env.VITE_GITHUB_REPO as string | undefined);
  const envApk = sanitizeDownloadUrl(import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined);
  const envExe = sanitizeDownloadUrl(import.meta.env.VITE_EXE_DOWNLOAD_URL as string | undefined);

  let storedRepo = '';
  let storedApk: string | null = null;
  let storedExe: string | null = null;
  if (typeof window !== 'undefined') {
    try {
      storedRepo = normalizeGithubRepo(window.localStorage.getItem(STORAGE_REPO_KEY));
      storedApk = sanitizeDownloadUrl(window.localStorage.getItem(STORAGE_APK_KEY));
      storedExe = sanitizeDownloadUrl(window.localStorage.getItem(STORAGE_EXE_KEY));
    } catch {
      // Ignore storage errors
    }
  }

  const activeRepo = envRepo || storedRepo;
  const repoRelease = getGithubReleaseUrls(activeRepo);

  const apkUrl =
    (localHost?.hasApk ? LOCAL_APK_PATH : null) ||
    envApk ||
    storedApk ||
    repoRelease?.apkUrl ||
    null;

  const exeUrl =
    (localHost?.hasExe ? LOCAL_EXE_PATH : null) ||
    envExe ||
    storedExe ||
    repoRelease?.exeUrl ||
    null;

  let source: DistributionConfig['source'] = 'unconfigured';
  if (localHost?.hasApk || localHost?.hasExe) {
    source = 'local-host';
  } else if (envApk || envExe || envRepo) {
    source = 'env';
  } else if (storedApk || storedExe) {
    source = 'custom';
  } else if (storedRepo) {
    source = 'github-release';
  }

  return {
    githubRepo: activeRepo,
    apkUrl,
    exeUrl,
    source,
  };
}

export async function probeHostedBinary(urlPath: string): Promise<{
  available: boolean;
  sizeBytes: number | null;
}> {
  if (typeof window === 'undefined') return { available: false, sizeBytes: null };
  try {
    const res = await fetch(urlPath, { method: 'HEAD', cache: 'no-store' });
    if (!res.ok) return { available: false, sizeBytes: null };
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Ensure SPA index.html fallback is NEVER treated as an APK or EXE binary
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      return { available: false, sizeBytes: null };
    }
    const lenHeader = res.headers.get('content-length');
    const sizeBytes = lenHeader ? Number.parseInt(lenHeader, 10) : null;
    if (sizeBytes !== null && Number.isFinite(sizeBytes) && sizeBytes < 1024) {
      return { available: false, sizeBytes: null };
    }
    return { available: true, sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : null };
  } catch {
    return { available: false, sizeBytes: null };
  }
}

export function isDownloadRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  return (
    path === '/download' ||
    params.get('download') === '1' ||
    params.get('page') === 'download' ||
    hash === '#download'
  );
}

export function getShareableDownloadUrl(config?: DistributionConfig): string {
  if (typeof window === 'undefined') return 'https://arcadebox.app/download';
  const base = `${window.location.origin}/download`;
  if (!config) return base;

  const envRepo = normalizeGithubRepo(import.meta.env.VITE_GITHUB_REPO as string | undefined);
  const envApk = sanitizeDownloadUrl(import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined);
  const envExe = sanitizeDownloadUrl(import.meta.env.VITE_EXE_DOWNLOAD_URL as string | undefined);

  // If URLs came from local browser configuration rather than build env/local host,
  // append ?repo=... (or direct links) so anyone opening the shared link gets working downloads too.
  if (config.source === 'github-release' && config.githubRepo && !envRepo) {
    return `${base}?repo=${encodeURIComponent(config.githubRepo)}`;
  }
  if (config.source === 'custom' && !envApk && !envExe) {
    const params = new URLSearchParams();
    if (config.githubRepo) params.set('repo', config.githubRepo);
    if (config.apkUrl) params.set('apk', config.apkUrl);
    if (config.exeUrl) params.set('exe', config.exeUrl);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }
  return base;
}

export function formatBytes(bytes: number | null | undefined): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}
