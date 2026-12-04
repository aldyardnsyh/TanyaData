import { ImageResponse } from 'next/og';
import { sharePublicMeta } from '@/lib/share/share-meta';

/**
 * Kartu preview Open Graph 1200×630 untuk tautan share.
 *
 * Isi: judul percakapan + merek TanyaData. Isi jawaban / kutipan dokumen
 * SENGAJA tidak dimasukkan, supaya preview di platform social tidak
 * membocorkan materi yang mungkin sensitif.
 *
 * Warna memakai token brand yang sama dengan aplikasi: forest #0B4433,
 * porcelain #F3F4EF, lime #C5D94B.
 */

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const FOREST = '#0B4433';
const PORCELAIN = '#F3F4EF';
const LIME = '#C5D94B';
const MUTED = 'rgba(243,244,239,0.72)';

export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const meta = sharePublicMeta(id);
  const title = meta.title;
  const sourceLine =
    meta.sourceCount > 0
      ? `Jawaban bersumber dari ${meta.sourceCount} dokumen`
      : 'Jawaban bersumber dari dokumen';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: FOREST,
          padding: '72px 80px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ width: 14, height: 14, borderRadius: 7, background: LIME, marginRight: 16 }} />
          <div style={{ display: 'flex', fontSize: 30, color: PORCELAIN, letterSpacing: '-0.01em' }}>
            TanyaData
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              fontSize: title.length > 60 ? 54 : 68,
              lineHeight: 1.12,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: PORCELAIN,
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              width: 120,
              height: 6,
              background: LIME,
              marginTop: 40,
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', fontSize: 26, color: MUTED }}>
          <div style={{ display: 'flex' }}>{sourceLine}</div>
          <div style={{ display: 'flex', marginLeft: 18 }}>·</div>
          <div style={{ display: 'flex', marginLeft: 18 }}>TanyaData</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
