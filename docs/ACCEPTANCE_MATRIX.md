# ACCEPTANCE MATRIX — TanyaData (traceability AC → bukti)

**Tanggal:** 2026-12-03 · **Fase:** pra-deploy (P6) · **Sumber AC:** `docs/SPEC.md` (40 AC, FR-01..FR-07)
**Konteks:** `docs/TEST_REPORT.md` masih baseline P5 (2026-11-23) dan **stale** setelah perbaikan P6 + migrasi Qdrant. Matriks ini memetakan bukti **saat ini** dan menandai AC yang wajib diverifikasi ulang pada hasil deploy.

## Legenda status

| Status | Arti |
|---|---|
| **PASS** | Ada bukti otomatis langsung (eval/test/angka terverifikasi) untuk inti AC. |
| **PARTIAL** | Kode ada + bukti tidak langsung; sebagian kriteria belum dijalankan ulang. |
| **VERIFY-VPS** | Logika/kode ada, tetapi butuh eksekusi UI di lingkungan deploy untuk dinyatakan lulus. |

Ringkasan: PASS 7 · PARTIAL 3 · VERIFY-VPS 30. `release_gate.acceptance_criteria_pass` **tetap `false`** sampai VERIFY-VPS dijalankan.

---

## FR-01 Overview dashboard

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-01.1 | Nov total 8.125 / success 7.537 / failed 399 / rates | Seed `analytics.db` dipulihkan; Nov = 8.125 (terverifikasi via query). UI KPI belum diuji ulang | VERIFY-VPS |
| AC-01.2 | Filter status `FAILED` konsisten di KPI+chart | `lib/api/dashboard.ts` filter; belum ada run UI baru | VERIFY-VPS |
| AC-01.3 | Granularitas weekly tanpa ubah total | Kode trend; belum diuji ulang | VERIFY-VPS |
| AC-01.4 | Label periode parsial eksplisit | Kode label periode; belum diuji ulang | VERIFY-VPS |
| AC-01.5 | Empty state 0 baris | Kode empty state; belum diuji ulang | VERIFY-VPS |
| AC-01.6 | Recent insights 3 temuan + tautan | Kode; belum diuji ulang | VERIFY-VPS |

## FR-02 Chat analitis

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-02.1 | "bulan ini" → 8.125 + catatan parsial | Fix date filter: Nov = 8.125 terverifikasi (API) | PASS (via API) |
| AC-02.2 | Query transparency menampilkan SQL SELECT | `eval-real-docs` SQL-01/02/03 mengeksekusi SQL nyata, hasil cocok | PASS (via API) |
| AC-02.3 | Follow-up memakai konteks periode | Kode `AssistantContext`; belum diuji ulang | VERIFY-VPS |
| AC-02.4 | Di luar data → menolak, tidak mengarang | `eval-real-docs` GR-02/GR-03 + holdout refusal 1.000 | PASS |
| AC-02.5 | Riwayat percakapan utuh + CRUD | Kode conversations; belum diuji ulang | VERIFY-VPS |
| AC-02.6 | Sitasi: dokumen/bagian/halaman/kutipan | `eval-real-docs` 13 kasus dokumen lulus dengan sitasi; share citations | PASS (via API) |
| AC-02.7 | Tabel vs grafik identik | Kode `answer-card`; belum diuji ulang | VERIFY-VPS |

## FR-03 Data sources

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-03.1 | 7 sumber seed Ready | Aktual **11 dokumen** (6+4 KB-SOP+1 Perpres), 1 dataset. Deviasi jumlah, isi valid | PARTIAL (deviasi) |
| AC-03.2 | Upload CSV → Uploaded→Processing→Ready | Kode ingest; belum diuji ulang | VERIFY-VPS |
| AC-03.3 | File invalid ditolak spesifik | `detectFormat` (ext/MIME/magic) + SEC-009 zip guard + 4/4 test | PARTIAL |
| AC-03.4 | Dataset detail: kolom, sample, kualitas | Kode `data-sources/[id]`; belum diuji ulang | VERIFY-VPS |
| AC-03.5 | Hapus sumber, riwayat chat tetap | Kode delete + snapshot pesan; belum diuji ulang | PARTIAL |
| AC-03.6 | Dokumen Processing tidak dipakai | Kode status gate; belum diuji ulang | VERIFY-VPS |

