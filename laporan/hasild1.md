# D1 · Migrasi database Neon

27 Desember 2026 · Branch `studio1` · [PRD §7.2](../PRD.md#L411)

## Perubahan

- [Skema Prisma](../prisma/schema.prisma) tetap memakai `DATABASE_URL` melalui pooler untuk aplikasi. Migrasi dan pemeriksaan memakai `DIRECT_URL`. [Contoh konfigurasi](../.env.example) menunjukkan pasangan endpoint pada branch yang sama.
- [Perintah proyek](../package.json) memakai [pemeriksa bersama](../scripts/migrations.mjs) untuk memeriksa target, urutan seluruh migrasi, checksum, status, dan kesesuaian skema akhir. SQL historis tetap utuh.
- [Skrip deploy](../scripts/deploy-database.mjs) membandingkan jumlah baris pada 12 tabel lama yang sudah ada. Perbedaan jumlah menghentikan proses, tetapi tidak membatalkan migrasi yang sudah selesai.

## Urutan penggunaan

Ikuti [panduan pencadangan, migrasi, rekonsiliasi, dan pemulihan](../README.md#migrasi-database-neon). Hentikan penulisan dan pastikan cadangan dapat dipulihkan sebelum mengubah database berisi data.

1. Jalankan `npm run db:validate` dan `npm run db:check`. Periksa penyebab jika kode keluar 1. Hentikan proses jika ada kesalahan koneksi, riwayat, atau skema.
2. Hanya untuk database lama tanpa riwayat Prisma, cocokkan skema dengan [baseline](../prisma/baseline.prisma), lalu jalankan `npm run db:baseline` sekali. Database kosong atau yang sudah memiliki riwayat melewati langkah ini.
3. Jika ada migrasi tertunda, jalankan `npm run db:migrate`. Jalankan `npm run db:check` kembali dan pastikan statusnya `current`. Cocokkan juga nilai, status, dan relasi data sebelum membuka layanan.

## Verifikasi lokal

- [17 tes D1](../src/lib/migrations.test.js) lulus. Kedua skema Prisma valid. ESLint dan Prettier lulus untuk berkas yang diperiksa.
- PostgreSQL 17.12 sementara menerapkan empat migrasi dari skema kosong. Deploy ulang tidak menambah migrasi. Pemeriksa mendeteksi perubahan skema meskipun riwayat lengkap.
- Database lama menolak deploy otomatis. Setelah baseline eksplisit, tiga migrasi berikutnya berhasil. Jumlah baris tetap sama, nilai pesanan Rp45.000, relasi pembayaran dan fakultas, serta kategori layanan `UMUM` tetap sesuai. Skema parsial menolak baseline dan deploy.
- Server sementara sudah dihentikan. Tidak ada koneksi ke Neon, perubahan produksi, atau uji pemulihan dari cadangan Neon.

## Draf commit dan PR

**Commit** `fix(db): satukan jalur migrasi Neon`

**Judul PR** Satukan migrasi Neon dan verifikasi baseline

**Isi PR** Gunakan koneksi langsung untuk migrasi, periksa seluruh riwayat, dan wajibkan pencocokan skema sebelum baseline. Verifikasi lokal mencakup instalasi baru, peningkatan database lama, dan penolakan skema parsial.
