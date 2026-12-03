/**
 * Unit test ZIP decompression guard (SEC-009).
 *
 * Membangun header ZIP sintetis (tanpa data sebenarnya) untuk membuktikan:
 *  - arsip dengan deklarasi uncompressed raksasa ditolak,
 *  - arsip dengan rasio kompresi ekstrem ditolak,
 *  - arsip wajar lolos,
 *  - EOCD hilang ditolak.
 *
 * Jalankan: npm run test:zip-guard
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

const { inspectZipBudget, ZipGuardError, ZIP_MAX_UNCOMPRESSED_BYTES } = await import(
  pathToFileURL(path.join(ROOT, 'lib/core/zip-guard.ts')).href
);

const EOCD_SIG = 0x06054b50;
const CDH_SIG = 0x02014b50;

function buildZip({ entries = 1, uncompressed, compressed }) {
  const cdSize = 46 * entries;
  const buf = Buffer.alloc(cdSize + 22);

  for (let i = 0; i < entries; i += 1) {
    const p = i * 46;
    buf.writeUInt32LE(CDH_SIG, p);
    buf.writeUInt32LE(compressed, p + 20);
    buf.writeUInt32LE(uncompressed, p + 24);
    // name/extra/comment lengths stay 0
  }

  const eocd = cdSize;
  buf.writeUInt32LE(EOCD_SIG, eocd);
  buf.writeUInt16LE(entries, eocd + 8);
  buf.writeUInt16LE(entries, eocd + 10);
  buf.writeUInt32LE(cdSize, eocd + 12);
  buf.writeUInt32LE(0, eocd + 16); // cd offset
  return buf;
}

test('arsip wajar lolos', () => {
  const zip = buildZip({ uncompressed: 10_000, compressed: 2_000 });
  const budget = inspectZipBudget(zip);
  assert.equal(budget.entries, 1);
  assert.equal(budget.uncompressed, 10_000);
  assert.equal(budget.compressed, 2_000);
});

test('deklarasi uncompressed raksasa ditolak (zip bomb ukuran)', () => {
  const zip = buildZip({ uncompressed: 500 * 1024 * 1024, compressed: 4096 });
  assert.throws(
    () => inspectZipBudget(zip),
    (error) => {
      assert.ok(error instanceof ZipGuardError);
      assert.equal(error.code, 'ZIP_BUDGET_EXCEEDED');
      assert.ok(error.meta.uncompressedBytes > ZIP_MAX_UNCOMPRESSED_BYTES);
      return true;
    },
  );
});

test('rasio kompresi ekstrem ditolak (zip bomb rasio)', () => {
  // 50 MB uncompressed / 1 KB compressed = ~50.000x, di bawah cap ukuran
  // tapi jauh di atas ambang rasio.
  const zip = buildZip({ uncompressed: 50 * 1024 * 1024, compressed: 1024 });
  assert.throws(
    () => inspectZipBudget(zip),
    (error) => {
      assert.ok(error instanceof ZipGuardError);
      assert.equal(error.code, 'ZIP_BUDGET_EXCEEDED');
      assert.ok(error.meta.ratio > 0);
      return true;
    },
  );
});

test('buffer tanpa EOCD ditolak', () => {
  assert.throws(
    () => inspectZipBudget(Buffer.alloc(40)),
    (error) => error instanceof ZipGuardError,
  );
});
