/* Rower.in.ua — site interactions (vanilla JS, no dependencies) */
(function () {
  "use strict";
  var R = window.ROWER || {};
  var CFG = window.ROWER_CONFIG || {};
  var root = R.root || "./";
  var doc = document;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var html = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f"); };
  var track = function (event, data) { try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: event }, data || {})); } catch (e) {} };

  /* ---------------- shared catalog data ---------------- */
  var dataPromise = null;
  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch(root + "assets/data/catalog.json", { credentials: "same-origin" })
        .then(function (r) { if (!r.ok) throw new Error("catalog " + r.status); return r.json(); })
        .then(function (d) {
          d.items.forEach(function (p) { p._s = (p.n + " " + p.b + " " + p.w + " " + p.x.join(" ")).toLowerCase(); });
          return d;
        });
      dataPromise.catch(function () { dataPromise = null; });
    }
    return dataPromise;
  }
  window.RowerData = loadData;
  window.RowerUtil = { html: html, fmt: fmt, track: track, root: root, card: card };

  function card(p, lazy) {
    var badge = p.c === 1 ? '<span class="badge badge--new">Новий</span>' : p.c === 2 ? '<span class="badge badge--used">Вживаний</span>' : "";
    var chips = p.x.map(function (c) { return '<span class="chip">' + html(c) + "</span>"; }).join("");
    var img = root + "assets/img/p/" + p.i + ".webp";
    return '<article class="pcard">' +
      '<div class="pcard__media"><img src="' + img + '" alt="' + html(p.n) + '" width="600" height="450"' + (lazy === false ? "" : ' loading="lazy" decoding="async"') + '><div class="pcard__badges">' + badge + "</div></div>" +
      '<div class="pcard__body"><h3 class="pcard__title"><a href="' + root + p.u + '">' + html(p.n) + "</a></h3>" +
      (chips ? '<div class="pcard__specs">' + chips + "</div>" : "") +
      '<div class="pcard__foot"><span class="price">' + fmt(p.p) + '<small> грн</small></span>' +
      '<button class="btn btn--dark pcard__buy" type="button" data-order data-id="' + html(p.i) + '" data-name="' + html(p.n) + '" data-price="' + fmt(p.p) + '" data-img="' + img + '" data-url="' + html((R.siteUrl || "") + p.u) + '">Купити</button></div></div></article>';
  }

  /* ---------------- toast ---------------- */
  var toastEl = $("[data-toast]"), toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("is-on"); }, 3200);
  }
  window.RowerToast = toast;

  /* ---------------- header ---------------- */
  var header = $("#header");
  var onScroll = function () { if (header) header.classList.toggle("is-scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ---------------- overlay management (lock scroll, Esc, focus) ---------------- */
  var openStack = [];
  function lock(on) { doc.documentElement.style.overflow = on ? "hidden" : ""; }
  function trapFocus(container, e) {
    var f = $$('a[href], button:not([disabled]), input:not([type="hidden"]):not(.sr-only), select, textarea, [tabindex]:not([tabindex="-1"])', container)
      .filter(function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && doc.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && doc.activeElement === last) { first.focus(); e.preventDefault(); }
  }
  function openLayer(el, opts) {
    opts = opts || {};
    el.classList.add("is-open"); el.setAttribute("aria-hidden", "false");
    openStack.push({ el: el, ret: doc.activeElement, close: opts.close });
    lock(true);
    if (opts.forceFocus && opts.focus) { var ff = $(opts.focus, el); if (ff) ff.focus({ preventScroll: true }); }
    setTimeout(function () {
      if (opts.forceFocus && el.contains(doc.activeElement) && doc.activeElement.matches("input")) return;
      var f = opts.focus ? $(opts.focus, el) : $("input:not([type=hidden]):not(.sr-only), button", el);
      if (f && window.matchMedia("(hover: hover)").matches) f.focus({ preventScroll: true });
      else if (f && opts.forceFocus) f.focus({ preventScroll: true });
    }, 60);
  }
  function closeLayer(el) {
    var idx = -1;
    openStack.forEach(function (o, i) { if (o.el === el) idx = i; });
    if (idx < 0) return;
    var o = openStack.splice(idx, 1)[0];
    el.classList.remove("is-open"); el.setAttribute("aria-hidden", "true");
    if (o.close) o.close();
    if (!openStack.length) lock(false);
    if (o.ret && o.ret.focus) o.ret.focus({ preventScroll: true });
  }
  doc.addEventListener("keydown", function (e) {
    var top = openStack[openStack.length - 1];
    if (!top) return;
    if (e.key === "Escape") { closeLayer(top.el); }
    else if (e.key === "Tab") { trapFocus(top.el, e); }
  });

  /* ---------------- mega menu ---------------- */
  var mega = $("[data-mega]"), megaBtn = $("[data-mega-toggle]");
  function setMega(open) {
    if (!mega) return;
    mega.classList.toggle("is-open", open);
    megaBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (megaBtn) {
    megaBtn.addEventListener("click", function (e) { e.stopPropagation(); setMega(!mega.classList.contains("is-open")); });
    doc.addEventListener("click", function (e) { if (mega.classList.contains("is-open") && !mega.contains(e.target)) setMega(false); });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape") setMega(false); });
  }

  /* ---------------- drawer ---------------- */
  var drawer = $("[data-drawer]");
  $$("[data-drawer-open]").forEach(function (b) {
    b.addEventListener("click", function () { b.setAttribute("aria-expanded", "true"); openLayer(drawer, { focus: "[data-drawer-close].icon-btn", forceFocus: true, close: function () { b.setAttribute("aria-expanded", "false"); } }); });
  });
  $$("[data-drawer-close]").forEach(function (b) { b.addEventListener("click", function () { closeLayer(drawer); }); });
  if (drawer) $$("a", drawer).forEach(function (a) { a.addEventListener("click", function () { closeLayer(drawer); }); });

  /* ---------------- search ---------------- */
  var sp = $("[data-search]"), sInput = $("[data-search-input]"), sRes = $("[data-search-results]");
  var sHint = sRes ? sRes.innerHTML : "";
  var sActive = -1;
  function openSearch() { openLayer(sp, { focus: "[data-search-input]", forceFocus: true }); loadData(); }
  $$("[data-search-open]").forEach(function (b) { b.addEventListener("click", openSearch); });
  $$("[data-search-close]").forEach(function (b) { b.addEventListener("click", function () { closeLayer(sp); }); });
  if (sp) sp.addEventListener("click", function (e) { if (e.target === sp) closeLayer(sp); });
  doc.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/input|textarea|select/i.test(doc.activeElement.tagName) && sp) { e.preventDefault(); openSearch(); }
  });
  function searchItems(items, q) {
    var tokens = q.toLowerCase().replace(/["″”]/g, "").split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    return items.filter(function (p) { return tokens.every(function (t) { return p._s.indexOf(t) > -1; }); });
  }
  window.RowerSearch = searchItems;
  if (sInput) {
    var sT;
    sInput.addEventListener("input", function () {
      clearTimeout(sT);
      sT = setTimeout(function () {
        var q = sInput.value.trim();
        if (!q) { sRes.innerHTML = sHint; return; }
        loadData().then(function (d) {
          var found = searchItems(d.items, q);
          sActive = -1;
          if (!found.length) {
            sRes.innerHTML = '<div class="search-pop__hint">Нічого не знайдено за запитом «' + html(q) + '». Спробуйте бренд (Batavus, Cube), розмір (28) або <button class="link-arrow" type="button" data-modal-open="callback" data-context="Пошук: ' + html(q) + '">попросіть підібрати</button>.</div>';
            return;
          }
          sRes.innerHTML = found.slice(0, 8).map(function (p) {
            return '<a class="sr-item" href="' + root + p.u + '"><img src="' + root + "assets/img/p/" + p.i + '.webp" alt="" loading="lazy" width="76" height="57"><b>' + html(p.n) + "</b><span>" + fmt(p.p) + " грн</span></a>";
          }).join("") + '<a class="sr-all" href="' + root + "poshuk/?q=" + encodeURIComponent(q) + '">Усі результати (' + found.length + ") →</a>";
        });
      }, 120);
    });
    sInput.addEventListener("keydown", function (e) {
      var items = $$(".sr-item", sRes);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!items.length) return;
        e.preventDefault();
        sActive = (sActive + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items.forEach(function (el, i) { el.classList.toggle("is-active", i === sActive); });
        items[sActive].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (sActive > -1 && items[sActive]) location.href = items[sActive].href;
        else if (sInput.value.trim()) location.href = root + "poshuk/?q=" + encodeURIComponent(sInput.value.trim());
      }
    });
  }

  /* ---------------- modals ---------------- */
  var slotTemplates = new WeakMap();
  $$("[data-form-slot]").forEach(function (s) { slotTemplates.set(s, s.innerHTML); });
  function resetSlot(slot) { if (slot && slotTemplates.has(slot)) { slot.innerHTML = slotTemplates.get(slot); initForms(slot); } }
  function modal(name) { return $('[data-modal="' + name + '"]'); }
  function openModal(name, opts) {
    var m = modal(name); if (!m) return;
    $$("[data-form-slot]", m).forEach(function (s) { if (!$("form", s)) resetSlot(s); });
    openLayer(m, opts);
    track("modal_open", { modal: name });
    return m;
  }
  window.RowerModal = openModal;
  doc.addEventListener("click", function (e) {
    var t = e.target.closest("[data-modal-open]");
    if (t) {
      e.preventDefault();
      var m = openModal(t.getAttribute("data-modal-open"));
      var ctx = t.getAttribute("data-context");
      if (m) { var h = $('input[name="context"]', m); if (h) h.value = ctx || ""; }
      if (sp && sp.classList.contains("is-open")) closeLayer(sp);
      return;
    }
    var c = e.target.closest("[data-modal-close]");
    if (c) { var mm = c.closest("[data-modal]"); if (mm) closeLayer(mm); return; }
    var o = e.target.closest("[data-order]");
    if (o) {
      e.preventDefault();
      var om = openModal("order");
      if (!om) return;
      var box = $("[data-order-product]", om);
      $("img", box).src = o.getAttribute("data-img");
      $("b", box).textContent = o.getAttribute("data-name");
      $("span", box).textContent = o.getAttribute("data-price") + " грн";
      $('input[name="product"]', om).value = o.getAttribute("data-name");
      $('input[name="product_url"]', om).value = o.getAttribute("data-url");
      $('input[name="price"]', om).value = o.getAttribute("data-price");
      track("begin_checkout", { item_name: o.getAttribute("data-name") });
      return;
    }
    var pk = e.target.closest("[data-picker-open]");
    if (pk) { e.preventDefault(); openModal("picker", { focus: ".popt input", forceFocus: false }); picker && picker.start(); return; }
    var call = e.target.closest("[data-call]");
    if (call) track("click_call");
    var ms = e.target.closest("[data-msgr]");
    if (ms) {
      track("click_messenger", { messenger: ms.getAttribute("data-msgr") });
      var prod = $("[data-product]");
      if (prod && ms.hasAttribute("data-msgr-product")) copyText("Цікавить велосипед: " + prod.getAttribute("data-name") + " — " + prod.getAttribute("data-url"), "Назву моделі скопійовано — вставте її в чат Viber");
    }
  });

  function copyText(t, msg) {
    var done = function () { if (msg) toast(msg); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, function () {});
    else {
      var ta = doc.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      doc.body.appendChild(ta); ta.select(); try { doc.execCommand("copy"); done(); } catch (e) {} ta.remove();
    }
  }

  /* ---------------- forms ---------------- */
  function phoneDigits(v) {
    var d = String(v).replace(/\D/g, "");
    if (d.indexOf("380") === 0) d = d.slice(2);
    else if (d.indexOf("38") === 0 && d.length > 10) d = d.slice(2);
    if (d && d[0] !== "0") d = "0" + d;
    return d.slice(0, 10);
  }
  function phoneFormat(d) {
    if (!d) return "";
    var s = "+38 (" + d.slice(0, 3);
    if (d.length >= 3) s += ") " + d.slice(3, 6);
    if (d.length > 6) s += "-" + d.slice(6, 8);
    if (d.length > 8) s += "-" + d.slice(8, 10);
    return s;
  }
  function initForms(scope) {
    $$("input[data-phone]", scope).forEach(function (inp) {
      if (inp._masked) return; inp._masked = true;
      inp.addEventListener("focus", function () {
        if (!inp.value) inp.value = "+38 (0";
        setTimeout(function () { try { var n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) {} }, 0);
      });
      inp.addEventListener("blur", function () { if (phoneDigits(inp.value).length <= 1) inp.value = ""; });
      inp.addEventListener("input", function (e) {
        var v = inp.value, m = v.match(/^(\d+)(\+38.*)$/);
        if (m) v = m[2] + m[1];
        var d = phoneDigits(v);
        if (e.inputType && e.inputType.indexOf("delete") === 0) { if (d.length <= 1) { inp.value = d ? "+38 (0" : ""; return; } }
        inp.value = phoneFormat(d);
        if (d.length === 10) inp.closest(".field").classList.remove("is-invalid");
      });
    });
    $$("form[data-lead]", scope).forEach(function (f) {
      if (f._bound) return; f._bound = true;
      $$("input[name=name]", f).forEach(function (i) { i.addEventListener("input", function () { if (i.value.trim().length > 1) i.closest(".field").classList.remove("is-invalid"); }); });
      f.addEventListener("submit", function (e) { e.preventDefault(); submitLead(f); });
    });
  }
  initForms(doc);

  function submitLead(f) {
    var name = $("input[name=name]", f), phone = $("input[name=phone]", f);
    var ok = true, firstBad = null;
    if (name && name.value.trim().length < 2) { name.closest(".field").classList.add("is-invalid"); ok = false; firstBad = firstBad || name; }
    var digits = phone ? phoneDigits(phone.value) : "";
    if (phone && digits.length !== 10) { phone.closest(".field").classList.add("is-invalid"); ok = false; firstBad = firstBad || phone; }
    if (!ok) { firstBad.focus(); return; }
    if ($("input[name=website]", f) && $("input[name=website]", f).value) return; // bot
    var data = { type: f.getAttribute("data-lead"), name: name ? name.value.trim() : "", phone: "+38" + digits, page: location.href, title: doc.title, time: new Date().toISOString() };
    $$("input[type=hidden], textarea", f).forEach(function (i) { if (i.name && i.value) data[i.name] = i.value; });
    var btn = $("button[type=submit]", f);
    btn.setAttribute("aria-busy", "true");
    sendLead(data).then(function (sent) {
      btn.removeAttribute("aria-busy");
      track("generate_lead", { lead_type: data.type, delivered: sent });
      showSuccess(f, data, sent);
    });
  }

  function leadText(d) {
    var labels = { callback: "Заявка на дзвінок", order: "Замовлення", picker: "Підбір велосипеда", wholesale: "Оптовий запит" };
    var t = (labels[d.type] || "Заявка") + " з сайту Rower.in.ua\nІм’я: " + d.name + "\nТелефон: " + d.phone;
    if (d.product) t += "\nТовар: " + d.product + (d.price ? " — " + d.price + " грн" : "") + "\n" + (d.product_url || "");
    if (d.answers) t += "\nВідповіді: " + d.answers;
    if (d.comment) t += "\nКоментар: " + d.comment;
    if (d.context) t += "\nКонтекст: " + d.context;
    return t;
  }

  function sendLead(data) {
    var url = CFG.leadEndpoint;
    if (!url) return Promise.resolve(false);
    var req;
    if (CFG.leadMode === "json") {
      req = fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
        .then(function (r) { return r.ok; });
    } else {
      var body = new URLSearchParams(); Object.keys(data).forEach(function (k) { body.append(k, data[k]); });
      body.append("text", leadText(data));
      req = fetch(url, { method: "POST", mode: "no-cors", body: body }).then(function () { return true; });
    }
    return req.catch(function () { return false; });
  }

  function showSuccess(f, data, sent) {
    var slot = f.closest("[data-form-slot]") || f.parentNode;
    var text = leadText(data);
    var mailto = "mailto:" + (R.email || "") + "?subject=" + encodeURIComponent("Заявка з сайту: " + data.name) + "&body=" + encodeURIComponent(text);
    var out;
    if (sent) {
      out = '<div class="form-success' + (f.classList.contains("form--card") ? " form--card" : "") + '" role="status">' +
        '<span class="form-success__ic"><svg class="i"><use href="#i-check"/></svg></span>' +
        "<h3>Дякуємо, " + html(data.name) + "!</h3>" +
        "<p>Заявку отримано. Менеджер зателефонує на номер <b class=\"mono\">" + html(data.phone) + "</b> найближчим часом — з 10:00 до 22:00.</p>" +
        '<a class="btn btn--outline" href="' + root + 'velosypedy-bu/">Повернутися до каталогу</a></div>';
    } else {
      out = '<div class="form-success' + (f.classList.contains("form--card") ? " form--card" : "") + '" role="status">' +
        '<span class="form-success__ic"><svg class="i"><use href="#i-check"/></svg></span>' +
        "<h3>Майже готово, " + html(data.name) + "!</h3>" +
        "<p>Надішліть заявку в зручний спосіб — текст уже сформовано. Або просто зателефонуйте.</p>" +
        '<div class="form__msgrs" style="grid-template-columns:1fr 1fr">' +
        (R.viber ? '<a class="btn btn--viber" href="' + R.viber + '" data-lead-copy><svg class="i i--fill"><use href="#b-viber"/></svg><span>Viber</span></a>' : "") +
        '<a class="btn btn--outline" href="' + mailto + '"><svg class="i"><use href="#i-mail"/></svg><span>На пошту</span></a></div>' +
        '<a class="btn btn--primary btn--block" href="' + R.phoneHref + '" data-call><svg class="i"><use href="#i-phone"/></svg>' + html(R.phone) + "</a>" +
        '<small class="muted">Для Viber текст заявки скопіюється — вставте його в чат.</small></div>';
    }
    slot.innerHTML = out;
    var copyBtn = $("[data-lead-copy]", slot);
    if (copyBtn) copyBtn.addEventListener("click", function () { copyText(text, "Текст заявки скопійовано — вставте його в чат Viber"); });
    var foc = $("h3", slot); if (foc) { foc.setAttribute("tabindex", "-1"); foc.focus({ preventScroll: true }); }
  }

  /* ---------------- lightbox ---------------- */
  var lb = $("[data-lightbox]"), lbImg = $("[data-lb-img]"), lbThumbs = $("[data-lb-thumbs]"), lbCount = $("[data-lb-count]");
  var lbList = [], lbIdx = 0;
  function lbShow(i) {
    lbIdx = (i + lbList.length) % lbList.length;
    lbImg.src = lbList[lbIdx].full; lbImg.alt = "Фото " + (lbIdx + 1);
    lbCount.textContent = (lbIdx + 1) + " / " + lbList.length;
    $$("button", lbThumbs).forEach(function (b, k) { b.classList.toggle("is-active", k === lbIdx); if (k === lbIdx) b.scrollIntoView({ block: "nearest", inline: "center" }); });
    if (lbList[lbIdx + 1]) { var pre = new Image(); pre.src = lbList[lbIdx + 1].full; }
  }
  function lbOpen(list, i) {
    lbList = list;
    lbThumbs.innerHTML = list.length > 1 ? list.map(function (g, k) { return '<button type="button" aria-label="Фото ' + (k + 1) + '"><img src="' + (g.thumb || g.full) + '" alt="" loading="lazy"></button>'; }).join("") : "";
    $$("button", lbThumbs).forEach(function (b, k) { b.addEventListener("click", function () { lbShow(k); }); });
    $$(".lightbox__nav", lb).forEach(function (b) { b.hidden = list.length < 2; });
    openLayer(lb, { focus: "[data-lb-close]", forceFocus: true });
    lbShow(i || 0);
  }
  window.RowerLightbox = lbOpen;
  if (lb) {
    $("[data-lb-close]", lb).addEventListener("click", function () { closeLayer(lb); });
    $("[data-lb-prev]", lb).addEventListener("click", function () { lbShow(lbIdx - 1); });
    $("[data-lb-next]", lb).addEventListener("click", function () { lbShow(lbIdx + 1); });
    $("[data-lb-stage]", lb).addEventListener("click", function (e) { if (e.target === e.currentTarget) closeLayer(lb); });
    doc.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("is-open")) return;
      if (e.key === "ArrowLeft") lbShow(lbIdx - 1);
      if (e.key === "ArrowRight") lbShow(lbIdx + 1);
    });
    swipe($("[data-lb-stage]", lb), function (dir) { lbShow(lbIdx + dir); });
  }
  function swipe(el, cb) {
    var x0 = null, y0 = null;
    el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) cb(dx < 0 ? 1 : -1);
      x0 = null;
    }, { passive: true });
  }
  $$("[data-review]").forEach(function (b, i, all) {
    b.addEventListener("click", function () { lbOpen(all.map(function (x) { return { full: x.getAttribute("data-review") }; }), i); });
  });

  /* ---------------- product gallery ---------------- */
  var gal = $("[data-gallery]");
  if (gal) {
    var list = JSON.parse(gal.getAttribute("data-gallery") || "[]");
    var main = $("[data-gallery-img]", gal), nEl = $("[data-gallery-n]", gal), cur = 0;
    var thumbs = $$("[data-gallery-thumb]", gal);
    var name = main.alt.replace(/ — фото \d+$/, "");
    var show = function (i) {
      if (!list.length) return;
      cur = (i + list.length) % list.length;
      main.classList.add("is-loading");
      var im = new Image();
      im.onload = function () { main.src = list[cur].full; main.classList.remove("is-loading"); };
      im.onerror = function () { main.classList.remove("is-loading"); };
      im.src = list[cur].full;
      main.alt = name + " — фото " + (cur + 1);
      if (nEl) nEl.textContent = cur + 1;
      thumbs.forEach(function (t, k) { t.classList.toggle("is-active", k === cur); t.setAttribute("aria-selected", k === cur ? "true" : "false"); if (k === cur && t.scrollIntoView && window.innerWidth < 960) t.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); });
    };
    thumbs.forEach(function (t) { t.addEventListener("click", function () { show(+t.getAttribute("data-gallery-thumb")); }); });
    var prev = $("[data-gallery-prev]", gal), next = $("[data-gallery-next]", gal);
    if (prev) prev.addEventListener("click", function (e) { e.stopPropagation(); show(cur - 1); });
    if (next) next.addEventListener("click", function (e) { e.stopPropagation(); show(cur + 1); });
    var opener = $("[data-gallery-open]", gal);
    opener.addEventListener("click", function () { if (list.length) lbOpen(list, cur); });
    opener.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (list.length) lbOpen(list, cur); } });
    swipe(opener, function (dir) { show(cur + dir); });
    // upgrade the first photo to full resolution once the page is idle
    window.addEventListener("load", function () { if (list[0]) { var im = new Image(); im.onload = function () { if (cur === 0) main.src = list[0].full; }; im.src = list[0].full; } });
  }
  // remote thumbnail fallback
  $$("img[data-fallback]").forEach(function (img) {
    img.addEventListener("error", function () { if (img.src !== img.getAttribute("data-fallback")) img.src = img.getAttribute("data-fallback"); }, { once: true });
  });

  /* ---------------- sticky buy (mobile) ---------------- */
  var sticky = $("[data-sticky-buy]"), buybox = $(".buybox");
  if (sticky && buybox && "IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { sticky.classList.toggle("is-on", !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe(buybox);
  }

  /* ---------------- reveal on scroll ---------------- */
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("is-in"); io.unobserve(x.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else { $$(".reveal").forEach(function (el) { el.classList.add("is-in"); }); }

  /* ---------------- SEO text toggle ---------------- */
  $$("[data-seo-toggle]").forEach(function (b) {
    b.addEventListener("click", function () {
      var box = b.closest("[data-seo]"); var open = box.classList.toggle("is-open");
      b.textContent = open ? "Згорнути" : "Читати повністю";
    });
  });

  /* ---------------- size calculator ---------------- */
  var SIZES = [[13, 130, 145, "33", "XS"], [14, 135, 155, "35,6", "XS"], [15, 145, 160, "38,1", "S"], [16, 150, 165, "40,6", "S"], [17, 156, 170, "43,2", "M"], [18, 165, 178, "45,7", "M"], [19, 170, 180, "48,3", "L"], [20, 178, 185, "50,8", "L"], [21, 180, 190, "53,3", "XL"], [22, 185, 195, "55,9", "XL"], [23, 190, 200, "58,4", "XXL"], [24, 195, 210, "61", "XXL"]];
  function sizeFor(h) {
    var m = SIZES.filter(function (s) { return h >= s[1] && h <= s[2]; });
    if (!m.length) m = [h < 130 ? SIZES[0] : SIZES[SIZES.length - 1]];
    var a = m[0], b = m[m.length - 1];
    var uniq = function (x, y) { return x === y ? x : x + "–" + y; };
    return { rows: m.map(function (s) { return s[0]; }), inch: uniq(a[0], b[0]) + "″", cm: uniq(a[3], b[3]), letter: uniq(a[4], b[4]) };
  }
  window.RowerSize = sizeFor;
  function rangeFill(r) { r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min) * 100) + "%"); }
  $$("[data-sizer]").forEach(function (box) {
    var r = $("[data-sizer-range]", box), out = $("[data-sizer-out]", box), rows = $$("[data-sizer-table] tbody tr", box);
    var upd = function () {
      var h = +r.value, s = sizeFor(h);
      out.innerHTML = h + "<small>см</small>";
      $("[data-sizer-in]", box).textContent = s.inch; $("[data-sizer-cm]", box).textContent = s.cm; $("[data-sizer-l]", box).textContent = s.letter;
      rows.forEach(function (tr, i) { tr.classList.toggle("is-match", s.rows.indexOf(SIZES[i][0]) > -1); });
      rangeFill(r);
    };
    r.addEventListener("input", upd); upd();
  });

  /* ---------------- home finder (live count) ---------------- */
  var finder = $("[data-finder]");
  if (finder) {
    var label = $("[data-finder-label]", finder);
    var types = null;
    var count = function () {
      loadData().then(function (d) {
        types = types || d.types.map(function (t) { return t[0]; });
        var t = finder.type.value, w = finder.wheel.value, pr = finder.price.value.split("-");
        var lo = +pr[0] || 0, hi = pr[1] ? +pr[1] : Infinity;
        var n = d.items.filter(function (p) {
          if (!p.bk) return false;
          if (t === "hub" ? !p.h : t && types[p.t] !== t) return false;
          if (w && p.w !== w) return false;
          return p.p >= lo && p.p <= hi;
        }).length;
        label.textContent = n ? "Показати " + n : "Немає — підберемо";
      });
    };
    finder.addEventListener("change", count);
    finder.addEventListener("submit", function (e) {
      e.preventDefault();
      var t = finder.type.value, q = [];
      if (t === "hub") q.push("hub=1"); else if (t) q.push("type=" + t);
      if (finder.wheel.value) q.push("wheel=" + finder.wheel.value);
      if (finder.price.value) q.push("price=" + finder.price.value);
      location.href = root + "velosypedy-bu/" + (q.length ? "?" + q.join("&") : "");
    });
  }

  /* ---------------- picker (quiz) ---------------- */
  var picker = null;
  var pk = $("[data-picker]");
  if (pk) {
    picker = (function () {
      var order = ["who", "where", "height", "budget", "result"];
      var steps = {}; order.forEach(function (k) { steps[k] = $('[data-step="' + k + '"]', pk); });
      var state = {}, hist = [];
      var bar = $("[data-picker-bar]", pk), back = $("[data-picker-back]", pk), lab = $("[data-picker-step-label]", pk);
      var range = $("[data-picker-range]", pk), hOut = $("[data-picker-h]", pk), rec = $("[data-picker-rec]", pk);
      function seq() { return state.who === "kid" ? ["who", "height", "budget", "result"] : order; }
      function go(k, push) {
        if (push !== false && hist[hist.length - 1] !== k) hist.push(k);
        order.forEach(function (x) { steps[x].classList.toggle("is-active", x === k); });
        var s = seq(), i = s.indexOf(k);
        bar.style.width = ((i + 1) / s.length * 100) + "%";
        back.hidden = i === 0;
        lab.textContent = k === "result" ? "" : "Крок " + (i + 1) + " з " + (s.length - 1);
        if (k === "height") setupHeight();
        if (k === "result") result();
        var first = $("input", steps[k]); if (first && k !== "result" && window.matchMedia("(hover: hover)").matches) first.focus({ preventScroll: true });
      }
      function next(from) { var s = seq(); go(s[s.indexOf(from) + 1]); }
      $$(".popt input", pk).forEach(function (inp) {
        inp.addEventListener("change", function () { state[inp.name] = inp.value; setTimeout(function () { next(inp.name); }, 180); });
      });
      function wheelForKid(h) { return h < 100 ? ["12", "14"] : h < 110 ? ["14", "16"] : h < 120 ? ["16", "18"] : h < 130 ? ["18", "20"] : h < 140 ? ["20", "24"] : h < 155 ? ["24", "26"] : ["26", "27.5"]; }
      function setupHeight() {
        if (state.who === "kid") { range.min = 85; range.max = 170; if (!state.h) range.value = 125; }
        else { range.min = 130; range.max = 210; if (!state.h || state.h < 130) range.value = 175; }
        updH();
      }
      function updH() {
        state.h = +range.value; hOut.innerHTML = state.h + "<small>см</small>"; rangeFill(range);
        if (state.who === "kid") { var w = wheelForKid(state.h); rec.innerHTML = "Орієнтовно підійдуть колеса <b>" + w.join("″ або ") + "″</b>. Точніше підкажемо з урахуванням віку та досвіду."; }
        else { var s = sizeFor(state.h); rec.innerHTML = "Ваш розмір рами: <b>" + s.inch + "</b> (" + s.cm + " см, " + s.letter + ")."; }
      }
      range.addEventListener("input", updH);
      $("[data-picker-next]", pk).addEventListener("click", function () { next("height"); });
      back.addEventListener("click", function () { hist.pop(); var p = hist[hist.length - 1] || "who"; go(p, false); });
      function result() {
        var sum = $("[data-picker-summary]", pk), res = $("[data-picker-results]", pk), all = $("[data-picker-all]", pk);
        res.innerHTML = '<div class="skel" style="height:180px;border-radius:12px"></div><div class="skel" style="height:180px;border-radius:12px"></div><div class="skel" style="height:180px;border-radius:12px"></div>';
        loadData().then(function (d) {
          var types = d.types.map(function (t) { return t[0]; });
          var wantTypes = state.who === "kid" ? ["dityachi-velosypedy"] : state.where === "city" ? ["dorozhni-velosypedy"] : state.where === "offroad" ? ["girski-velosypedy"] : ["girski-velosypedy", "dorozhni-velosypedy"];
          var b = (state.budget || "0-999999").split("-"), lo = +b[0], hi = +b[1];
          var wheels = state.who === "kid" ? wheelForKid(state.h) : null;
          var size = state.who === "kid" ? null : sizeFor(state.h);
          var base = d.items.filter(function (p) { return p.bk && wantTypes.indexOf(types[p.t]) > -1 && p.p >= lo && p.p <= hi && (!wheels || wheels.indexOf(p.w) > -1); });
          // prefer matching frame size when known
          var letters = size ? size.letter.split("–") : [];
          var inches = size ? size.rows : [];
          var score = function (p) {
            if (!size || !p.f) return 1;
            var m = parseFloat(p.f);
            if (!isNaN(m) && p.f.indexOf("см") < 0) return inches.indexOf(Math.round(m)) > -1 ? 0 : 2;
            if (!isNaN(m)) return inches.indexOf(Math.round(m / 2.54)) > -1 ? 0 : 2;
            return letters.indexOf(p.f) > -1 ? 0 : 2;
          };
          var list = base.slice().sort(function (a, c) { return score(a) - score(c) || c.d - a.d; });
          var whoL = state.who === "kid" ? "дитини" : "дорослого";
          var whereL = { city: "місто", offroad: "бездоріжжя", mixed: "місто + природа" }[state.where] || "";
          var chips = ['<span class="chip">Для ' + whoL + "</span>"];
          if (whereL && state.who !== "kid") chips.push('<span class="chip">' + whereL + "</span>");
          chips.push('<span class="chip">Зріст ' + state.h + " см</span>");
          if (size) chips.push('<span class="chip">Рама ' + size.inch + "</span>");
          if (wheels) chips.push('<span class="chip">Колеса ' + wheels.join("/") + "″</span>");
          if (state.budget && state.budget !== "0-999999") chips.push('<span class="chip">' + (hi < 999999 ? (lo ? fmt(lo) + "–" : "до ") + fmt(hi) : "від " + fmt(lo)) + " грн</span>");
          sum.innerHTML = "<h4>" + (list.length ? "Підходить " + list.length + " " + plural(list.length, ["велосипед", "велосипеди", "велосипедів"]) : "Точного збігу зараз немає") + "</h4>" + chips.join("");
          res.innerHTML = list.slice(0, 6).map(function (p) {
            return '<a class="mini" href="' + root + p.u + '"><img src="' + root + "assets/img/p/" + p.i + '.webp" alt="" loading="lazy" width="600" height="450"><b>' + html(p.n) + "</b><span>" + fmt(p.p) + " грн</span></a>";
          }).join("") || '<p class="muted" style="grid-column:1/-1">Асортимент поповнюємо щонеділі — залиште номер, і ми запропонуємо варіанти під ваші параметри.</p>';
          var q = [];
          if (state.who === "kid") q.push("type=dityachi-velosypedy");
          else if (wantTypes.length === 1) q.push("type=" + wantTypes[0]);
          else q.push("type=" + wantTypes.join(","));
          if (wheels) q.push("wheel=" + wheels.join(","));
          if (state.budget && state.budget !== "0-999999") q.push("price=" + (hi >= 999999 ? lo + "-" : state.budget));
          all.href = root + "velosypedy-bu/?" + q.join("&");
          all.hidden = !list.length;
          var ans = $('input[name="answers"]', pk);
          if (ans) ans.value = [ "для " + whoL, whereL, "зріст " + state.h + " см", size ? "рама " + size.inch : "", wheels ? "колеса " + wheels.join("/") : "", state.budget ? "бюджет " + state.budget : "", "збігів: " + list.length ].filter(Boolean).join("; ");
          track("picker_complete", { matches: list.length });
        });
      }
      return {
        start: function () {
          state = {}; hist = [];
          $$("input[type=radio]", pk).forEach(function (i) { i.checked = false; });
          var slot = $("[data-form-slot]", pk); if (slot && !$("form", slot)) resetSlot(slot);
          go("who"); loadData();
        }
      };
    })();
  }
  function plural(n, f) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? f[1] : f[2]; }
  window.RowerPlural = plural;

  // open picker by hash (e.g. links from ads: /#pidbir)
  if (location.hash === "#pidbir" && pk) { openModal("picker"); picker.start(); }
})();
