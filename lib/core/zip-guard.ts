/**
 * ZIP decompression budget guard (SEC-009).
 *
 * `.xlsx` dan `.docx` adalah arsip ZIP. Sebelum isinya didekompresi oleh
 * `mammoth` / `exceljs`, kita baca End-Of-Central-Directory + central
 * directory untuk menjumlahkan ukuran *declared uncompressed* tiap entri.
 * Tidak ada dekompresi yang dilakukan di sini — hanya pembacaan header —
 * sehingga aman terhadap zip bomb.
 *
 * Arsip ditolak bila:
 *  - total deklarasi uncompressed melebihi `ZIP_MAX_UNCOMPRESSED_BYTES`, atau
 *  - rasio uncompressed/compressed melebihi `ZIP_MAX_RATIO`, atau
 *  - struktur ZIP64 / EOCD rusak (bisa dipakai untuk menyembunyikan ukuran).
 */

export const ZIP_MAX_UNCOMPRESSED_BYTES = 300 * 1024 * 1024; // 300 MB
export const ZIP_MAX_RATIO = 150;

export type ZipBudgetExceededMeta = {
  uncompressedBytes?: number;
  compressedBytes?: number;
  ratio?: number;
  limitBytes?: number;
  limitRatio?: number;
};

export class ZipGuardError extends Error {
  readonly code = 'ZIP_BUDGET_EXCEEDED';
  readonly meta?: ZipBudgetExceededMeta;

  constructor(message: string, meta?: ZipBudgetExceededMeta) {
    super(message);
    this.name = 'ZipGuardError';
    if (meta) this.meta = meta;
  }
}

const EOCD_SIG = 0x06054b50;
const CDH_SIG = 0x02014b50;
const EOCD_MIN_SIZE = 22;

function findEndOfCentralDirectory(buf: Buffer): number {
  // EOCD berada di 22 byte terakhir, opsional diikuti komentar maksimal 64 KB.
  const lowest = Math.max(0, buf.length - 0xffff - EOCD_MIN_SIZE);
  for (let i = buf.length - EOCD_MIN_SIZE; i >= lowest; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  return -1;
}

export type ZipBudget = { entries: number; uncompressed: number; compressed: number };

export function inspectZipBudget(buf: Buffer): ZipBudget {
  if (buf.length < EOCD_MIN_SIZE) {
    throw new ZipGuardError('Arsip ZIP terlalu pendek');
  }

  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) {
    throw new ZipGuardError('Struktur ZIP tidak valid (EOCD tidak ditemukan)');
  }

  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);

  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || totalEntries === 0xffff) {
    throw new ZipGuardError('Arsip ZIP64 tidak didukung / mencurigakan');
  }
  if (cdOffset + cdSize > buf.length) {
    throw new ZipGuardError('Central directory ZIP berada di luar batas berkas');
  }

  let cursor = cdOffset;
  let entries = 0;
  let uncompressed = 0;
  let compressed = 0;

  while (entries < totalEntries) {
    if (cursor + 46 > buf.length) {
      throw new ZipGuardError('Entri central directory ZIP terpotong');
    }
    if (buf.readUInt32LE(cursor) !== CDH_SIG) {
      throw new ZipGuardError('Header central directory ZIP rusak');
    }

    const entryCompressed = buf.readUInt32LE(cursor + 20);
    const entryUncompressed = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);

    if (entryCompressed === 0xffffffff || entryUncompressed === 0xffffffff) {
      throw new ZipGuardError('Entri ZIP64 tidak didukung / mencurigakan');
    }

    uncompressed += entryUncompressed;
    compressed += entryCompressed;

    if (uncompressed > ZIP_MAX_UNCOMPRESSED_BYTES) {
      throw new ZipGuardError('Ukuran dekompresi melebihi batas (kemungkinan zip bomb)', {
        uncompressedBytes: uncompressed,
        limitBytes: ZIP_MAX_UNCOMPRESSED_BYTES,
      });
    }

    entries += 1;
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  const ratio =
    compressed > 0 ? uncompressed / compressed : uncompressed > 0 ? Number.POSITIVE_INFINITY : 0;
  if (ratio > ZIP_MAX_RATIO) {
    throw new ZipGuardError('Rasio kompresi mencurigakan (kemungkinan zip bomb)', {
      uncompressedBytes: uncompressed,
      compressedBytes: compressed,
      ratio,
      limitRatio: ZIP_MAX_RATIO,
    });
  }

  return { entries, uncompressed, compressed };
}

/** Lempar `ZipGuardError` bila arsip melampaui anggaran dekompresi. */
export function assertZipWithinBudget(buf: Buffer): void {
  inspectZipBudget(buf);
}
