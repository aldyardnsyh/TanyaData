/**
 * Regression test: marker sitasi [n] harus menunjuk nomor SITASI, bukan nomor
 * unit kalimat. Bug yang dicegah: satu sitasi dipecah menjadi beberapa unit,
 * LLM menulis [9]/[11] padahal hanya ada 8 sitasi → marker yatim di UI.
 *
 * Jalankan: npm run test:citation-markers
 */

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      let target = specifier.slice(2);
      if (!path.extname(target)) target += '.ts';
      return nextResolve(pathToFileURL(path.join(ROOT, target)).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { buildCleanEvidenceUnits, buildEvidenceUnits } = await import(
  pathToFileURL(path.join(ROOT, 'lib/ai/citation-format.ts')).href
);
const { validateComposedAnswer } = await import(
  pathToFileURL(path.join(ROOT, 'lib/ai/llm.ts')).href
);

const citations = [
  { chunk_id: 1, document_id: 'doc-a', section_path: 'Bagian A', page: 1, quote: 'Kalimat satu. Kalimat dua.' },
  { chunk_id: 2, document_id: 'doc-b', section_path: 'Bagian B', page: 2, quote: 'Kalimat tiga.' },
];

for (const [name, builder] of [
  ['buildEvidenceUnits', buildEvidenceUnits],
  ['buildCleanEvidenceUnits', buildCleanEvidenceUnits],
]) {
  test(`${name}: unit membawa citation_index sesuai sitasi asal`, () => {
    const units = builder(citations, 'kalimat');
    assert.ok(units.length >= 2, 'harus ada unit');
    assert.equal(units[0].citation_index, 0);
    assert.equal(units[units.length - 1].citation_index, 1);
    assert.ok(
      units.every((u) => u.citation_index >= 0 && u.citation_index < citations.length),
      'citation_index harus di dalam rentang sitasi',
    );
  });
}

test('marker dalam rentang sitasi diterima', () => {
  const verdict = validateComposedAnswer('Klaim pertama [1] dan klaim kedua [2].', [1, 2], 2);
  assert.equal(verdict.ok, true, verdict.failures.join(','));
});

test('marker yatim [9]/[11] ditolak (marker_out_of_range)', () => {
  const verdict = validateComposedAnswer('Klaim [1], klaim lain [9], lagi [11].', [1, 9, 11], 2);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.failures.includes('marker_out_of_range'), verdict.failures.join(','));
});

test('tanpa marker ditolak (missing_marker)', () => {
  const verdict = validateComposedAnswer('Klaim tanpa sumber.', [], 2);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.failures.includes('missing_marker'));
});
