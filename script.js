const THEME_KEY = "laundryku-theme";
const $ = (selector) => document.querySelector(selector);
const page = location.pathname.split("/").pop() || "index.html";

let currentUser = null;
let allOrders = [];
let filteredOrders = [];
let activeFilter = "all";
let searchTimer = null;
let prices = {};
const TYPES = ["Cuci Kering", "Cuci Setrika", "Setrika", "Bed Cover"];
const reportOrders = () => allOrders.filter((o) => !o.archived);

async function loadPrices() {
  const data = await api("/api/prices");
  prices = data.prices || {};
}

function updateTotal() {
  const form = $("#order-form");
  if (!form) return;
  const type = form.elements.type.value;
  const weight = Number(form.elements.weight.value) || 0;
  const perKg = Number(prices[type] || 0);
  $("#price-per-kg").value = money(perKg);
  $("#order-total").textContent = money(Math.round(weight * perKg));
  $("#order-formula").textContent = weight
    ? `${weight} kg × ${money(perKg)}`
    : "Isi berat untuk menghitung otomatis";
}

function renderPriceFields() {
  $("#price-fields").innerHTML = TYPES.map(
    (t) => `<label><span class="label-text">${t} (Rp/kg)</span>
      <input type="number" min="0" step="100" name="${t}" value="${Number(prices[t] || 0)}" /></label>`
  ).join("");
}

// ==================== THEME ====================
const ICON_SUN = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const ICON_MOON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const ICON_LOGOUT = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;
const ICON_TRASH = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    btn.innerHTML = theme === "dark" ? ICON_SUN : ICON_MOON;
    btn.title = theme === "dark" ? "Beralih ke Light Mode" : "Beralih ke Dark Mode";
  });
}

function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark");
}

// ==================== HELPERS ====================
const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`))
    : "-";
const money = (value) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[c]));

function notice(message, type = "error") {
  const target = $("#app-notice") || $("#dashboard-notice");
  if (!target) return;
  target.textContent = message;
  target.className = `app-notice ${type}`;
  target.hidden = false;
}

function clearNotice() {
  const target = $("#app-notice") || $("#dashboard-notice");
  if (target) target.hidden = true;
}

function toast(message, type = "success") {
  const container = $("#toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    el.style.transition = "opacity 0.2s ease, transform 0.2s ease";
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

// ==================== SPLASH & ANIMATIONS ====================
function showSplash(message = "Menghubungkan ke server...") {
  const overlay = $("#splash-overlay");
  if (!overlay) return;
  overlay.classList.remove("is-leaving");
  overlay.hidden = false;
  updateSplash(12, message, "");
}

function updateSplash(percent, message, latencyMs) {
  const bar = $("#splash-progress-bar");
  const status = $("#splash-status");
  const latency = $("#splash-latency");
  if (bar) bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  if (status && message) status.textContent = message;
  if (latency) latency.textContent = latencyMs !== undefined && latencyMs !== "" ? `${latencyMs} ms` : "";
}

function hideSplash() {
  return new Promise((resolve) => {
    const overlay = $("#splash-overlay");
    if (!overlay || overlay.hidden) return resolve();
    overlay.classList.add("is-leaving");
    setTimeout(() => {
      overlay.hidden = true;
      overlay.classList.remove("is-leaving");
      resolve();
    }, 380);
  });
}

function animateNumber(el, targetValue, formatter = (v) => Math.round(v).toString(), duration = 420) {
  if (!el) return;
  const startValue = Number(el.dataset.numVal || 0);
  const endValue = Number(targetValue || 0);
  el.dataset.numVal = String(endValue);
  if (startValue === endValue) {
    el.textContent = formatter(endValue);
    return;
  }
  const startTime = performance.now();
  function frame(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = startValue + (endValue - startValue) * eased;
    el.textContent = formatter(progress < 1 ? current : endValue);
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Terjadi kesalahan pada server.");
    err.status = res.status;
    throw err;
  }
  return data;
}

function statusMarkup(order, interactive = false) {
  if (interactive) {
    return `<label class="table-status" title="${order.picked_up ? "Klik untuk mengembalikan ke Dalam Proses" : "Klik kotak centang jika laundry sudah selesai"}">
      <input type="checkbox" data-id="${esc(order.id)}" ${order.picked_up ? "checked" : ""}>
      <span class="status-pill ${order.picked_up ? "done" : ""}">${order.picked_up ? "Selesai" : "Dalam Proses"}</span>
    </label>`;
  }
  return `<span class="status-pill ${order.picked_up ? "done" : ""}">${order.picked_up ? "Selesai" : "Dalam Proses"}</span>`;
}

// ==================== NAVIGATION ====================
function renderNav() {
  const header = $("#app-header");
  if (!header) return;

  header.innerHTML = `
    <a class="brand" href="index.html">
      <img class="brand-mark" src="Logo%20LaundryKu.png" alt="Logo LaundryKu" />
      <span class="brand-copy">
        <strong>LaundryKu</strong>
        <small>${esc(currentUser?.laundry_name || "Manajemen Laundry")}</small>
      </span>
    </a>
    <nav class="site-nav" aria-label="Navigasi utama">
      <a href="index.html">Dashboard</a>
      <a href="data-laundry.html">Data Laundry</a>
      <a href="laporan.html">Laporan</a>
      <a href="pengaturan.html">Pengaturan</a>
    </nav>
    <div class="header-actions">
      <button class="icon-button theme-toggle" id="header-theme-toggle" type="button" aria-label="Ubah tema"></button>
      <button class="logout-button" id="logout-button" type="button">${ICON_LOGOUT}<span>Keluar</span></button>
    </div>
  `;

  header.querySelectorAll(".site-nav a").forEach((link) => {
    if (link.getAttribute("href") === page) link.classList.add("active");
  });

  applyTheme(getTheme());
  $("#header-theme-toggle").onclick = toggleTheme;
  $("#logout-button").onclick = async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore network error on logout
    }
    location.href = "index.html";
  };
}

// ==================== DATA LOADING ====================
async function fetchAllOrders() {
  const data = await api("/api/orders");
  allOrders = data.orders || [];
  return allOrders;
}

async function fetchFilteredOrders() {
  const query = ($("#warehouse-search")?.value || "").trim();
  const params = new URLSearchParams();
  if (query) params.set("search", query);
  if (activeFilter && activeFilter !== "all") params.set("status", activeFilter);

  const qs = params.toString();
  const data = await api(`/api/orders${qs ? `?${qs}` : ""}`);
  filteredOrders = data.orders || [];
  return filteredOrders;
}

async function updateOrderStatus(id, pickedUp) {
  try {
    await api(`/api/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ picked_up: pickedUp })
    });
    toast(pickedUp ? "Pesanan ditandai selesai." : "Status dikembalikan ke Dalam Proses.", "success");
    await refreshCurrentPage();
  } catch (err) {
    toast(err.message, "error");
    await refreshCurrentPage();
  }
}

