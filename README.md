This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Migrasi database Neon

Jalankan dari akar proyek dengan Node.js 22.15+ atau 24 dan dependensi dari `npm ci`. Gunakan [contoh konfigurasi](./.env.example) untuk mengisi `.env` lokal atau gunakan variabel lingkungan di CI. Nilai dari proses diutamakan. Pastikan konfigurasi aplikasi Next.js dan proses migrasi menunjuk ke target yang sama, termasuk bila aplikasi memakai `.env.local`.

- `DATABASE_URL` adalah koneksi aplikasi melalui host Neon dengan akhiran endpoint `-pooler`.
- `DIRECT_URL` memakai endpoint langsung pada branch, nama database, dan skema yang sama. Skrip menolak URL yang hilang, tertukar, atau berbeda target. Gunakan URL bawaan Neon. Jangan mencetak atau menyimpan kredensial dalam log.
- `npm run db:migrate` adalah satu-satunya perintah deploy proyek. [Prisma](./prisma/schema.prisma) dan [pemeriksa riwayat](./scripts/migrations.mjs) memakai koneksi langsung. Build dan seed tetap terpisah.

### Persiapan dan pemeriksaan

1. Pastikan target yang dipilih benar. Untuk database berisi data, hentikan penulisan aplikasi, cron, dan pekerjaan lain. Jalankan satu proses deploy pada satu waktu. Buat cadangan atau branch Neon sebelum perubahan, catat waktu dan identitasnya, lalu pastikan salinan dapat dipulihkan secara terpisah. Latih langkah di bawah pada salinan dahulu.
2. Catat jumlah baris per tabel, total nilai pesanan dan pembayaran, jumlah per status serta relasi penting. Sertakan pesanan yang diarsipkan. Simpan catatan di luar repositori tanpa data pribadi.
3. Jalankan `npm run db:validate` lalu `npm run db:check`. Pemeriksaan membaca semua direktori [migrasi](./prisma/migrations) dan riwayat target. Kode keluar 0 dengan status `current` berarti urutan, checksum, dan skema yang dikenali Prisma sesuai. Kode 1 juga dipakai untuk migrasi tertunda atau database lama. Bedakan keadaan tersebut dari kegagalan koneksi, skema berbeda, atau `issues` yang harus diselidiki sebelum melanjutkan. Percobaan yang telah dibatalkan muncul di `rolledBack` dan tidak dihitung sebagai migrasi sukses.

### Instalasi baru atau database dengan riwayat Prisma

Untuk skema kosong, seluruh migrasi akan muncul di `pending`. Untuk database terkelola, riwayat aktif harus sama dengan urutan awal migrasi lokal. Jika hanya migrasi tertunda yang tersisa dan `legacy` bernilai false, jalankan perintah berikut satu per satu. Hentikan saat perintah gagal.

```sh
npm run db:migrate
npm run db:check
```

Lakukan rekonsiliasi sebelum mengisi data awal. Hanya untuk instalasi baru, jalankan `npm run seed` bila diperlukan setelah menyiapkan `.env` sesuai [skrip seed](./prisma/seed.js). Jangan menjalankan seed sebagai cara memperbaiki migrasi.

### Database lama tanpa riwayat Prisma

Jika `legacy` bernilai true, deploy biasa berhenti. Pastikan skema lama benar-benar berasal dari [SQL baseline](./prisma/migrations/20261126000000_baseline/migration.sql). Bandingkan dengan [snapshot yang dihasilkan dari SQL tersebut](./prisma/baseline.prisma) menggunakan perintah baca berikut.

```sh
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/baseline.prisma --exit-code
```

Kode 0 berarti tidak ada perbedaan yang dikenali Prisma. Kode 2 berarti skema berbeda, kode 1 berarti pemeriksaan gagal. Tinjau juga objek di luar cakupan Prisma seperti trigger dan view. Jika skema parsial, sudah lebih baru, atau tidak diketahui asalnya, hentikan proses dan siapkan penyesuaian terpisah pada salinan. Jangan mengubah snapshot atau riwayat agar pemeriksaan lolos.

Setelah cadangan, inventaris data, dan kecocokan skema dikonfirmasi, jalankan `npm run db:baseline` satu kali. Perintah ini memeriksa ulang skema lalu mencatat hanya `20261126000000_baseline` sebagai sudah diterapkan. SQL baseline tidak dijalankan ulang. Pastikan status `baselined` dan daftar tertunda sesuai. Lanjutkan dengan `npm run db:migrate` dan `npm run db:check` seperti pada instalasi baru.

### Rekonsiliasi dan pemulihan

- Bandingkan `countsBefore` dan `countsAfter` untuk 12 tabel baseline yang sebelumnya ada. Perubahan jumlah menghentikan proses dengan kode 1. Jumlah yang sama belum membuktikan isi data sama. Cocokkan juga nilai dan status dengan catatan sebelum migrasi. Pastikan setiap pembayaran merujuk pesanan yang tepat dan setiap layanan memiliki kategori yang sesuai. Periksa riwayat harga, pengaturan, dan data lama. Buka kembali layanan hanya setelah rekonsiliasi dan `db:check` berhasil.
- Jika proses gagal, hentikan rilis dan pertahankan jeda penulisan. Periksa log serta riwayat sebelum mengulang. Kegagalan setelah deploy tidak membatalkan transaksi yang sudah selesai. Jangan menjalankan reset, menghapus riwayat, atau menandai migrasi gagal sebagai sukses.
- Bila perlu memulihkan, buat branch pemulihan dari cadangan sebelum migrasi. Cocokkan skema, riwayat, dan data dengan catatan awal menggunakan versi aplikasi yang sesuai saat cadangan dibuat. Database lama tanpa riwayat akan kembali terdeteksi sebagai `legacy`. Alihkan kedua URL bersama-sama ke branch hasil pemulihan, kembalikan versi aplikasi yang sesuai, lalu buka kembali layanan setelah verifikasi. Pertahankan target yang gagal untuk investigasi dan rekonsiliasi perubahan data yang terjadi setelah cadangan.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
