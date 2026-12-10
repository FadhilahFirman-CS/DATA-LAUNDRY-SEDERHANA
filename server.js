const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const db = require("./db");

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "laundryku-dev-secret-change-in-production";
const COOKIE_NAME = "laundryku_token";
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ALLOWED_TYPES = new Set(["Cuci Kering", "Cuci Setrika", "Setrika", "Bed Cover"]);

app.use(express.json());
app.use(cookieParser());

// Serve static frontend files (excluding server/db/config files)
const staticFiles = new Set([
  "/",
  "/index.html",
  "/data-laundry.html",
  "/laporan.html",
  "/style.css",
  "/script.js",
  "/Logo%20LaundryKu.png",
  "/Logo LaundryKu.png"
]);

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  if (staticFiles.has(req.path)) {
    const file = req.path === "/" ? "index.html" : decodeURIComponent(req.path.slice(1));
    return res.sendFile(path.join(__dirname, file));
  }
  return next();
});

// Helper: issue JWT cookie
function setAuthCookie(res, user) {
  const token = jwt.sign(
    { id: user.id, email: user.email, laundry_name: user.laundry_name },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: TOKEN_MAX_AGE_MS,
    path: "/"
  });
}

// Middleware: require authenticated user
async function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: "Sesi tidak ditemukan. Silakan masuk kembali." });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const rows = await db.query(
      "SELECT id, laundry_name, email, created_at FROM users WHERE id = ? LIMIT 1",
      [payload.id]
    );
    const user = rows[0];

    if (!user) {
      res.clearCookie(COOKIE_NAME, { path: "/" });
      return res.status(401).json({ error: "Akun tidak ditemukan. Silakan masuk kembali." });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.code === "ECONNREFUSED") {
      return res.status(503).json({
        error: "Tidak dapat terhubung ke MySQL XAMPP. Pastikan MySQL di XAMPP Control Panel sudah Start."
      });
    }
    res.clearCookie(COOKIE_NAME, { path: "/" });
    return res.status(401).json({ error: "Sesi telah berakhir. Silakan masuk kembali." });
  }
}

// ==================== AUTH ENDPOINTS ====================

app.post("/api/auth/register", async (req, res) => {
  try {
    const laundryName = String(req.body?.laundry_name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!laundryName || !email || !password) {
      return res.status(400).json({ error: "Lengkapi nama laundry, email, dan password." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password minimal 6 karakter." });
    }

    const existing = await db.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "Email sudah terdaftar." });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    await db.query(
      "INSERT INTO users (id, laundry_name, email, password_hash) VALUES (?, ?, ?, ?)",
      [id, laundryName, email, passwordHash]
    );

    const rows = await db.query(
      "SELECT id, laundry_name, email, created_at FROM users WHERE id = ? LIMIT 1",
      [id]
    );
    const user = rows[0];

    setAuthCookie(res, user);
    return res.status(201).json({ user });
  } catch (err) {
    console.error("Register error:", err);
    if (err.code === "ECONNREFUSED") {
      return res.status(503).json({
        error: "Tidak dapat terhubung ke MySQL XAMPP. Pastikan MySQL di XAMPP Control Panel sudah Start."
      });
    }
    return res.status(500).json({ error: "Terjadi kesalahan saat mendaftarkan akun." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || "").trim();
    const password = String(req.body?.password || "");

    if (!identifier || !password) {
      return res.status(400).json({ error: "Masukkan email/nama laundry dan password." });
    }

    const rows = await db.query(
      "SELECT id, laundry_name, email, password_hash, created_at FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(laundry_name) = LOWER(?) LIMIT 1",
      [identifier, identifier]
    );
    const userRow = rows[0];

    if (!userRow) {
      return res.status(401).json({ error: "Akun belum terdaftar atau password salah." });
    }

    const isMatch = await bcrypt.compare(password, userRow.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "Akun belum terdaftar atau password salah." });
    }

    const user = {
      id: userRow.id,
      laundry_name: userRow.laundry_name,
      email: userRow.email,
      created_at: userRow.created_at
    };

    setAuthCookie(res, user);
    return res.json({ user });
  } catch (err) {
    console.error("Login error:", err);
    if (err.code === "ECONNREFUSED") {
      return res.status(503).json({
        error: "Tidak dapat terhubung ke MySQL XAMPP. Pastikan MySQL di XAMPP Control Panel sudah Start."
      });
    }
    return res.status(500).json({ error: "Terjadi kesalahan saat masuk." });
  }
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  return res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

// ==================== ORDERS ENDPOINTS ====================

app.get("/api/orders", requireAuth, async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const status = String(req.query.status || "all").trim().toLowerCase();

    let sql = "SELECT * FROM orders WHERE user_id = ?";
    const params = [req.user.id];

    if (status === "pending") {
      sql += " AND picked_up = 0";
    } else if (status === "completed") {
      sql += " AND picked_up = 1";
    }

    if (search) {
      sql += " AND (LOWER(customer_name) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(notes) LIKE ?)";
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    sql += " ORDER BY created_at DESC";

    const rows = await db.query(sql, params);
    const orders = rows.map((row) => ({
      ...row,
      weight: Number(row.weight),
      price: Number(row.price),
      picked_up: Boolean(row.picked_up)
    }));

    return res.json({ orders });
  } catch (err) {
    console.error("Get orders error:", err);
    return res.status(500).json({ error: "Gagal mengambil data laundry." });
  }
});

