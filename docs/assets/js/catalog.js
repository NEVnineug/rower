/* Rower.in.ua — catalog filters (client-side over assets/data/catalog.json) */
(function () {
  "use strict";
  var box = document.querySelector("[data-catalog]");
  if (!box || !window.RowerData) return;
  var U = window.RowerUtil, html = U.html, fmt = U.fmt, root = U.root;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var catSlug = box.getAttribute("data-cat"), kind = box.getAttribute("data-kind");
  var grid = $("[data-grid]", box), empty = $("[data-empty]", box), moreWrap = $("[data-more-wrap]", box), moreBtn = $("[data-more]", box);
  var countEl = $("[data-count]", box), activeEl = $("[data-active]", box), qInput = $("[data-q]", box), sortSel = $("[data-sort]", box);
  var filters = $("[data-filters]"), fcount = $("[data-fcount]"), applyLbl = $("[data-filters-apply]");
  var pMin = $("[data-price-min]"), pMax = $("[data-price-max]"), hubBox = $("[data-hub]");
  var PAGE = 24;

  var FRAME_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
  var SIZES = [[13, "XS"], [14, "XS"], [15, "S"], [16, "S"], [17, "M"], [18, "M"], [19, "L"], [20, "L"], [21, "XL"], [22, "XL"], [23, "XXL"], [24, "XXL"]];
  function frameLetter(f) {
    if (!f) return "";
    if (FRAME_ORDER.indexOf(f) > -1) return f;
    var n = parseFloat(String(f).replace(",", "."));
    if (isNaN(n)) return "";
    if (f.indexOf("см") > -1) n = n / 2.54;
    n = Math.round(n);
    if (n < 13) return "";
    if (n > 24) return "XXL";
    for (var i = 0; i < SIZES.length; i++) if (SIZES[i][0] === n) return SIZES[i][1];
    return "";
  }

  var state = { type: [], cond: [], wheel: [], frame: [], brand: [], hub: false, min: "", max: "", q: "", sort: "new" };
  var data, scope = [], filtered = [], shown = 0, typeKeys = [], brandAll = false;

  function readURL() {
    var sp = new URLSearchParams(location.search);
    ["type", "cond", "wheel", "frame", "brand"].forEach(function (k) { state[k] = sp.get(k) ? sp.get(k).split(",").filter(Boolean) : []; });
    state.hub = sp.get("hub") === "1";
    var pr = (sp.get("price") || "").split("-");
    state.min = pr[0] || ""; state.max = pr[1] || "";
    state.q = sp.get("q") || "";
    state.sort = sp.get("sort") || "new";
  }
  function writeURL() {
    var sp = new URLSearchParams();
    ["type", "cond", "wheel", "frame", "brand"].forEach(function (k) { if (state[k].length) sp.set(k, state[k].join(",")); });
    if (state.hub) sp.set("hub", "1");
    if (state.min || state.max) sp.set("price", (state.min || "0") + "-" + (state.max || ""));
    if (state.q) sp.set("q", state.q);
    if (state.sort !== "new") sp.set("sort", state.sort);
    var s = sp.toString().replace(/%2C/g, ",");
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }

  function inScope(p) {
    if (kind === "all") return !!p.bk;
    if (kind === "search") return true;
    if (kind === "wheel") return p.w === box.getAttribute("data-wheel");
    var idx = data.cats.indexOf(catSlug);
    return p.k.indexOf(idx) > -1;
  }
  function pass(p, skip) {
    if (skip !== "type" && state.type.length && state.type.indexOf(typeKeys[p.t]) < 0) return false;
    if (skip !== "cond" && state.cond.length && state.cond.indexOf(p.c === 1 ? "new" : p.c === 2 ? "used" : "-") < 0) return false;
    if (skip !== "wheel" && state.wheel.length && state.wheel.indexOf(p.w) < 0) return false;
    if (skip !== "frame" && state.frame.length && state.frame.indexOf(p._fl) < 0) return false;
    if (skip !== "brand" && state.brand.length && state.brand.indexOf(p.b) < 0) return false;
    if (skip !== "hub" && state.hub && !p.h) return false;
    if (skip !== "price") {
      if (state.min && p.p < +state.min) return false;
      if (state.max && p.p > +state.max) return false;
    }
    if (state.q && p._qs === undefined) p._qs = p._s;
    if (state.q) {
      var toks = state.q.toLowerCase().replace(/["″”]/g, "").split(/\s+/).filter(Boolean);
      for (var i = 0; i < toks.length; i++) if (p._s.indexOf(toks[i]) < 0) return false;
    }
    return true;
  }
  function counts(key, getter) {
    var c = {};
    scope.forEach(function (p) { if (pass(p, key)) { var v = getter(p); if (v !== "" && v != null) c[v] = (c[v] || 0) + 1; } });
    return c;
  }

  /* ---------- render filter options ---------- */
  function optCheck(group, value, label, n) {
    var checked = state[group].indexOf(value) > -1;
    return '<label class="fopt' + (!n && !checked ? " is-empty" : "") + '"><input type="checkbox" data-f="' + group + '" value="' + html(value) + '"' + (checked ? " checked" : "") + '><span>' + html(label) + "</span><em>" + (n || 0) + "</em></label>";
  }
  function optTile(group, value, label, n) {
    var checked = state[group].indexOf(value) > -1, id = "f-" + group + "-" + String(value).replace(/\W/g, "_");
    return '<div class="fwheel"><input type="checkbox" id="' + id + '" data-f="' + group + '" value="' + html(value) + '"' + (checked ? " checked" : "") + (!n && !checked ? " disabled" : "") + '><label for="' + id + '" title="' + (n || 0) + ' шт.">' + html(label) + "</label></div>";
  }
  function renderOptions() {
    var el;
    if ((el = $('[data-opts="type"]'))) {
      var tc = counts("type", function (p) { return typeKeys[p.t]; });
      var order = ["girski-velosypedy", "dorozhni-velosypedy", "dityachi-velosypedy", "elektro-velosipedi", "skladni-velosypedy", "fet-bajk", "velosipedi-bmx", "trikolisni-velosypedy", "veloaksesuari", "trenazheri-stepper", "zimovi-tovari"];
      var names = {}; data.types.forEach(function (t) { names[t[0]] = t[1]; });
      var nice = { "girski-velosypedy": "Гірські", "dorozhni-velosypedy": "Дорожні й міські", "dityachi-velosypedy": "Дитячі та підліткові", "elektro-velosipedi": "Електро", "skladni-velosypedy": "Складні", "fet-bajk": "Фетбайки", "velosipedi-bmx": "BMX", "trikolisni-velosypedy": "Триколісні", "veloaksesuari": "Аксесуари", "trenazheri-stepper": "Тренажери", "zimovi-tovari": "Зимові товари" };
      el.innerHTML = order.filter(function (k) { return tc[k] || state.type.indexOf(k) > -1; }).map(function (k) { return optCheck("type", k, nice[k] || names[k], tc[k]); }).join("");
      el.closest(".fgroup").hidden = !el.innerHTML;
    }
    if ((el = $('[data-opts="cond"]'))) {
      var cc = counts("cond", function (p) { return p.c === 1 ? "new" : p.c === 2 ? "used" : ""; });
      el.innerHTML = optCheck("cond", "used", "Вживані з Європи", cc.used) + optCheck("cond", "new", "Нові", cc["new"]);
      el.closest(".fgroup").hidden = !cc.used && !cc["new"];
    }
    if ((el = $('[data-opts="wheel"]'))) {
      var wc = counts("wheel", function (p) { return p.w; });
      var ws = ["12", "14", "16", "18", "20", "24", "26", "27.5", "28", "29"].filter(function (w) { return scope.some(function (p) { return p.w === w; }); });
      el.innerHTML = ws.map(function (w) { return optTile("wheel", w, w + "″", wc[w]); }).join("");
      el.closest(".fgroup").hidden = ws.length < 2;
    }
    if ((el = $('[data-opts="frame"]'))) {
      var fc = counts("frame", function (p) { return p._fl; });
      var fs = FRAME_ORDER.filter(function (f) { return scope.some(function (p) { return p._fl === f; }); });
      el.innerHTML = fs.map(function (f) { return optTile("frame", f, f, fc[f]); }).join("");
      el.closest(".fgroup").hidden = fs.length < 2;
    }
    if ((el = $('[data-opts="brand"]'))) {
      var bc = counts("brand", function (p) { return p.b; });
      var allB = {}; scope.forEach(function (p) { if (p.b) allB[p.b] = (allB[p.b] || 0) + 1; });
      var bs = Object.keys(allB).filter(function (b) { return allB[b] > 1 || state.brand.indexOf(b) > -1; }).sort(function (a, b) { return allB[b] - allB[a] || a.localeCompare(b); });
      var visible = brandAll ? bs : bs.slice(0, 8);
      state.brand.forEach(function (b) { if (visible.indexOf(b) < 0) visible.push(b); });
      el.innerHTML = visible.map(function (b) { return optCheck("brand", b, b, bc[b]); }).join("") + (bs.length > 8 ? '<button class="fmore" type="button" data-brand-more>' + (brandAll ? "Згорнути" : "Усі бренди (" + bs.length + ")") + "</button>" : "");
      el.closest(".fgroup").hidden = bs.length < 2;
    }
    if (hubBox) {
      var hc = counts("hub", function (p) { return p.h ? "1" : ""; });
      hubBox.checked = state.hub;
      $("[data-hub-count]").textContent = hc["1"] || 0;
      hubBox.closest(".fgroup").hidden = !scope.some(function (p) { return p.h; }) || kind === "feature";
    }
    if (pMin) { pMin.value = state.min; pMax.value = state.max; }
    $$("[data-preset]").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-preset") === (state.min || "0") + "-" + state.max || b.getAttribute("data-preset") === state.min + "-" + state.max); });
  }

  /* ---------- active chips ---------- */
  function renderActive() {
    var chips = [];
    var tn = {}; data.types.forEach(function (t) { tn[t[0]] = t[1]; });
    state.type.forEach(function (v) { chips.push(["type", v, tn[v] || v]); });
    state.cond.forEach(function (v) { chips.push(["cond", v, v === "new" ? "Нові" : "Вживані"]); });
    state.wheel.forEach(function (v) { chips.push(["wheel", v, v + "″"]); });
    state.frame.forEach(function (v) { chips.push(["frame", v, "Рама " + v]); });
    state.brand.forEach(function (v) { chips.push(["brand", v, v]); });
    if (state.hub) chips.push(["hub", "1", "Планетарка"]);
    if (state.min || state.max) chips.push(["price", "", (state.min ? "від " + fmt(state.min) + " " : "") + (state.max ? "до " + fmt(state.max) : "") + " грн"]);
    if (state.q) chips.push(["q", "", "«" + state.q + "»"]);
    activeEl.innerHTML = chips.map(function (c) {
      return '<button class="afchip" type="button" data-rm="' + c[0] + '" data-v="' + html(c[1]) + '">' + html(c[2]) + '<svg class="i"><use href="#i-close"/></svg></button>';
    }).join("") + (chips.length > 1 ? '<button class="afclear" type="button" data-filters-reset>Скинути все</button>' : "");
    var n = chips.filter(function (c) { return c[0] !== "q"; }).length;
    if (fcount) fcount.textContent = n ? "· " + n : "";
  }

  /* ---------- results ---------- */
  function sortList(list) {
    var s = state.sort;
    return list.sort(function (a, b) {
      if (s === "asc") return a.p - b.p;
      if (s === "desc") return b.p - a.p;
      return (b.d - a.d) || (a.p - b.p);
    });
  }
  function apply(keepScroll) {
    filtered = sortList(scope.filter(function (p) { return pass(p); }));
    shown = 0; grid.innerHTML = "";
    renderMore();
    var n = filtered.length;
    countEl.innerHTML = "Знайдено <b>" + n + "</b> " + window.RowerPlural(n, ["товар", "товари", "товарів"]);
    if (applyLbl) applyLbl.textContent = "Показати " + n;
    empty.hidden = n > 0;
    renderOptions(); renderActive(); writeURL();
    if (!keepScroll && window.innerWidth > 960 && box.getBoundingClientRect().top < 0) box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  var ctaTpl = document.getElementById("tpl-inline-cta");
  function renderMore() {
    var next = filtered.slice(shown, shown + PAGE);
    var frag = next.map(function (p, i) { return U.card(p, shown + i > 5); }).join("");
    grid.insertAdjacentHTML("beforeend", frag);
    if (shown === 0 && ctaTpl && filtered.length > 9) {
      var cards = $$(".pcard", grid);
      var at = cards[window.innerWidth <= 1100 ? 7 : 8];
      if (at) at.insertAdjacentHTML("afterend", ctaTpl.innerHTML);
    }
    shown += next.length;
    moreWrap.hidden = shown >= filtered.length;
    var left = filtered.length - shown;
    moreBtn.textContent = "Показати ще " + Math.min(PAGE, left);
    $("[data-progress]", moreWrap).style.width = (shown / (filtered.length || 1) * 100) + "%";
    $("[data-shown]", moreWrap).textContent = "Показано " + shown + " з " + filtered.length;
  }

  /* ---------- events ---------- */
  box.addEventListener("change", function (e) {
    var t = e.target;
    if (t.matches("[data-f]")) {
      var g = t.getAttribute("data-f"), v = t.value, arr = state[g];
      if (t.checked) { if (arr.indexOf(v) < 0) arr.push(v); } else state[g] = arr.filter(function (x) { return x !== v; });
      apply(true);
    } else if (t === hubBox) { state.hub = t.checked; apply(true); }
    else if (t === sortSel) { state.sort = t.value; apply(); }
  });
  var priceT;
  [pMin, pMax].forEach(function (inp) {
    if (!inp) return;
    inp.addEventListener("input", function () { clearTimeout(priceT); priceT = setTimeout(function () { state.min = pMin.value; state.max = pMax.value; apply(true); }, 450); });
  });
  $$("[data-preset]").forEach(function (b) {
    b.addEventListener("click", function () {
      var pr = b.getAttribute("data-preset").split("-");
      var same = state.min === (pr[0] === "0" ? "" : pr[0]) && state.max === pr[1];
      state.min = same ? "" : (pr[0] === "0" ? "" : pr[0]); state.max = same ? "" : pr[1];
      apply(true);
    });
  });
  var qT;
  if (qInput) qInput.addEventListener("input", function () { clearTimeout(qT); qT = setTimeout(function () { state.q = qInput.value.trim(); apply(true); }, 250); });
  document.addEventListener("click", function (e) {
    var rm = e.target.closest("[data-rm]");
    if (rm) {
      var g = rm.getAttribute("data-rm"), v = rm.getAttribute("data-v");
      if (g === "hub") state.hub = false;
      else if (g === "price") { state.min = ""; state.max = ""; }
      else if (g === "q") { state.q = ""; if (qInput) qInput.value = ""; }
      else state[g] = state[g].filter(function (x) { return x !== v; });
      apply(true); return;
    }
    if (e.target.closest("[data-filters-reset]")) {
      state = { type: [], cond: [], wheel: [], frame: [], brand: [], hub: false, min: "", max: "", q: "", sort: state.sort };
      if (qInput) qInput.value = "";
      apply(true); return;
    }
    if (e.target.closest("[data-brand-more]")) { brandAll = !brandAll; renderOptions(); return; }
    if (e.target.closest("[data-filters-open]")) { filters.classList.add("is-open"); document.documentElement.style.overflow = "hidden"; $("[data-filters-foot]").hidden = false; return; }
    if (e.target.closest("[data-filters-close]")) { filters.classList.remove("is-open"); document.documentElement.style.overflow = ""; if (window.innerWidth <= 960) box.scrollIntoView({ block: "start" }); return; }
  });
  moreBtn.addEventListener("click", function () {
    var first = shown;
    renderMore();
    var c = $$(".pcard", grid)[first]; if (c) { var a = c.querySelector("a"); if (a) a.focus({ preventScroll: true }); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && filters.classList.contains("is-open")) { filters.classList.remove("is-open"); document.documentElement.style.overflow = ""; } });

  /* ---------- init ---------- */
  readURL();
  if (qInput) qInput.value = state.q;
  if (sortSel) sortSel.value = state.sort;
  window.RowerData().then(function (d) {
    data = d;
    typeKeys = d.types.map(function (t) { return t[0]; });
    d.items.forEach(function (p) { p._fl = frameLetter(p.f); });
    scope = d.items.filter(inScope);
    var hasParams = location.search.length > 1;
    if (hasParams) apply(true);
    else {
      // keep server-rendered first page (SEO); just wire up counts and pagination
      filtered = sortList(scope.slice());
      shown = Math.min(PAGE, filtered.length);
      if (ctaTpl && filtered.length > 9) { var cards = $$(".pcard", grid); var at = cards[window.innerWidth <= 1100 ? 7 : 8]; if (at) at.insertAdjacentHTML("afterend", ctaTpl.innerHTML); }
      moreWrap.hidden = shown >= filtered.length;
      moreBtn.textContent = "Показати ще " + Math.min(PAGE, filtered.length - shown);
      countEl.innerHTML = "Знайдено <b>" + filtered.length + "</b> " + window.RowerPlural(filtered.length, ["товар", "товари", "товарів"]);
      if (applyLbl) applyLbl.textContent = "Показати " + filtered.length;
      renderOptions(); renderActive();
    }
  }).catch(function () {
    countEl.textContent = "Не вдалося завантажити фільтри — оновіть сторінку";
  });
})();
