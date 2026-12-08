import JSZip from 'jszip';
export async function downloadArcadeBoxSourceZip(onProgress?: (pct: number, label: string) => void): Promise<{ fileCount: number }> {
  onProgress?.(100, 'Already running from local source bundle');
  void JSZip;
  return { fileCount: 0 };
}
