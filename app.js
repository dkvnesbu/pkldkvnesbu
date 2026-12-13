const SPREADSHEET_ID = "1_NZmXYbtrJdSWfTFaUywgJ8lUpAU8TQMlIg0PsJnhkQ";
const SHEETS = {
  students: { name: "PDKV", range: "A6:G109" },
  locations: { name: "Plotting_Penerjunan DKV", range: "A5:J55" },
  contacts: { name: "KONTAK", range: "A1:D106" },
  teachers: { name: "Data_Guru DKV", range: "A5:F25" }
};

const state = { students: [], locations: [], teachers: [] };
const results = document.querySelector("#lookup-results");
const searchInput = document.querySelector("#lookup-input");
const clearButton = document.querySelector("#clear-search");
const dataStatus = document.querySelector("#data-status");
const fmt = new Intl.NumberFormat("id-ID");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n") {
      row.push(value.replace(/\r$/, ""));
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (value.length || row.length) {
    row.push(value.replace(/\r$/, ""));
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  return rows;
}

function clean(value) {
  return String(value ?? "").trim();
}

function key(value) {
  return clean(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizePhone(value) {
  return clean(value).replace(/\D/g, "");
}

function toWhatsApp(phone) {
  const digits = normalizePhone(phone);
  return digits ? `https://wa.me/${digits}` : "";
}

function toMaps(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

function makeSheetUrl({ name, range }) {
  const query = new URLSearchParams({ tqx: "out:csv", sheet: name, range });
  return `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?${query}`;
}

async function fetchSheet(sheet) {
  const response = await fetch(makeSheetUrl(sheet), { cache: "no-store" });
  if (!response.ok) throw new Error(`Spreadsheet mengembalikan status ${response.status}.`);
  const rows = parseCsv(await response.text());
  if (rows.length < 2) throw new Error(`Data sheet "${sheet.name}" kosong atau tidak dapat dibaca.`);
  return rows.slice(1);
}

function createData([studentRows, locationRows, contactRows, teacherRows]) {
  const contacts = new Map(contactRows.map((row) => [clean(row[1]), {
    className: clean(row[2]), phone: clean(row[3])
  }]));
  const locations = locationRows
    .filter((row) => clean(row[1]))
    .map((row) => ({
      no: clean(row[0]),
      company: clean(row[1]),
      address: clean(row[2]),
      area: clean(row[3]),
      teacher: clean(row[4]),
      nip: clean(row[5]),
      contact: clean(row[8]),
      whatsapp: clean(row[9]),
      students: []
    }));
  const locationsByName = new Map(locations.map((location) => [key(location.company), location]));
  const students = studentRows
    .filter((row) => clean(row[1]) && clean(row[2]))
    .map((row) => {
      const contact = contacts.get(clean(row[1]));
      const company = clean(row[3]);
      return {
        number: clean(row[0]),
        nis: clean(row[1]),
        name: clean(row[2]),
        company,
        address: clean(row[4]),
        area: clean(row[5]),
        phone: contact?.phone || clean(row[6]),
        className: contact?.className || "",
        location: locationsByName.get(key(company)) || null
      };
    });

  for (const student of students) {
    if (student.location) student.location.students.push(student);
  }

  const teachersByNip = new Map(teacherRows
    .filter((row) => clean(row[2]))
    .map((row) => [clean(row[2]), {
      name: clean(row[1]),
      nip: clean(row[2]),
      phone: clean(row[5]),
      locations: [],
      students: 0
    }]));
  for (const location of locations) {
    if (!location.nip) continue;
    if (!teachersByNip.has(location.nip)) {
      teachersByNip.set(location.nip, {
        name: location.teacher, nip: location.nip, phone: "", locations: [], students: 0
      });
    }
    const teacher = teachersByNip.get(location.nip);
    if (!teacher.name) teacher.name = location.teacher;
    teacher.locations.push(location);
    teacher.students += location.students.length;
  }

  state.students = students;
  state.locations = locations;
  state.teachers = [...teachersByNip.values()];
}

function studentDetail(student) {
  const location = student.location;
  const teacher = location?.nip ? state.teachers.find((item) => item.nip === location.nip) : null;
  const teacherPhone = toWhatsApp(teacher?.phone);
  const mapAddress = location?.address || student.address || `${student.company}, ${student.area}, Tegal`;
  return `<article class="detail-card student-result">
    <div class="detail-heading"><span class="avatar student-avatar" aria-hidden="true">${escapeHtml(student.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase())}</span><div><p class="result-type">DATA SISWA</p><h2>${escapeHtml(student.name)}</h2><p>NIS ${escapeHtml(student.nis)}</p></div></div>
    <div class="student-facts">
      <div class="fact"><span>KELAS</span><strong>${escapeHtml(student.className || "Belum tercantum")}</strong></div>
      <div class="fact"><span>NIS</span><strong>${escapeHtml(student.nis)}</strong></div>
    </div>
    <section class="placement">
      <div class="section-label">NAMA INDUSTRI / INSTANSI</div>
      <h3 class="industry-name">${escapeHtml(student.company || "Lokasi belum ditentukan")}</h3>
      <p class="muted">Area: ${escapeHtml(location?.area || student.area || "Belum dicantumkan")}</p>
      <p class="address">Alamat: ${escapeHtml(location?.address || student.address || "Belum dicantumkan")}</p>
      ${location?.teacher ? `<div class="teacher-line"><span>GURU PEMBIMBING</span><strong>${escapeHtml(location.teacher)}</strong>${location.nip ? `<span class="teacher-nip">NIP ${escapeHtml(location.nip)}</span>` : ""}</div>` : '<div class="teacher-line"><span>GURU PEMBIMBING</span><strong>Belum ditentukan</strong></div>'}
      <div class="placement-actions"><a class="action-link" href="${toMaps(mapAddress)}" target="_blank" rel="noreferrer">Lihat lokasi di peta ↗</a>${teacherPhone ? `<a class="action-link" href="${teacherPhone}" target="_blank" rel="noreferrer">Hubungi guru via WhatsApp ↗</a>` : ""}</div>
    </section>
    <aside class="advisor-request">
      <div class="advisor-request-heading">
        <div>
          <p class="section-label">PENGAJUAN GURU PEMBIMBING</p>
          <strong>Formulir pengajuan pembimbing PKL</strong>
          <p>Isi formulir langsung di halaman ini.</p>
        </div>
        <a class="advisor-request-link" href="https://forms.gle/K8zDYJtDJuXF4c5L8" target="_blank" rel="noopener noreferrer">Buka di tab baru ↗</a>
      </div>
      <iframe class="advisor-request-frame" src="https://docs.google.com/forms/d/e/1FAIpQLSe8mjenUDZfCZOCpF4KD4C6zh8Zhwe6Qakkh6BS8kmXgSi1cw/viewform?embedded=true" title="Formulir pengajuan pembimbing PKL" loading="lazy" referrerpolicy="strict-origin-when-cross-origin">
        <a href="https://forms.gle/K8zDYJtDJuXF4c5L8" target="_blank" rel="noopener noreferrer">Buka formulir pengajuan pembimbing PKL</a>
      </iframe>
    </aside>
  </article>`;
}

function teacherDetail(teacher) {
  const locations = teacher.locations.map((location) => `<article class="industry-card">
    <div class="industry-heading"><div><p class="section-label">NAMA INDUSTRI / INSTANSI</p><h3 class="industry-name">${escapeHtml(location.company)}</h3><p class="muted">Area: ${escapeHtml(location.area || "Belum dicantumkan")}</p></div><span class="student-count">${location.students.length} siswa</span></div>
    <p class="address">Alamat: ${escapeHtml(location.address || "Belum dicantumkan")}</p>
    <a class="action-link map-link" href="${toMaps(location.address || `${location.company}, ${location.area}, Tegal`)}" target="_blank" rel="noreferrer">Lihat lokasi di peta ↗</a>
    <div class="table-wrap"><table class="student-table"><thead><tr><th>Nama siswa</th><th>NIS</th><th>Kelas</th><th>No. HP</th></tr></thead><tbody>${location.students.map((student) => {
      const phone = toWhatsApp(student.phone);
      return `<tr><td class="table-student-name">${escapeHtml(student.name)}</td><td>${escapeHtml(student.nis)}</td><td>${escapeHtml(student.className || "Belum tercantum")}</td><td>${phone ? `<a class="table-phone" href="${phone}" target="_blank" rel="noreferrer">${escapeHtml(student.phone)} ↗</a>` : "—"}</td></tr>`;
    }).join("") || '<tr><td colspan="4" class="empty-row">Belum ada data siswa di lokasi ini.</td></tr>'}</tbody></table></div>
    </article>`).join("");
  return `<article class="detail-card teacher-result">
    <div class="detail-heading"><span class="avatar teacher-avatar" aria-hidden="true">${escapeHtml(teacher.name.split(/[\s,]+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase())}</span><div><p class="result-type">DATA GURU PEMBIMBING</p><h2>${escapeHtml(teacher.name || "Nama belum dicantumkan")}</h2><p>NIP ${escapeHtml(teacher.nip)}</p></div></div>
    <div class="teacher-summary"><strong>${fmt.format(teacher.locations.length)}</strong> tempat industri <span>·</span> <strong>${fmt.format(teacher.students)}</strong> siswa dibimbing${toWhatsApp(teacher.phone) ? ` <span>·</span> <a class="table-phone" href="${toWhatsApp(teacher.phone)}" target="_blank" rel="noreferrer">WhatsApp guru ↗</a>` : ""}</div>
    <div class="industry-list">${locations}</div>
  </article>`;
}

function suggestionButton(label, detail, value, type) {
  return `<button class="suggestion" type="button" data-lookup-value="${escapeHtml(value)}"><span class="suggestion-icon ${type === "guru" ? "teacher-avatar" : "student-avatar"}" aria-hidden="true">${type === "guru" ? "G" : "S"}</span><span class="suggestion-copy"><strong>${escapeHtml(label)}</strong><small>${escapeHtml(detail)}</small></span><span class="suggestion-arrow" aria-hidden="true">↗</span></button>`;
}

function renderSearch() {
  const query = normalizePhone(searchInput.value);
  clearButton.hidden = !searchInput.value;
  if (!query) {
    results.innerHTML = '<div class="search-hint"><span class="hint-icon" aria-hidden="true">⌕</span><div><strong>Mulai dengan memasukkan nomor identitas</strong><p>Gunakan NIS siswa atau NIP guru untuk melihat data penempatan PKL yang berkaitan.</p></div></div>';
    return;
  }
  if (query.length < 3) {
    results.innerHTML = '<div class="search-hint"><span class="hint-icon" aria-hidden="true">⌕</span><div><strong>Lanjutkan mengetik nomor</strong><p>Masukkan sedikitnya 3 angka NIS atau NIP agar pencarian lebih tepat.</p></div></div>';
    return;
  }

  const student = state.students.find((item) => item.nis === query);
  if (student) {
    results.innerHTML = studentDetail(student);
    return;
  }
  const teacher = state.teachers.find((item) => item.nip === query);
  if (teacher) {
    results.innerHTML = teacherDetail(teacher);
    return;
  }

  const studentMatches = state.students.filter((item) => item.nis.includes(query));
  const teacherMatches = state.teachers.filter((item) => item.nip.includes(query));
  if (!studentMatches.length && !teacherMatches.length) {
    results.innerHTML = `<div class="no-results"><span class="hint-icon" aria-hidden="true">⌕</span><strong>Data tidak ditemukan</strong><p>Tidak ada NIS atau NIP yang cocok dengan <b>${escapeHtml(query)}</b>. Periksa kembali nomor yang dimasukkan.</p></div>`;
    return;
  }

  const studentList = studentMatches.slice(0, 8).map((item) => suggestionButton(item.name, `NIS ${item.nis} · ${item.company}`, item.nis, "siswa")).join("");
  const teacherList = teacherMatches.slice(0, 8).map((item) => suggestionButton(item.name, `NIP ${item.nip} · ${item.locations.length} lokasi industri`, item.nip, "guru")).join("");
  const moreCount = Math.max(0, studentMatches.length - 8) + Math.max(0, teacherMatches.length - 8);
  results.innerHTML = `<div class="suggestion-panel"><div class="suggestion-heading"><div><p class="result-type">HASIL PENCARIAN</p><h2>Pilih data yang sesuai</h2></div><span>${fmt.format(studentMatches.length + teacherMatches.length)} hasil</span></div>
    ${studentList ? `<section class="suggestion-group"><h3>Siswa <span>${studentMatches.length}</span></h3><div class="suggestion-list">${studentList}</div></section>` : ""}
    ${teacherList ? `<section class="suggestion-group"><h3>Guru pembimbing <span>${teacherMatches.length}</span></h3><div class="suggestion-list">${teacherList}</div></section>` : ""}
    ${moreCount ? `<p class="more-results">Menampilkan sebagian hasil. Tambahkan angka agar pencarian lebih spesifik.</p>` : ""}</div>`;
}

async function loadData() {
  results.innerHTML = '<div class="loading-state"><span class="spinner"></span><p>Memuat data pencarian...</p></div>';
  dataStatus.textContent = "Menghubungkan data";
  try {
    const data = await Promise.all([
      fetchSheet(SHEETS.students),
      fetchSheet(SHEETS.locations),
      fetchSheet(SHEETS.contacts),
      fetchSheet(SHEETS.teachers)
    ]);
    createData(data);
    dataStatus.textContent = "Siap mencari";
    renderSearch();
  } catch (error) {
    console.error("Gagal memuat data PKL DKV:", error);
    dataStatus.textContent = "Data tidak terhubung";
    results.innerHTML = `<div class="error-state"><p><strong>Data pencarian belum dapat dimuat.</strong><br>${escapeHtml(error.message)}<br>Pastikan koneksi internet tersedia.</p><button class="retry-button" type="button" data-retry>Coba lagi</button></div>`;
  }
}

searchInput.addEventListener("input", () => {
  const digits = searchInput.value.replace(/\D/g, "");
  if (searchInput.value !== digits) searchInput.value = digits;
  renderSearch();
});

document.querySelector("#lookup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  renderSearch();
  results.scrollIntoView({ behavior: "smooth", block: "start" });
});

clearButton.addEventListener("click", () => {
  searchInput.value = "";
  renderSearch();
  searchInput.focus();
});

document.addEventListener("click", (event) => {
  const suggestion = event.target.closest("[data-lookup-value]");
  if (suggestion) {
    searchInput.value = suggestion.dataset.lookupValue;
    renderSearch();
    searchInput.focus();
    results.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (event.target.closest("[data-retry]")) loadData();
});

loadData();