async function deleteOrder(id, customerName) {
  if (!confirm(`Hapus data laundry milik "${customerName}"? Tindakan ini tidak dapat dibatalkan.`)) {
    return;
  }
  try {
    await api(`/api/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
    toast("Data laundry berhasil dihapus.", "success");
    await refreshCurrentPage();
  } catch (err) {
    toast(err.message, "error");
  }
}

async function refreshCurrentPage() {
  await fetchAllOrders();
  if (page === "index.html") renderDashboard();
  if (page === "data-laundry.html") {
    await fetchFilteredOrders();
    renderWarehouse();
  }
  if (page === "laporan.html") renderReport();
}

// ==================== PAGE RENDERERS ====================
function renderDashboard() {
  const visible = allOrders.filter((item) => !item.archived);
  const active = visible.filter((item) => !item.picked_up);
  $("#dashboard-name").textContent = currentUser.laundry_name;
  animateNumber($("#total-orders"), visible.length);
  animateNumber($("#pending-orders"), active.length);
  animateNumber($("#completed-orders"), visible.length - active.length);

  $("#active-orders").innerHTML =
    active
      .map(
        (item, idx) => `
      <article class="order-item" style="animation-delay:${Math.min(idx * 45, 280)}ms">
        <div class="order-details">
          <strong>${esc(item.customer_name)}</strong>
          <span>${item.phone ? esc(item.phone) + " &middot; " : ""}${formatDate(item.received_date)}</span>
          <small>${esc(item.laundry_type)} &middot; ${item.weight} kg × ${money(item.price_per_kg)} = <b>${money(item.price)}</b></small>
          ${item.notes ? `<div class="order-note">Ket: ${esc(item.notes)}</div>` : ""}
        </div>
        ${statusMarkup(item, true)}
      </article>`
      )
      .join("") || '<p class="empty-message">Tidak ada laundry dalam proses.</p>';
}

function renderWarehouse() {
  const totalWeight = allOrders.reduce((sum, item) => sum + Number(item.weight), 0);
  const pendingCount = allOrders.filter((item) => !item.picked_up).length;
  const completedCount = allOrders.length - pendingCount;

  animateNumber($("#warehouse-weight"), totalWeight, (v) => `${v.toFixed(1)} kg`);
  animateNumber($("#warehouse-pending"), pendingCount);
  animateNumber($("#warehouse-completed"), completedCount);

  $("#warehouse-body").innerHTML = filteredOrders
    .map(
      (item, index) => `
    <tr>
      <td>${index + 1}</td>
      <td><strong>${esc(item.customer_name)}</strong></td>
      <td>${item.phone ? esc(item.phone) : "-"}</td>
      <td>${formatDate(item.received_date)}</td>
      <td>${esc(item.laundry_type)}</td>
      <td>${item.weight}</td>
      <td>${money(item.price_per_kg)}</td>
      <td><strong>${money(item.price)}</strong></td>
      <td class="note-cell">${item.notes ? esc(item.notes) : "-"}</td>
      <td>${statusMarkup(item, true)}</td>
      <td>
        <button
          class="delete-button"
          type="button"
          data-delete-id="${esc(item.id)}"
          data-delete-name="${esc(item.customer_name)}"
          title="Hapus data"
          aria-label="Hapus data ${esc(item.customer_name)}"
        >${ICON_TRASH}</button>
      </td>
    </tr>`
    )
    .join("");

  $("#warehouse-empty").hidden = filteredOrders.length > 0;
}

function renderReport() {
  const list = reportOrders();
  const income = list.reduce((sum, item) => sum + Number(item.price), 0);
  const weight = list.reduce((sum, item) => sum + Number(item.weight), 0);
  const uniqueStudents = new Set(
    list.map((item) => item.customer_name.trim().toLowerCase())
  ).size;

  animateNumber($("#report-income"), income, (v) => money(Math.round(v)));
  animateNumber($("#report-orders"), list.length);
  animateNumber($("#report-students"), uniqueStudents);
  animateNumber($("#report-weight"), weight, (v) => `${v.toFixed(1)} kg`);

  $("#report-body").innerHTML = list
    .map(
      (item, index) => `
    <tr>
      <td>${index + 1}</td>
      <td><strong>${esc(item.customer_name)}</strong></td>
      <td>${item.phone ? esc(item.phone) : "-"}</td>
      <td>${formatDate(item.received_date)}</td>
      <td>${esc(item.laundry_type)}</td>
      <td>${item.weight}</td>
      <td>${money(item.price_per_kg)}</td>
      <td><strong>${money(item.price)}</strong></td>
      <td class="note-cell">${item.notes ? esc(item.notes) : "-"}</td>
      <td>${statusMarkup(item, false)}</td>
    </tr>`
    )
    .join("");

  $("#report-empty").hidden = list.length > 0;
}

async function resetReport() {
  if (!confirm("Reset laporan? Semua pesanan yang sudah Selesai akan dihapus dari laporan (data tetap aman di Data Laundry). Pesanan yang masih Dalam Proses tetap ada.")) return;
  try {
    const r = await api("/api/report/reset", { method: "POST" });
    toast(`Laporan direset (${r.archived} pesanan diarsipkan).`, "success");
    await refreshCurrentPage();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ==================== EXPORT CSV & EXCEL ====================
function exportCsv() {
  const list = reportOrders();
  if (!list.length) return toast("Belum ada data untuk diekspor.", "error");
  const rows = list.map((item, index) =>
    [
      index + 1,
      item.customer_name,
      item.phone || "-",
      formatDate(item.received_date),
      item.laundry_type,
      item.weight,
      item.price_per_kg,
      item.price,
      item.notes || "-",
      item.picked_up ? "Selesai" : "Dalam Proses"
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(";")
  );
  const blob = new Blob(["\ufeffNo.;Nama;WhatsApp;Tanggal;Jenis;Berat;Harga per kg;Total;Keterangan;Status\n" + rows.join("\n")], {
    type: "text/csv;charset=utf-8"
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `laporan-laundry-${today()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  toast("File CSV berhasil diunduh.", "success");
}

function exportXlsx() {
  const list = reportOrders();
  if (!list.length) return toast("Belum ada data untuk diekspor.", "error");
  if (!window.XLSX) return toast("Modul ekspor Excel belum siap. Gunakan Ekspor CSV.", "error");

  const data = [
    ["No.", "Nama Siswa", "WhatsApp", "Tanggal Masuk", "Jenis", "Berat (kg)", "Harga/kg (Rp)", "Total (Rp)", "Keterangan", "Status"],
    ...list.map((item, index) => [
      index + 1,
      item.customer_name,
      item.phone || "-",
      formatDate(item.received_date),
      item.laundry_type,
      item.weight,
      item.price_per_kg,
      item.price,
      item.notes || "-",
      item.picked_up ? "Selesai" : "Dalam Proses"
    ])
  ];

  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet["!cols"] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 28 },
    { wch: 18 }
  ];

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Data Laundry");
  XLSX.writeFile(book, `laporan-laundry-${today()}.xlsx`);
  toast("File Excel berhasil diunduh.", "success");
}

// ==================== AUTH PAGE ====================
function initAuth() {
  let isRegister = false;

  const loginThemeBtn = $("#login-theme-toggle");
  if (loginThemeBtn) {
    applyTheme(getTheme());
    loginThemeBtn.onclick = toggleTheme;
  }

  function setMode(registerMode) {
    isRegister = registerMode;
    clearNotice();
    $("#email-wrap").hidden = !isRegister;
    $("#confirm-wrap").hidden = !isRegister;
    $("#name-wrap .label-text").textContent = isRegister ? "Nama Laundry" : "Username / Email";
    $("#auth-form [name=name]").placeholder = isRegister
      ? "Contoh: Laundry Mawar"
      : "admin@laundryku.id";
    $("#auth-title").textContent = isRegister ? "Buat Akun LaundryKu" : "Masuk ke LaundryKu";
    $("#auth-submit").textContent = isRegister ? "Buat Akun" : "Masuk";
    $("#auth-switch").textContent = isRegister
      ? "Sudah punya akun? Masuk"
      : "Belum punya akun? Buat akun";

    const tabLogin = $("#tab-login");
    const tabRegister = $("#tab-register");
    if (tabLogin && tabRegister) {
      tabLogin.classList.toggle("active", !isRegister);
      tabLogin.setAttribute("aria-selected", String(!isRegister));
      tabRegister.classList.toggle("active", isRegister);
      tabRegister.setAttribute("aria-selected", String(isRegister));
    }
  }

  $("#auth-switch").onclick = () => setMode(!isRegister);
  if ($("#tab-login")) $("#tab-login").onclick = () => setMode(false);
  if ($("#tab-register")) $("#tab-register").onclick = () => setMode(true);

  $("#auth-form").onsubmit = async (event) => {
    event.preventDefault();
    clearNotice();

    const form = new FormData(event.target);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const confirmPassword = String(form.get("confirm") || "");

    if (!name || password.length < 6 || (isRegister && !email)) {
      return notice("Lengkapi data akun. Password minimal 6 karakter.");
    }
    if (isRegister && password !== confirmPassword) {
      return notice("Konfirmasi password tidak sama.");
    }

    const submitBtn = $("#auth-submit");
    submitBtn.disabled = true;
    showSplash(isRegister ? "Mendaftarkan akun..." : "Mengautentikasi akun...");

    try {
      const t0 = performance.now();
      if (isRegister) {
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ laundry_name: name, email, password })
        });
      } else {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ identifier: name, password })
        });
      }
      const authMs = Math.max(1, Math.round(performance.now() - t0));
      updateSplash(42, "Memverifikasi sesi...", authMs);

      const t1 = performance.now();
      const meData = await api("/api/auth/me");
      currentUser = meData.user;
      const meMs = Math.max(1, Math.round(performance.now() - t1));
      updateSplash(74, "Menyinkronkan data laundry...", meMs);

      const t2 = performance.now();
      await fetchAllOrders();
      const ordersMs = Math.max(1, Math.round(performance.now() - t2));
      updateSplash(100, `Siap! (${allOrders.length} data tersinkron)`, ordersMs);

      mountDashboard();
      await new Promise((r) => setTimeout(r, 420));
      await hideSplash();
      toast(`Selamat datang, ${currentUser.laundry_name}!`, "success");
    } catch (err) {
      await hideSplash();
      notice(err.message, "error");
    } finally {
      submitBtn.disabled = false;
    }
  };
}

