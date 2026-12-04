import type { Metadata } from 'next';
import { SignalShareView } from '@/components/share/signal-share-view';
import { sharePublicMeta } from '@/lib/share/share-meta';

/**
 * Rute publik read-only. Tidak ada layout workspace, sidebar, atau composer.
 *
 * SEC-002: snapshot bearer tidak boleh masuk indeks mesin pencari, jadi
 * `robots` tetap noindex dan `X-Robots-Tag: noindex, nofollow` dikirim lewat
 * next.config untuk seluruh `/share/:path*`.
 *
 * Preview kartu OG tetap diisi: crawler social membaca tag Open Graph, bukan
 * aturan robots, jadi tautan yang ditaruh di chat bisa tampil sebagai kartu
 * alih-alih baris URL telanjang. Isi kartu = judul percakapan + merek, tanpa
 * isi jawaban.
 */

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const meta = sharePublicMeta(id);
  const imageUrl = meta.image;
  const image = imageUrl
    ? [{ url: imageUrl, width: 1200, height: 630, alt: meta.title }]
    : undefined;

  return {
    title: meta.title,
    description: meta.description,
    robots: { index: false, follow: false, nocache: true },
    ...(meta.canonical ? { alternates: { canonical: meta.canonical } } : {}),
    openGraph: {
      type: 'article',
      siteName: 'TanyaData',
      title: meta.title,
      description: meta.description,
      ...(meta.canonical ? { url: meta.canonical } : {}),
      ...(image ? { images: image } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: meta.title,
      description: meta.description,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignalShareView id={id} />;
}
