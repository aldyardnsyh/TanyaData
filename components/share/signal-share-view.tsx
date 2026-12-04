'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DOC_TYPE_LABEL,
  formatShareTimestamp,
  normalizeShareSnapshot,
  type ShareCitation,
  type ShareIdentity,
  type ShareMessage,
  type ShareSnapshotView,
} from '@/lib/ui/share-contract';
import { apiUrl } from '@/lib/ui/api-base';
import { PageHeading } from '@/components/signal/page-heading';
import { SectionRule } from '@/components/signal/section-rule';
import { StatusDot } from '@/components/signal/status-dot';
import { AdaptiveOutputView } from '@/components/signal/adaptive-output';

/**
 * Halaman share = BRIEF EDITORIAL, bukan layar aplikasi.
 *
 * Prinsip:
 *  - Pembaca membuka tautan dari chat kerja; yang ia butuh adalah DOKUMEN:
 *    judul, ringkasan, jawaban mengalir, lalu bukti yang bisa ditelusuri.
 *  - Tidak ada tombol "tampilkan bukti" dan tidak ada kartu sitasi bertumpuk.
 *    Bukti tampil sebagai daftar bernomor tepat di bawah jawaban yang memakainya.
 *  - Marker inline [n] adalah token interaktif: hover/fokus memunculkan pratinjau
 *    sumber (dokumen, bagian, halaman, kutipan), klik melompat ke butir buktinya.
 *    Nomor marker = nomor butir bukti pada jawaban yang sama, persis seperti di
 *    chat.
 */

type LoadState = 'loading' | 'ready' | 'notfound' | 'expired' | 'error';

const OUTPUT_LABEL: Record<string, string> = {
  kpi: 'Angka tunggal',
  table: 'Tabel',
  line: 'Grafik garis',
  bar: 'Grafik batang',
  donut: 'Distribusi',
  quote: 'Kutipan',
  timeline: 'Linimasa',
  parameter_report: 'Laporan parameter',
  none: 'Jawaban teks',
};

function stamp(iso: string): string {
  const value = formatShareTimestamp(iso);
  return value === '—' ? 'Waktu tidak tersedia' : value;
}

/* --------------------------------------------------------------- sitasi --- */

/**
 * Token marker inline. Number = nomor butir bukti pada jawaban yang sama.
 * Pratinjau muncul saat hover maupun saat fokus keyboard (bukan hanya mouse).
 */
