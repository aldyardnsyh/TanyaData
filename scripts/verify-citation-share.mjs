/**
 * Verifikasi sitasi + share ber-hash di lingkungan deploy.
 *
 * Yang dicek:
 *  1. Marker [n] pada jawaban = NOMOR SITASI (harus <= jumlah `sources`).
 *     Marker yatim (klaim tanpa sumber) = FAIL.
 *  2. `POST /api/share` scope=message menghasilkan URL ber-hash `#m-<messageId>`.
 *  3. `DELETE /api/share/:id` mencabut link (GET berikutnya 404).
 *
 * Percakapan diberi attachment dokumen (seperti alur "Tanya dokumen ini" di UI)
 * supaya jalur composer dokumen aktif — pertanyaan prosedural tanpa SQL.
 *
 * Jalankan: node scripts/verify-citation-share.mjs
 * Env opsional: QA_BASE_URL (default http://127.0.0.1:3000)
 */

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const QUESTION = process.env.QA_QUESTION
  ?? 'Apa prosedur standar saat transaksi gagal, dan kapan kasus perlu di-eskalasi ke tim lain?';

let failures = 0;
function check(ok, label, extra = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  ${extra}` : ''}`);
}

async function api(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 200) }; }
  return { status: res.status, body };
}

const main = async () => {
  console.log(`BASE=${BASE}`);

  // --- 0. sumber dokumen untuk dilampirkan -----------------------------
  const sourcesResponse = await api('/api/sources?limit=50');
  const items = Array.isArray(sourcesResponse.body?.items) ? sourcesResponse.body.items : [];
  const documents = items.filter((item) => item.kind === 'document');
  if (!documents.length) {
    console.log('FAIL  tidak ada dokumen untuk dilampirkan');
    process.exit(1);
  }
  const preferred = documents.filter((doc) => /sop|kegagalan|transaksi|eskalasi|kebijakan|ketentuan/i.test(`${doc.id} ${doc.name}`));
  const chosen = (preferred.length ? preferred : documents).slice(0, 3);
  console.log(`dokumen dilampirkan: ${chosen.map((d) => d.id).join(', ')}`);

  // --- 1. buat percakapan + lampirkan dokumen ---------------------------
  const created = await api('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ title: 'Verifikasi sitasi' }),
  });
  check(created.status === 201 && Boolean(created.body?.conversation?.id), 'buat percakapan', `status=${created.status}`);
  const conversationId = created.body?.conversation?.id;
  if (!conversationId) return;

  for (const doc of chosen) {
    const attach = await api('/api/attachments', {
      method: 'POST',
      body: JSON.stringify({
        datasetId: doc.id,
        sourceId: doc.id,
        name: doc.name,
        activeInConversation: conversationId,
      }),
    });
    check(attach.status === 201 || attach.status === 200, `lampirkan dokumen ${doc.id}`, `status=${attach.status}`);
  }

  // --- 2. kirim pertanyaan ---------------------------------------------
  const sent = await api(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content: QUESTION }),
  });
  check(sent.status === 200, 'kirim pertanyaan', `status=${sent.status}`);

  const message = sent.body?.message ?? sent.body ?? {};
  const answer = String(message.answer ?? message.content ?? '');
  const sources = Array.isArray(message.sources) ? message.sources : [];
  console.log(`\n--- jawaban (${answer.length} karakter) ---\n${answer.slice(0, 1200)}\n`);
  console.log(`jumlah sources = ${sources.length}`);
  console.log(`guardrail = ${message.guardrail ? JSON.stringify(message.guardrail) : 'tidak ada'}`);
  console.log(`meta = ${JSON.stringify(message.meta ?? {}).slice(0, 400)}`);

  // --- 3. marker [n] harus <= jumlah sources ---------------------------
  const markers = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const unique = [...new Set(markers)].sort((a, b) => a - b);
  console.log(`marker ditemukan = [${unique.join(', ')}]`);
  const orphans = unique.filter((n) => n < 1 || n > sources.length);
  check(markers.length > 0, 'jawaban punya marker [n]');
  check(orphans.length === 0, 'tidak ada marker yatim (claims tanpa sumber)',
    orphans.length ? `YATIM=${orphans.join(',')}` : `max=${unique[unique.length - 1]} <= ${sources.length}`);
  unique.forEach((n) => {
    const src = sources[n - 1];
    console.log(`   [${n}] -> ${src ? `${src.docTitle ?? src.sourceId} | ${src.section ?? '-'} | hlm ${src.page ?? '-'}` : 'TIDAK ADA SUMBER'}`);
  });

  // --- 4. share scope=message -> URL ber-hash --------------------------
  const messageId = message.id;
  check(Boolean(messageId), 'pesan asisten tersedia untuk di-share', `id=${messageId ?? '-'}`);

  if (messageId) {
    const share = await api('/api/share', {
      method: 'POST',
      body: JSON.stringify({ conversationId, scope: 'message', messageId, confirmed: true }),
    });
    const url = String(share.body?.share?.url ?? '');
    console.log(`share url = ${url}`);
    check(share.status === 201, 'buat share scope=message', `status=${share.status}`);
    check(url.includes(`#m-${messageId}`), 'URL share ber-hash #m-<messageId>', url);
    check(share.body?.share?.scope === 'message', 'scope=message dikembalikan', String(share.body?.share?.scope));

    const shareId = share.body?.share?.id;
    if (shareId) {
      const fetched = await api(`/api/share/${shareId}`);
      check(fetched.status === 200, 'GET share sebelum revoke', `status=${fetched.status}`);
      const revoke = await api(`/api/share/${shareId}`, { method: 'DELETE' });
      check(revoke.status === 200, 'DELETE share (revoke)', `status=${revoke.status}`);
      const after = await api(`/api/share/${shareId}`);
      check(after.status === 404, 'GET share setelah revoke -> 404', `status=${after.status}`);
    }
  }

  console.log(`\nHASIL: ${failures === 0 ? 'PASS' : `FAIL (${failures} masalah)`}`);
  process.exit(failures === 0 ? 0 : 1);
};

main().catch((error) => {
  console.error('ERROR', error?.message ?? error);
  process.exit(2);
});
