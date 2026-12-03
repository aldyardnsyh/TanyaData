/**
 * Verifikasi sitasi + share ber-hash di lingkungan deploy.
 *
 * Men Apekan 3 hal:
 *  1. Marker [n] pada jawaban = NOMOR SITASI (harus <= jumlah `sources`).
 *     Marker yatim (claims tanpa sumber) = FAIL.
 *  2. `POST /api/share` scope=message menghasilkan URL ber-hash `#m-<messageId>`.
 *  3. `DELETE /api/share/:id` mencabut link (GET berikutnya 404).
 *
 * Jalankan: node scripts/verify-citation-share.mjs
 * Env opsional: QA_BASE_URL (default http://127.0.0.1:3000)
 */

const BASE = (process.env.QA_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const QUESTION = process.env.QA_QUESTION
  ?? 'Prosedur eskalasi dimulai dengan mengklasifikasikan kegagalan berdasarkan kode. '
     + 'Jika kegagalan melibatkan provider, apa tindakan standar dan kapan kasus di-eskalasi?';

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

  // --- 1. buat percakapan + kirim pertanyaan ---------------------------
  const created = await api('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ title: 'Verifikasi sitasi' }),
  });
  check(created.status === 201 && Boolean(created.body?.conversation?.id), 'buat percakapan', `status=${created.status}`);
  const conversationId = created.body?.conversation?.id;
  if (!conversationId) return;

  const sent = await api(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content: QUESTION }),
  });
  check(sent.status === 200, 'kirim pertanyaan', `status=${sent.status}`);
  const answer = String(sent.body?.answer ?? sent.body?.content ?? '');
  const sources = Array.isArray(sent.body?.sources) ? sent.body.sources : [];
  console.log(`\n--- jawaban (${answer.length} karakter) ---\n${answer.slice(0, 900)}\n`);
  console.log(`jumlah sources = ${sources.length}`);

  // --- 2. marker [n] harus <= jumlah sources ---------------------------
  const markers = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const unique = [...new Set(markers)].sort((a, b) => a - b);
  console.log(`marker ditemukan = [${unique.join(', ')}]`);
  const orphans = unique.filter((n) => n < 1 || n > sources.length);
  check(markers.length > 0, 'jawaban punya marker [n]');
  check(orphans.length === 0, 'tidak ada marker yatim (claims tanpa sumber)', orphans.length ? `yatim=${orphans.join(',')}` : `max=${unique[unique.length - 1]} <= ${sources.length}`);
  unique.forEach((n) => {
    const src = sources[n - 1];
    console.log(`   [${n}] -> ${src ? `${src.docTitle ?? src.sourceId} | ${src.section ?? '-'} | hlm ${src.page ?? '-'}` : 'TIDAK ADA SUMBER'}`);
  });

  // --- 3. share scope=message -> URL ber-hash --------------------------
  const messages = await api(`/api/conversations/${conversationId}`);
  const assistant = (messages.body?.messages ?? []).filter((m) => m.role === 'assistant').pop();
  const messageId = assistant?.id;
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
