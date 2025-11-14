```markdown
# BeritaSaku — Modern & Admin (Static)

Perubahan penting:
- Form login sekarang tidak terisi otomatis; admin harus mengetik username dan password.
- Login memeriksa bahwa username & password diisi. (Contoh kredensial untuk demo: username `admin` / password `admin`.)
- Form tambah berita (admin) sekarang wajib mengisi:
  - Judul (wajib)
  - Konten/isi berita (wajib)
  - Gambar (wajib: bisa masukkan URL atau upload file)
  Jika salah satu yang wajib tidak diisi, form akan menolak submit dan menampilkan peringatan.
- Admin yang sudah login dapat menghapus artikel (tombol Hapus muncul di kartu berita dan di modal detail). Penghapusan meminta konfirmasi.
- Semua perubahan artikel disimpan di localStorage sehingga hanya berlaku di browser yang sama.

Cara menjalankan:
1. Simpan file index.html, styles.css, script.js di satu folder.
2. Buka `index.html` di browser.
3. Klik ikon "👤" untuk login admin. Masukkan username & password (demo: `admin` / `admin`).
4. Setelah login, tombol tambah (FAB) akan muncul; klik untuk menambah berita. Form akan mewajibkan judul, konten, dan gambar (URL atau file).
5. Untuk menghapus berita: login sebagai admin lalu klik tombol "Hapus" pada kartu atau di halaman detail.

Catatan keamanan & pengembangan:
- Implementasi ini hanya contoh client-side; kredensial admin masih hardcoded untuk demo — jangan gunakan ini di produksi.
- Untuk penggunaan nyata: pindahkan autentikasi dan penyimpanan artikel ke backend (API), simpan gambar di penyimpanan terpisah (S3/GCS), serta gunakan enkripsi dan session management yang aman.
- Jika ingin, saya bisa bantu menambahkan:
  - Fitur edit artikel di admin.
  - Backend sederhana (Node/Express + SQLite atau JSON file).
  - Autentikasi yang lebih aman (JWT/session) dan upload gambar ke storage.

```