## FR-04 Dokumen

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-04.1 | Prosedur transaksi gagal (SOP) | `eval-real-docs` RD-SOP-01..03 PASS (phrase 6/6..8/8) | PASS |
| AC-04.2 | SLA lintas dokumen (4 kanal) | `eval-real-docs` RD-CSV/PDF lintas sumber; sintesis multi-dokumen | PASS |
| AC-04.3 | Tidak ditemukan → tidak mengarang | GR-02/GR-03 + holdout refusal | PASS |
| AC-04.4 | Document management: format/status/chunk/tombol | Kode ada; belum diuji ulang | VERIFY-VPS |
| AC-04.5 | Upload DOCX+PDF bisa dikutip | `eval-real-docs` ingest 6/6 (PDF, DOCX, TXT, MD), 0 gagal | PASS |

## FR-05 Investigasi

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-05.1 | Failure rate aktif vs pembanding | Kode pipeline; INV-01 UX (W1) selesai; belum diuji ulang | VERIFY-VPS |
| AC-05.2 | Kontributor kanal terbesar | Kode; belum diuji ulang | VERIFY-VPS |
| AC-05.3 | Titik perubahan temporal | Kode; belum diuji ulang | VERIFY-VPS |
| AC-05.4 | Label "indikasi", bukan "terbukti" | Kode claim level; belum diuji ulang | VERIFY-VPS |
| AC-05.5 | Simpan → muncul di `/investigations` | Kode persist + dossier; belum diuji ulang | VERIFY-VPS |

## FR-06 Laporan

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-06.1 | Simpan laporan (ringkasan, temuan, metrik, tabel, sumber) | Kode `lib/core/report.ts`; belum diuji ulang | VERIFY-VPS |
| AC-06.2 | Angka identik saat dibuka lagi | Snapshot beku; belum diuji ulang | VERIFY-VPS |
| AC-06.3 | Ekspor CSV/PDF | Kode export; SEC-003 (APP_ORIGIN) terpasang; belum diuji ulang | VERIFY-VPS |
| AC-06.4 | Angka/periode/sitasi konsisten di ekspor | Kode; belum diuji ulang | VERIFY-VPS |
| AC-06.5 | Empty state `/reports` mengarah ke chat | Kode; belum diuji ulang | VERIFY-VPS |

## FR-07 Pengaturan

| AC | Inti | Bukti saat ini | Status |
|---|---|---|---|
| AC-07.1 | Ganti bahasa ID/EN, istilah teknis tetap | SET-01/03 selesai (tab Umum+Tentang); belum diuji ulang | VERIFY-VPS |
| AC-07.2 | Default date range dipakai dashboard | SET-01 selesai (`lib/api/dashboard.ts`); belum diuji ulang | VERIFY-VPS |
| AC-07.3 | Ganti dataset aktif → semua modul ikut | Kode active dataset; belum diuji ulang | VERIFY-VPS |
| AC-07.4 | Profil tersimpan setelah reload | Kode settings persist; belum diuji ulang | VERIFY-VPS |
| AC-07.5 | UI EN + pertanyaan ID tetap benar | Kode bahasa jawaban mengikuti pertanyaan; belum diuji ulang | VERIFY-VPS |

---

## Checklist verifikasi VPS (untuk menutup gate)

Jalankan **setelah** deploy:

1. `npm run eval:ground-truth` → PASS.
2. `npm run eval:holdout` → PASS (sudah PASS pra-deploy).
3. `npm run eval:real-docs` → 24/24 (sudah PASS pra-deploy).
4. UI (browser): FR-01 (KPI+filter+weekly+empty+insights), FR-02 (chat+SQL+follow-up+sitasi+tabel/chart), FR-03 (upload/invalid/delete/detail), FR-04 (management), FR-05 (run+save dossier), FR-06 (save+export+empty), FR-07 (bahasa+date range+dataset+profil).
5. SHARE-01: buat share `scope: message` → URL `#m-<id>` → buka → bubble tersorot → `DELETE` → 404.
6. Security: `POST /api/share` tanpa `confirmed` → 400; `GET /api/share/:id` tanpa key Qdrant tetap berfungsi (FTS5 fallback).

Setelah semua baris VERIFY-VPS terbukti, ubah `release_gate.acceptance_criteria_pass` → `true` dan perbarui `docs/TEST_REPORT.md` (versi P6 re-test, bukan P5 baseline).