app.post("/api/orders", requireAuth, async (req, res) => {
  try {
    const customerName = String(req.body?.customer_name || "").trim();
    const phone = String(req.body?.phone || "").trim();
    const receivedDate = String(req.body?.received_date || "").trim();
    const laundryType = String(req.body?.laundry_type || "Cuci Kering").trim();
    const weight = Number(req.body?.weight);
    const price = Number(req.body?.price ?? 0);
    const notes = String(req.body?.notes || "").trim().slice(0, 300);

    if (!customerName) {
      return res.status(400).json({ error: "Nama siswa wajib diisi." });
    }
    if (!/^\+?[0-9\s-]{8,16}$/.test(phone)) {
      return res.status(400).json({ error: "Nomor WhatsApp tidak valid (8–16 digit)." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) {
      return res.status(400).json({ error: "Tanggal masuk tidak valid." });
    }
    if (!ALLOWED_TYPES.has(laundryType)) {
      return res.status(400).json({ error: "Jenis laundry tidak valid." });
    }
    if (!Number.isFinite(weight) || weight < 0.1 || weight > 160) {
      return res.status(400).json({ error: "Berat laundry harus antara 0.1 hingga 160 kg." });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: "Biaya tidak boleh negatif." });
    }

    const id = crypto.randomUUID();

    await db.query(
      `INSERT INTO orders (id, user_id, customer_name, phone, received_date, laundry_type, weight, price, notes, picked_up)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [id, req.user.id, customerName, phone, receivedDate, laundryType, weight, price, notes]
    );

    const rows = await db.query("SELECT * FROM orders WHERE id = ? LIMIT 1", [id]);
    const created = rows[0];

    return res.status(201).json({
      order: {
        ...created,
        weight: Number(created.weight),
        price: Number(created.price),
        picked_up: Boolean(created.picked_up)
      }
    });
  } catch (err) {
    console.error("Create order error:", err);
    return res.status(500).json({ error: "Gagal menyimpan pendataan laundry." });
  }
});

app.patch("/api/orders/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const pickedUp = req.body?.picked_up ? 1 : 0;

    const existing = await db.query(
      "SELECT id FROM orders WHERE id = ? AND user_id = ? LIMIT 1",
      [id, req.user.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: "Data laundry tidak ditemukan." });
    }

    await db.query("UPDATE orders SET picked_up = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?", [
      pickedUp,
      id,
      req.user.id
    ]);

    const rows = await db.query("SELECT * FROM orders WHERE id = ? LIMIT 1", [id]);
    const updated = rows[0];

    return res.json({
      order: {
        ...updated,
        weight: Number(updated.weight),
        price: Number(updated.price),
        picked_up: Boolean(updated.picked_up)
      }
    });
  } catch (err) {
    console.error("Update order error:", err);
    return res.status(500).json({ error: "Gagal memperbarui status laundry." });
  }
});

app.delete("/api/orders/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query("DELETE FROM orders WHERE id = ? AND user_id = ?", [
      id,
      req.user.id
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Data laundry tidak ditemukan." });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    console.error("Delete order error:", err);
    return res.status(500).json({ error: "Gagal menghapus data laundry." });
  }
});

if (!process.env.VERCEL) {
  db.ensureInitialized()
    .then(() => {
      app.listen(PORT, () => {
        console.log(
          `LaundryKu server berjalan di http://localhost:${PORT} (MySQL: ${db.DB_CONFIG.host}:${db.DB_CONFIG.port}/${db.DB_CONFIG.database})`
        );
      });
    })
    .catch((err) => {
      console.error("Gagal menghubungkan ke MySQL XAMPP:", err.message);
      console.error("Pastikan MySQL di XAMPP Control Panel sudah dinyalakan (Start).");
      process.exit(1);
    });
}

module.exports = app;
