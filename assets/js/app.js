(function () {
  "use strict";

  const API = (window.NAILS_CONFIG && window.NAILS_CONFIG.API_URL || "").trim();
  const DEMO = !API;
  const COLORS = ["#A3123A", "#E8C4B8", "#C9B6E4", "#E07A9B", "#9DB4A0", "#4A2F6B", "#D9A441"];
  const WEEKDAYS_DE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  const $ = (s, el = document) => el.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach(c => c != null && n.append(c));
    return n;
  };

  let lang = localStorage.getItem("lang") || "de";
  let data = null;
  const state = { services: new Set(), date: null, time: null };

  const t = (key, vars = {}) => {
    const s = (I18N[lang] && I18N[lang][key]) || I18N.de[key] || key;
    return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  };

  /* ---------- language ---------- */
  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(n => { n.textContent = t(n.dataset.i18n); });
    document.querySelectorAll("[data-i18n-html]").forEach(n => { n.innerHTML = t(n.dataset.i18nHtml); });
    document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    if (data) renderAll();
  }
  document.querySelectorAll("[data-lang]").forEach(b => b.addEventListener("click", () => {
    lang = b.dataset.lang; localStorage.setItem("lang", lang); applyLang();
  }));

  /* ---------- helpers ---------- */
  const categories = () => {
    const map = new Map();
    data.services.forEach(s => { if (!map.has(s.category)) map.set(s.category, []); map.get(s.category).push(s); });
    return [...map.entries()];
  };
  const slug = s => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const parseDate = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDay = (iso, opts) => parseDate(iso).toLocaleDateString(t("locale"), opts);
  const longDay = iso => fmtDay(iso, { weekday: "long", day: "numeric", month: "long" });
  const lowestPrice = list => {
    let best = null;
    list.forEach(s => {
      const m = String(s.price).replace(",", ".").match(/(\d+(?:\.\d+)?)/);
      if (m && !/^\s*\+/.test(s.price)) { const v = parseFloat(m[1]); if (best === null || v < best) best = v; }
    });
    return best === null ? "" : t("from", { p: (best % 1 ? best.toFixed(2).replace(".", ",") : best) + " €" });
  };
  const fmtPrice = p => { const s = String(p).trim(); return /€/.test(s) || !/\d/.test(s) ? s : s + " €"; };

  /* ---------- rendering ---------- */
  function renderAll() {
    renderSwatches(); renderPrices(); renderPicker(); renderDays(); renderTimes(); renderContact(); renderOpenNow(); renderSummary();
  }

  function renderSwatches() {
    const ul = $("#swatches"); ul.replaceChildren();
    categories().forEach(([cat, list], i) => {
      ul.append(el("li", { class: "swatch" },
        el("a", { href: "#cat-" + slug(cat) },
          el("span", { class: "tip", style: `--c:${COLORS[i % COLORS.length]};--i:${i}`, "aria-hidden": "true" }),
          el("span", { class: "swatch-name", text: cat }),
          el("span", { class: "swatch-from", text: lowestPrice(list) }))));
    });
  }

  function renderPrices() {
    const box = $("#priceList"); box.replaceChildren();
    categories().forEach(([cat, list], i) => {
      box.append(el("div", { class: "price-group", id: "cat-" + slug(cat), style: `--c:${COLORS[i % COLORS.length]}` },
        el("h3", { text: cat }),
        list.map(s => el("div", { class: "price-row" },
          el("span", { class: "price-name", text: s.name }),
          el("span", { class: "price-val", text: fmtPrice(s.price) }),
          (s.description || s.duration) ? el("span", { class: "price-meta", text: [s.description, s.duration ? t("min", { m: s.duration }) : ""].filter(Boolean).join(". ") }) : null
        ))));
    });
  }

  function renderPicker() {
    const box = $("#servicePicker"); box.replaceChildren();
    categories().forEach(([cat, list]) => {
      box.append(el("div", {},
        el("p", { class: "svc-cat", text: cat }),
        el("div", { class: "chips" }, list.map(s => el("label", { class: "chip" },
          el("input", { type: "checkbox", value: s.name, checked: state.services.has(s.name), onchange: e => {
            e.target.checked ? state.services.add(s.name) : state.services.delete(s.name);
            $("#step1").classList.toggle("done", state.services.size > 0); renderSummary();
          } }),
          el("span", {}, s.name, el("small", { text: fmtPrice(s.price) })))))));
    });
  }

  function renderDays() {
    const box = $("#dayPicker"); box.replaceChildren();
    data.days.forEach(d => {
      const total = d.slots.reduce((a, s) => a + Math.max(0, s.free), 0);
      const open = d.slots.length > 0;
      const btn = el("button", {
        type: "button", class: "day", role: "radio", "aria-checked": String(state.date === d.date),
        disabled: total === 0,
        "aria-label": longDay(d.date) + ", " + (total ? t("freeN", { n: total }) : open ? t("full") : t("closed")),
        onclick: () => { state.date = d.date; state.time = null; $("#step2").classList.add("done"); $("#step3").classList.remove("done"); renderDays(); renderTimes(); renderSummary(); }
      },
        el("small", { text: fmtDay(d.date, { weekday: "short" }) }),
        el("b", { text: fmtDay(d.date, { day: "numeric" }) }),
        el("small", { text: fmtDay(d.date, { month: "short" }) }),
        el("span", { class: "free", text: total ? t("freeN", { n: total }) : open ? t("full") : t("closed") }));
      box.append(btn);
    });
  }

  function renderTimes() {
    const box = $("#timePicker"); box.replaceChildren();
    const hint = $("#timeHint");
    const day = data.days.find(d => d.date === state.date);
    if (!day) { hint.textContent = t("pickDayFirst"); hint.hidden = false; return; }
    const any = day.slots.some(s => s.free > 0);
    hint.hidden = any; hint.textContent = any ? "" : t("noTimes");
    day.slots.forEach(s => {
      const label = s.free <= 0 ? t("full") : s.free === 1 ? t("free1") : t("freeN", { n: s.free });
      box.append(el("button", {
        type: "button", class: "time", role: "radio", "aria-checked": String(state.time === s.time), disabled: s.free <= 0,
        "aria-label": s.time + ", " + label,
        onclick: () => { state.time = s.time; $("#step3").classList.add("done"); renderTimes(); renderSummary(); }
      }, el("b", { text: s.time }), el("small", { class: s.free === 1 ? "low" : "", text: label })));
    });
  }

  function renderSummary() {
    const box = $("#summary"); box.replaceChildren();
    if (!state.services.size && !state.date) return;
    const chosen = data.services.filter(s => state.services.has(s.name));
    const mins = chosen.reduce((a, s) => a + (Number(s.duration) || 0), 0);
    const when = state.date ? (state.time ? t("sumAt", { day: longDay(state.date), time: state.time }) : longDay(state.date)) : "";
    box.append(
      el("span", { class: "sum-main", text: when || chosen.map(s => s.name).join(", ") }),
      when && chosen.length ? el("span", { class: "sum-sub", text: chosen.map(s => s.name).join(", ") }) : null,
      mins ? el("span", { class: "sum-sub", text: t("sumDuration", { m: mins }) }) : null);
  }

  function renderContact() {
    const s = data.settings;
    $("#address").textContent = s.address;
    const a = $("#phoneLink"); a.textContent = s.phone; a.href = "tel:" + s.phone.replace(/[^\d+]/g, "");
    const today = WEEKDAYS_DE[new Date().getDay()];
    $("#hoursTable").replaceChildren(...(s.openingHours || []).map(([d, h]) =>
      el("tr", { class: d === today ? "today" : "" },
        el("td", { text: localWeekday(d) }), el("td", { text: /geschlossen/i.test(h) ? t("closedLong") : h }))));
  }
  function localWeekday(de) {
    const i = WEEKDAYS_DE.indexOf(de); if (i < 0) return de;
    const ref = new Date(2024, 0, 7 + i); // 7 Jan 2024 = Sunday
    return ref.toLocaleDateString(t("locale"), { weekday: "long" });
  }

  function renderOpenNow() {
    const n = $("#openNow");
    const row = (data.settings.openingHours || []).find(r => r[0] === WEEKDAYS_DE[new Date().getDay()]);
    const m = row && row[1].match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
    n.classList.remove("is-open");
    if (!m) { n.textContent = t("closedToday"); return; }
    const now = new Date(); const cur = now.getHours() * 60 + now.getMinutes();
    const toMin = x => { const [h, mi] = x.split(":").map(Number); return h * 60 + mi; };
    if (cur < toMin(m[1])) n.textContent = t("opensAt", { t: m[1] });
    else if (cur < toMin(m[2])) { n.textContent = t("openUntil", { t: m[2] }); n.classList.add("is-open"); }
    else n.textContent = t("closedToday");
  }

  /* ---------- submit ---------- */
  const form = $("#bookingForm");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("#formError"); err.textContent = "";
    const f = new FormData(form);
    const val = k => String(f.get(k) || "").trim();
    form.querySelectorAll("[aria-invalid]").forEach(n => n.removeAttribute("aria-invalid"));
    const fail = (msg, target) => {
      err.textContent = msg;
      if (target) { if (target.tagName === "INPUT") target.setAttribute("aria-invalid", "true"); target.focus({ preventScroll: true }); target.scrollIntoView({ block: "center", behavior: "smooth" }); }
    };
    if (!state.services.size) return fail(t("errService"), $("#step1 input"));
    if (!state.date) return fail(t("errDay"), $("#dayPicker button:not(:disabled)"));
    if (!state.time) return fail(t("errTime"), $("#timePicker button:not(:disabled)"));
    if (val("name").length < 2) return fail(t("errName"), form.elements.name);
    if (val("phone").replace(/\D/g, "").length < 6) return fail(t("errPhone"), form.elements.phone);
    if (val("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email"))) return fail(t("errEmail"), form.elements.email);
    if (!form.elements.consent.checked) return fail(t("errConsent"), form.elements.consent);

    const payload = {
      date: state.date, time: state.time, services: [...state.services],
      name: val("name"), phone: val("phone"), email: val("email"), note: val("note"),
      consent: true, website: val("website"), lang
    };
    const btn = $("#submitBtn"); btn.disabled = true; btn.textContent = t("sending");
    try {
      let res;
      if (DEMO) { await new Promise(r => setTimeout(r, 600)); res = { ok: true }; }
      else {
        // text/plain avoids a CORS preflight, which Apps Script cannot answer
        const r = await fetch(API, { method: "POST", body: JSON.stringify(payload) });
        res = await r.json();
      }
      if (!res.ok) {
        if (res.error === "full") { await loadData(); return fail(t("errFull"), $("#timePicker")); }
        throw new Error(res.error || "error");
      }
      showSuccess(payload);
    } catch (ex) {
      fail(t("errNetwork", { phone: data.settings.phone }));
    } finally {
      btn.disabled = false; btn.textContent = t("submit");
    }
  });

  function showSuccess(p) {
    form.hidden = true;
    const box = $("#success"); box.hidden = false;
    $("#successText").textContent = t("successText", { name: p.name, day: longDay(p.date), time: p.time, services: p.services.join(", ") });
    $("#successNotice").textContent = [p.email ? t("successMail", { email: p.email }) : "", data.settings.notice || "", DEMO ? t("demo") : ""].filter(Boolean).join(" ");
    box.focus(); box.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  $("#againBtn").addEventListener("click", async () => {
    form.reset(); state.services.clear(); state.date = null; state.time = null;
    document.querySelectorAll(".step.done").forEach(s => s.classList.remove("done"));
    $("#success").hidden = true; form.hidden = false;
    await loadData();
  });

  /* ---------- data ---------- */
  function demoDays(settings) {
    const days = []; const now = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const wd = d.getDay(); const slots = [];
      const last = wd === 6 ? 15 : wd === 0 ? 0 : 18;
      for (let h = 9; wd !== 0 && h <= last; h++) {
        if (i === 0 && h <= now.getHours() + 1) continue;
        const seed = (d.getDate() * 31 + h * 7) % 5;
        slots.push({ time: String(h).padStart(2, "0") + ":00", free: Math.max(0, 3 - seed % 4) });
      }
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      days.push({ date: iso, slots });
    }
    return days;
  }

  async function loadData() {
    try {
      if (DEMO) {
        const r = await fetch("data/demo.json"); data = await r.json(); data.days = demoDays(data.settings);
      } else {
        const r = await fetch(API + (API.includes("?") ? "&" : "?") + "action=data&t=" + Date.now());
        data = await r.json();
        if (!data.ok) throw new Error(data.error);
      }
      if (state.date && !data.days.some(d => d.date === state.date)) { state.date = null; state.time = null; }
      renderAll();
    } catch (ex) {
      $("#priceList").textContent = t("errLoad", { phone: "03461 375200" });
    }
  }

  $("#year").textContent = new Date().getFullYear();
  applyLang();
  loadData();
  // refresh free places every 2 minutes while the page is open
  setInterval(() => { if (!document.hidden && !form.hidden) loadData(); }, 120000);
})();
