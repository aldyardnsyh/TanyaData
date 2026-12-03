/**
 * Anti false-positive guard zip (SEC-009): arsip Office NYATA harus tetap
 * lolos, kalau tidak guard akan menolak upload .docx/.xlsx yang sah.
 *
 * - .docx fixture asli dari repo (data/fixtures/real-docs/documents)
 * - .xlsx yang digenerate exceljs (format yang sama dipakai pengguna)
 *
 * Jalankan: npm run test:zip-real
 */

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ExcelJS from 'exceljs';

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

const { inspectZipBudget } = await import(
  pathToFileURL(path.join(ROOT, 'lib/core/zip-guard.ts')).href
);

const DOCX = path.join(
  ROOT,
  'data/fixtures/real-docs/documents/Katalog_Kode_Kegagalan_Transaksi.docx',
);

test('docx asli dari repo tidak ditolak guard', () => {
  assert.ok(fs.existsSync(DOCX), `fixture docx tidak ditemukan: ${DOCX}`);
  const budget = inspectZipBudget(fs.readFileSync(DOCX));
  console.log('  docx:', JSON.stringify(budget));
  assert.ok(budget.entries > 0, 'central directory harus terbaca');
  assert.ok(budget.uncompressed > 0, 'ukuran uncompressed harus terbaca');
});

test('xlsx hasil exceljs tidak ditolak guard', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Transaksi');
  sheet.addRow(['kode', 'jumlah', 'keterangan']);
  for (let i = 0; i < 500; i += 1) {
    sheet.addRow([`F${String((i % 12) + 1).padStart(2, '0')}`, i, `Transaksi ${i}`]);
  }
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const budget = inspectZipBudget(buffer);
  console.log('  xlsx:', JSON.stringify(budget), `(${buffer.length} byte)`);
  assert.ok(budget.entries > 0, 'central directory harus terbaca');
  assert.ok(budget.uncompressed > 0, 'ukuran uncompressed harus terbaca');
});
