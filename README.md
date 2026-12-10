# LaundryKu

Aplikasi manajemen laundry modern berbasis **Node.js (Express)**, **SQLite**, dan **HTML/CSS/JavaScript** dengan tampilan **Clean Modern SaaS** (mendukung **Light Mode** & **Dark Mode**).

## Fitur Utama

- **Autentikasi Aman**: Registrasi & login dengan hashing password (`bcryptjs`) dan sesi berbasis **JWT HttpOnly Cookie**.
- **Database SQL (SQLite)**: Skema relasional (`users` & `orders`) di `schema.sql` yang diinisialisasi otomatis saat server dijalankan.
- **Dashboard**: Ringkasan statistik real-time, form tambah pendataan laundry dengan validasi, dan daftar laundry dalam proses.
- **Data Laundry**: Pencarian nama/WhatsApp, filter status (`Semua`, `Dalam Proses`, `Selesai`), toggle status selesai, dan hapus data.
- **Laporan & Ekspor**: Ringkasan pendapatan, transaksi, jumlah siswa unik, total berat, serta ekspor ke **CSV** dan **Excel (.xlsx)**.
- **Tema Light & Dark Mode**: Toggle tema di header dan halaman login dengan preferensi tersimpan di browser.

## Persyaratan

- **Node.js** versi 22.5+ (menggunakan modul `node:sqlite` bawaan Node.js).

## Cara Menjalankan

1. Install dependensi:
   ```bash
   npm install
   ```
2. Jalankan server:
   - Mode produksi:
     ```bash
     npm start
     ```
   - Mode pengembangan (auto-reload):
     ```bash
     npm run dev
     ```
3. Buka aplikasi di browser:
   ```
   http://localhost:3000
   ```

Database SQLite (`laundryku.db`) akan otomatis dibuat dan diinisialisasi dari `schema.sql` saat server pertama kali dijalankan.

## Endpoint REST API

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Registrasi akun laundry baru |
| `POST` | `/api/auth/login` | Masuk dengan email/nama laundry & password |
| `POST` | `/api/auth/logout` | Keluar dan hapus cookie sesi |
| `GET` | `/api/auth/me` | Ambil informasi user yang sedang login |
| `GET` | `/api/orders` | Ambil daftar laundry (mendukung `?search=` & `?status=`) |
| `POST` | `/api/orders` | Tambah pendataan laundry baru |
| `PATCH` | `/api/orders/:id` | Ubah status `picked_up` (Dalam Proses / Selesai) |
| `DELETE` | `/api/orders/:id` | Hapus data laundry |

## Variabel Lingkungan (Opsional)

- `PORT`: Port server (default: `3000`)
- `JWT_SECRET`: Kunci rahasia untuk menandatangani token JWT
- `DB_PATH`: Lokasi file database SQLite (default: `./laundryku.db`)