function CitationToken({
  citation,
  number,
  anchorId,
}: {
  citation: ShareCitation;
  number: number;
  anchorId: string;
}) {
  const [open, setOpen] = useState(false);
  const where = citation.sectionPath || citation.docTitle || citation.sourceId || 'Dokumen';
  const preview = `${where}${citation.page != null ? ` · halaman ${citation.page}` : ''}`;

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <a
        href={`#${anchorId}`}
        title={preview}
        aria-label={`Sitasi ${number}: ${preview}`}
        className="mx-0.5 inline rounded-chip bg-forest-08 px-1 font-mono text-caption text-forest underline-offset-2 hover:bg-forest-08 focus-ring"
      >
        [{number}]
      </a>
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-0 z-30 mb-s1 w-[min(22rem,78vw)] rounded-control border border-[var(--border-hairline)] bg-porcelain p-s3 text-left shadow-float"
        >
          <span className="mono-meta">{preview}</span>
          {citation.quote && (
            <span className="mt-s1 block font-body text-caption leading-relaxed text-ink-72">
              “{citation.quote.length > 220 ? `${citation.quote.slice(0, 217).trimEnd()}…` : citation.quote}”
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Sisipkan marker sitasi ke teks jawaban.
 *
 * Dua format diterima:
 *  - `[3]` → format produksi (angka = nomor sitasi pada jawaban ini).
 *  - `[S3]` → format lama pada snapshot terdahulu.
 * Keduanya dipetakan ke nomor butir bukti yang sama supaya nomor marker inline
 * dan daftar bukti tidak pernah berbeda.
 */
function AnnotatedText({
  text,
  citations,
  citationIds,
  includeCitations,
  messageId,
}: {
  text: string;
  citations: ShareCitation[];
  citationIds: string[];
  includeCitations: boolean;
  messageId: string;
}) {
  if (!includeCitations || citations.length === 0) return <>{text}</>;

  const ordered = citationIds
    .map((id) => citations.find((citation) => citation.id === id))
    .filter((citation): citation is ShareCitation => Boolean(citation));

  const nodes: React.ReactNode[] = [];
  const parts = text.split(/(\[S?\d+\])/g);
  let cursor = 0;
  for (const part of parts) {
    const match = /^\[S?(\d+)\]$/.exec(part);
    if (match) {
      const raw = Number(match[1]);
      const index = part.startsWith('[S')
        ? ordered.findIndex((citation) => citation.id === `S${raw}`)
        : raw - 1;
      const citation = index >= 0 ? ordered[index] : undefined;
      if (citation && index >= 0) {
        nodes.push(
          <CitationToken
            key={`${citation.id}-${cursor}`}
            citation={citation}
            number={index + 1}
            anchorId={`bukti-${messageId}-${index + 1}`}
          />,
        );
        cursor += 1;
        continue;
      }
    }
    nodes.push(part);
  }
  return <>{nodes}</>;
}

/** Daftar bukti bernomor: penyeimbang kalimat dengan indentasi gantung. */
function EvidenceList({
  citations,
  messageId,
}: {
  citations: ShareCitation[];
  messageId: string;
}) {
  return (
    <ol className="mt-s4 flex flex-col gap-s3">
      {citations.map((citation, index) => (
        <li
          key={citation.id}
          id={`bukti-${messageId}-${index + 1}`}
          className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-s3 scroll-mt-s6"
        >
          <span className="font-mono text-caption text-forest tabular">[{index + 1}]</span>
          <div className="min-w-0">
            <p className="font-body text-caption text-ink-72">
              {citation.docTitle ?? citation.sourceId ?? 'Dokumen'}
              {citation.page != null ? ` · halaman ${citation.page}` : ''}
              {citation.sectionPath ? ` · ${citation.sectionPath}` : ''}
            </p>
            {citation.quote && (
              <blockquote className="mt-s1 max-w-[70ch] font-body text-body leading-relaxed text-ink-72">
                {citation.quote}
              </blockquote>
            )}
            {citation.documentIncluded && citation.anchorId && (
              <a
                href={`#chunk-${citation.anchorId}`}
                className="mt-s1 inline-flex items-center font-body text-caption font-semibold text-forest underline-offset-2 hover:underline focus-ring"
              >
                Lihat di dokumen
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------- identitas --- */

function IdentityLine({ identity }: { identity: ShareIdentity | null }) {
  if (!identity) {
    return <span className="font-body text-caption text-dark-muted">Identitas dokumen disembunyikan</span>;
  }
  const label = DOC_TYPE_LABEL[identity.docType];
  const fileName = identity.fileName ?? 'Nama berkas tidak tersedia';
  return (
    <span className="font-body text-caption text-dark-muted">
      {fileName}
      {identity.page !== null ? ` · halaman ${identity.page}` : ''} · {label}
    </span>
  );
}

/* ---------------------------------------------------------------Council--- */

function AssistantTurn({
  message,
  citations,
  includeCitations,
}: {
  message: ShareMessage;
  citations: ShareCitation[];
  includeCitations: boolean;
}) {
  const answer = message.answer ?? '';
  const evidence = includeCitations
    ? message.citationIds
        .map((id) => citations.find((citation) => citation.id === id))
        .filter((citation): citation is ShareCitation => Boolean(citation))
    : [];

  const provenance = [
    message.meta?.source,
    message.meta?.period,
    message.meta?.rowCount != null ? `${message.meta.rowCount} baris` : null,
  ].filter(Boolean) as string[];

  return (
    <div className="mt-s3">
      {message.guardrail ? (
        <>
          <p className="max-w-[70ch] font-body text-body leading-relaxed text-ink">
            Informasi ini tidak ditemukan pada sumber yang tersedia
          </p>
          {message.guardrail.keywords.length > 0 && (
            <p className="mt-s2 font-body text-caption text-ink-72">
              Kata kunci yang dicoba: {message.guardrail.keywords.join(', ')}
            </p>
          )}
        </>
      ) : (
        <p className="max-w-[70ch] font-body text-body leading-[1.75] text-ink">
          <AnnotatedText
            text={answer}
            citations={citations}
            citationIds={message.citationIds}
            includeCitations={includeCitations}
            messageId={message.id}
          />
        </p>
      )}

      {evidence.length > 0 && <EvidenceList citations={evidence} messageId={message.id} />}

      {provenance.length > 0 && (
        <p className="mono-meta mt-s3">
          {provenance.join(' · ')}
          {message.outputs.length > 0
            ? ` · ${message.outputs.map((output) => OUTPUT_LABEL[output.type] ?? output.type).join(', ')}`
            : ''}
        </p>
      )}
    </div>
  );
}

function Transcript({
  messages,
  citations,
  includeCitations,
}: {
  messages: ShareMessage[];
  citations: ShareCitation[];
  includeCitations: boolean;
}) {
  return (
    <div className="flex flex-col">
      {messages.map((message, index) => (
        <article
          key={message.id}
          id={`m-${message.id}`}
          data-share-message={message.id}
          className="animate-phrase-in pt-s5 first:pt-s3"
          style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}
        >
          {message.role === 'user' ? (
            <>
              <span className="mono-meta">Pertanyaan</span>
              <h2 className="mt-s1 max-w-[42ch] font-display text-title font-semibold text-ink">
                {message.question ?? 'Pertanyaan tidak tersedia'}
              </h2>
            </>
          ) : (
            <AssistantTurn
              message={message}
              citations={citations}
              includeCitations={includeCitations}
            />
          )}
        </article>
      ))}
    </div>
  );
}

function Results({ messages }: { messages: ShareMessage[] }) {
  const assistants = messages.filter((message) => message.role === 'assistant' && message.outputs.length > 0);
  if (assistants.length === 0) {
    return (
      <div className="flex items-center gap-s2">
        <StatusDot tone="neutral" />
        <p className="font-body text-body text-ink-72">Tidak ada hasil visual pada snapshot ini.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-s4">
      {assistants.map((message) => (
        <div key={message.id} className="flex flex-col gap-s2">
          <span className="mono-meta">Hasil · {stamp(message.createdAt)}</span>
          <AdaptiveOutputView outputs={message.outputs.slice(0, 2)} readOnly />
        </div>
      ))}
    </div>
  );
}

function ShareSkeleton() {
  return (
    <main className="page-container py-s5" aria-busy="true">
      <div className="skeleton mb-s3 h-10 w-2/3" />
      <div className="skeleton mb-s2 h-4 w-1/3" />
      <div className="skeleton mb-s5 h-5 w-40" />
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex flex-col gap-s2 pt-s5">
          <div className="skeleton h-s2 w-24" />
          <div className="skeleton h-s4 w-full" />
          <div className="skeleton h-s4 w-2/3" />
        </div>
      ))}
    </main>
  );
}

function StateShell({
  title,
  description,
  expired = false,
  onRetry,
}: {
  title: string;
  description: string;
  expired?: boolean;
  onRetry?: () => void;
}) {
  return (
    <main className="page-container py-s5">
      <PageHeading title={title} caption={description} />
      <div className="flex min-h-[40vh] flex-col items-start justify-center gap-s3">
        {expired && (
          <span className="inline-flex items-center gap-s2">
            <StatusDot tone="error" />
            <span className="font-body text-body text-ink">Tautan tidak berlaku</span>
          </span>
        )}
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="touch-44 rounded-control border border-forest px-s3 font-display text-label font-semibold text-forest focus-ring"
          >
            Coba lagi
          </button>
        ) : (
          <Link
            href="/"
            className="touch-44 inline-flex items-center rounded-control border border-[var(--border-hairline)] px-s3 font-display text-label font-semibold text-ink focus-ring"
          >
            Kembali ke TanyaData
          </Link>
        )}
      </div>
    </main>
  );
}

/**
 * Halaman /share/[id]: brief read-only. Enam bagian digantikan oleh alur
 * editorial: masthead, ringkasan, transkrip + bukti per jawaban, hasil visual,
 * lalu footer.
 */
export function SignalShareView({ id }: { id: string }) {
  const [state, setState] = useState<LoadState>('loading');
  const [snapshot, setSnapshot] = useState<ShareSnapshotView | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setState('loading');

    fetch(apiUrl(`/api/share/${encodeURIComponent(id)}`), { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return { kind: 'notfound' as const };
        if (response.status === 410) return { kind: 'expired' as const };
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          const code = body?.error?.code;
          if (code === 'EXPIRED' || code === 'REVOKED') return { kind: 'expired' as const };
          return { kind: 'error' as const };
        }
        const json = await response.json();
        return { kind: 'ready' as const, data: normalizeShareSnapshot(json) };
      })
      .then((result) => {
        if (cancelled) return;
        if (result.kind === 'ready') {
          setSnapshot(result.data);
          setState('ready');
        } else {
          setState(result.kind);
        }
      })
      .catch((error: unknown) => {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return;
        setState('error');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, attempt]);

  // Tautan ber-hash `#m-<messageId>`: gulir ke bubble itu (SHARE-01).
  useEffect(() => {
    if (state !== 'ready' || !snapshot?.focusMessageId) return;
    const el = document.getElementById(`m-${snapshot.focusMessageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    (el as HTMLElement).style.outline = '2px solid var(--color-lime, #C5D94B)';
    (el as HTMLElement).style.outlineOffset = '10px';
  }, [state, snapshot]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  if (state === 'loading') return <ShareSkeleton />;
  if (state === 'notfound') {
    return (
      <StateShell
        title="Tautan berbagi tidak ditemukan"
        description="Periksa kembali alamat atau minta tautan baru."
      />
    );
  }
  if (state === 'expired') {
    return (
      <StateShell
        title="Tautan berbagi ini sudah tidak berlaku"
        description="Minta tautan baru dari pembuatnya."
        expired
      />
    );
  }
  if (state === 'error' || !snapshot) {
    return (
      <StateShell
        title="Halaman gagal dimuat"
        description="Coba lagi."
        onRetry={retry}
      />
    );
  }

  const sourceCount = new Set(
    snapshot.messages.flatMap((message) =>
      message.citationIds
        .map((id) => snapshot.citations.find((citation) => citation.id === id))
        .filter((citation): citation is ShareCitation => Boolean(citation))
        .map((citation) => citation.docTitle ?? citation.sourceId ?? citation.id),
    ),
  ).size;

  return (
    <main className="pb-s5">
      {/* Masthead: identitas dokumen, bukan panel aplikasi. */}
      <header className="bg-forest text-porcelain">
        <div className="page-container py-s5">
          <div className="flex items-center gap-s2">
            <span className="h-2.5 w-2.5 rounded-full bg-lime" aria-hidden="true" />
            <span className="font-display text-label text-porcelain">TanyaData</span>
          </div>
          <h1 className="mt-s4 max-w-[24ch] font-display text-display text-porcelain">
            {snapshot.title ?? 'Sesi tanpa judul'}
          </h1>
          <p className="mono-meta mt-s3 text-dark-muted">
            {stamp(snapshot.createdAt)}
            {sourceCount > 0 ? ` · ${sourceCount} sumber` : ''}
            {snapshot.kind === 'message' ? ' · satu jawaban' : ''}
          </p>
          <div className="mt-s3">
            <IdentityLine identity={snapshot.identity} />
          </div>
          {!snapshot.includeCitations && (
            <p className="mt-s3 font-body text-caption text-dark-muted">
              Sitasi disembunyikan oleh pembuat tautan ini.
            </p>
          )}
        </div>
      </header>

      <div className="page-container">
        {/* Ringkasan: lead paragraph, tanpa kartu. */}
        {snapshot.summary && (
          <section aria-labelledby="share-summary" className="pt-s5">
            <h2 id="share-summary" className="mono-meta">
              Ringkasan
            </h2>
            <p className="mt-s2 max-w-[68ch] font-display text-label leading-[1.6] text-ink">
              {snapshot.summary}
            </p>
            <SectionRule className="mt-s5" />
          </section>
        )}

        {/* Transkrip + bukti per jawaban. */}
        <section aria-labelledby="share-transcript">
          <h2 id="share-transcript" className="sr-only">
            Pertanyaan dan jawaban
          </h2>
          <Transcript
            messages={snapshot.messages}
            citations={snapshot.citations}
            includeCitations={snapshot.includeCitations}
          />
          <SectionRule className="mt-s5" />
        </section>

        {/* Hasil visual. */}
        <section aria-labelledby="share-results" className="pt-s5">
          <h2 id="share-results" className="mono-meta">
            Hasil visual
          </h2>
          <div className="mt-s3">
            <Results messages={snapshot.messages} />
          </div>
        </section>
      </div>

      <footer className="page-container mt-s5 flex flex-wrap items-center justify-between gap-s3 border-t border-[var(--border-hairline)] pt-s3">
        <div className="flex flex-wrap items-center gap-s3">
          <span className="font-body text-caption text-ink-72">dibagikan dari TanyaData</span>
          <Link
            href="/"
            className="touch-44 inline-flex items-center font-body text-caption font-semibold text-forest underline-offset-2 hover:underline focus-ring"
          >
            TanyaData
          </Link>
        </div>
        <span className="mono-meta">{stamp(snapshot.createdAt)}</span>
      </footer>
    </main>
  );
}