let dashboardMounted = false;
function mountDashboard() {
  renderNav();
  $("#login-view").hidden = true;
  $("#dashboard-view").hidden = false;
  $("#order-form input[name=date]").value = today();
  renderDashboard();
  loadPrices().then(updateTotal);

  if (dashboardMounted) return;
  dashboardMounted = true;

  $("#order-form").oninput = updateTotal;
  $("#order-form").onchange = updateTotal;


  $("#active-orders").onchange = (event) => {
    if (event.target.matches('input[type="checkbox"][data-id]')) {
      updateOrderStatus(event.target.dataset.id, event.target.checked);
    }
  };

  $("#order-form").onsubmit = async (event) => {
    event.preventDefault();
    clearNotice();

    const form = new FormData(event.target);
    const payload = {
      customer_name: String(form.get("customer") || "").trim(),
      phone: String(form.get("phone") || "").trim(),
      received_date: String(form.get("date") || ""),
      laundry_type: String(form.get("type") || "Cuci Kering"),
      weight: Number(form.get("weight")),
      notes: String(form.get("notes") || "").trim()
    };

    if (
      !payload.customer_name ||
      (payload.phone && !/^\+?[0-9\s-]{8,16}$/.test(payload.phone)) ||
      !payload.received_date ||
      payload.weight < 0.1 ||
      payload.weight > 160
    ) {
      return notice("Lengkapi data, nomor WhatsApp (jika diisi) valid, dan pastikan berat 0.1–160 kg.");
    }

    const submitBtn = event.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      await api("/api/orders", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      event.target.reset();
      $("#order-form input[name=date]").value = today();
      updateTotal();
      await fetchAllOrders();
      renderDashboard();
      notice("Pendataan berhasil disimpan.", "success");
      toast("Pendataan laundry berhasil disimpan.", "success");
    } catch (err) {
      notice(err.message, "error");
      toast(err.message, "error");
    } finally {
      submitBtn.disabled = false;
    }
  };
}

