/**
 * Metadata publik untuk halaman share: judul, deskripsi, dan URL absolut untuk
 * preview kartu OG (Open Graph / Twitter card).
 *
 * Aturan yang dijaga di sini:
 *  - URL absolut SELALU dari `APP_ORIGIN` / `CORS_ALLOWED_ORIGINS` (konfigurasi
 *    server), TIDAK dari header `Host` (SEC-003/SSRF).
 *  - Halaman share tetap `noindex` untuk mesin pencari (SEC-002). Tag OG tetap
 *    diisi karena crawler social (Slack, Telegram, WhatsApp) membaca tag OG,
 *    bukan `robots.txt`; `X-Robots-Tag` tetapBkirim lewat next.config.
 *  - Deskripsi metadata tidak pernah memuat isi jawaban. Yang muncul hanya
 *    judul percakapan (konten yang memang sudah dipilih pengguna saat
 *    membagikan) dan jumlah sumber.
 */

import { getAllowedOrigins } from '@/lib/config/origin';
import { ensureWorkspaceReady } from '@/lib/db/migrate';
import { getShareSnapshot, type ShareSnapshot } from '@/lib/core/share';

export type SharePublicMeta = {
  title: string;
  description: string;
  /** URL absolut halaman share, null bila origin server tidak dikonfigurasi. */
  canonical: string | null;
  /** URL absolut kartu OG, null bila origin server tidak dikonfigurasi. */
  image: string | null;
  sourceCount: number;
  /** False bila snapshot tidak ada / expired / revoked. */
  available: boolean;
};

const FALLBACK_TITLE = 'Jawaban dari TanyaData';

function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/** Jumlah dokumen berbeda yang menyumbang sitasi. */
export function countShareSources(snapshot: ShareSnapshot | null): number {
  if (!snapshot) return 0;
  const docs = new Set<string>();
  for (const message of snapshot.payload.messages ?? []) {
    const citations = Array.isArray(message.citations) ? message.citations : [];
    for (const raw of citations) {
      const citation = raw as Record<string, unknown>;
      const doc = String(citation.docId ?? citation.docTitle ?? citation.sourceId ?? '').trim();
      if (doc) docs.add(doc);
    }
  }
  return docs.size;
}

function loadSnapshot(id: string): ShareSnapshot | null {
  try {
    const db = ensureWorkspaceReady();
    return getShareSnapshot(db, id);
  } catch {
    // Snapshot tidak ada / expired / revoked: halaman tetap dirender, tapi
    // metadata jatuh ke nilai generik dan preview tidak membocorkan isi.
    return null;
  }
}

/** Metadata siap pakai untuk `generateMetadata` dan route kartu OG. */
export function sharePublicMeta(id: string): SharePublicMeta {
  const snapshot = loadSnapshot(id);
  const origin = getAllowedOrigins()[0] ?? null;
  const rawTitle = String(snapshot?.payload?.title ?? '').trim();
  const title = rawTitle ? truncate(rawTitle, 90) : FALLBACK_TITLE;
  const sourceCount = countShareSources(snapshot);
  const description =
    sourceCount > 0
      ? `Jawaban bersumber dari ${sourceCount} dokumen, dengan sitasi yang bisa ditelusuri ke potongan sumbernya.`
      : 'Jawaban bersumber dari dokumen, dengan sitasi yang bisa ditelusuri ke potongan sumbernya.';
  const path = `/share/${encodeURIComponent(id)}`;
  return {
    title,
    description,
    canonical: origin ? `${origin}${path}` : null,
    image: origin ? `${origin}${path}/opengraph-image` : null,
    sourceCount,
    available: Boolean(snapshot),
  };
}