// ==================== BOOTSTRAP ====================
async function init() {
  try {
    const data = await api("/api/auth/me");
    currentUser = data.user;
  } catch {
    currentUser = null;
  }

  if (!currentUser) {
    if (page === "index.html") {
      initAuth();
    } else {
      location.href = "index.html";
    }
    return;
  }

  if (page === "index.html") {
    await fetchAllOrders();
    mountDashboard();
  } else {
    renderNav();
  }

  if (page === "data-laundry.html") {
    await fetchAllOrders();
    await fetchFilteredOrders();
    renderWarehouse();

    $("#warehouse-search").oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        await fetchFilteredOrders();
        renderWarehouse();
      }, 200);
    };

    document.querySelectorAll("[data-filter]").forEach((button) => {
      button.onclick = async () => {
        activeFilter = button.dataset.filter;
        document
          .querySelectorAll("[data-filter]")
          .forEach((item) => item.classList.toggle("active", item === button));
        await fetchFilteredOrders();
        renderWarehouse();
      };
    });

    $("#warehouse-body").onchange = (event) => {
      if (event.target.matches('input[type="checkbox"][data-id]')) {
        updateOrderStatus(event.target.dataset.id, event.target.checked);
      }
    };

    $("#warehouse-body").onclick = (event) => {
      const btn = event.target.closest("[data-delete-id]");
      if (btn) {
        deleteOrder(btn.dataset.deleteId, btn.dataset.deleteName);
      }
    };
  }

  if (page === "pengaturan.html") {
    await loadPrices();
    renderPriceFields();
    $("#price-form").onsubmit = async (event) => {
      event.preventDefault();
      const body = {};
      TYPES.forEach((t) => {
        body[t] = Number(event.target.elements[t].value) || 0;
      });
      try {
        const data = await api("/api/prices", { method: "PUT", body: JSON.stringify({ prices: body }) });
        prices = data.prices;
        toast("Harga layanan disimpan.", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    };
  }

  if (page === "laporan.html") {
    await fetchAllOrders();
    renderReport();
    $("#report-export").onclick = exportCsv;
    $("#report-export-xlsx").onclick = exportXlsx;
    $("#report-reset").onclick = resetReport;
  }
}

document.addEventListener("DOMContentLoaded", init);

// Fade-out fallback for browsers without cross-document View Transitions
document.addEventListener("click", (e) => {
  const a = e.target.closest(".site-nav a, .brand");
  if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (window.CSS && CSS.supports("view-transition-name: x") && "onpagereveal" in window) return;
  e.preventDefault();
  document.body.classList.add("page-leaving");
  setTimeout(() => (location.href = a.href), 180);
});
