/* Inglese 4T — funzioni condivise: tema, salvataggio, audio, utilità */
(function () {
  'use strict';

  var KEY = 'i4t:v1';
  var root = document.documentElement;

  function defaults() {
    return { theme: 'auto', fontScale: 1, bookmarks: {}, seen: {}, known: {}, scores: {}, game: {}, lastName: '' };
  }

  var state = defaults();
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) state = Object.assign(defaults(), JSON.parse(raw));
  } catch (e) { /* localStorage non disponibile: il sito funziona lo stesso */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignora */ }
  }

  /* ---------- helper DOM ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    var a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) return add(c);
        el.append(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return el;
  }

  /* ---------- utilità ---------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    var r = rnd || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function norm(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function fetchJSON(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' → ' + r.status); return r.json(); });
  }
  function fetchText(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' → ' + r.status); return r.text(); });
  }

  /* ---------- tema chiaro / scuro ---------- */
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function effectiveTheme() { return state.theme === 'auto' ? (mq.matches ? 'dark' : 'light') : state.theme; }
  function applyTheme() {
    if (state.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.theme);
    var dark = effectiveTheme() === 'dark';
    $$('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(dark));
      b.setAttribute('aria-label', dark ? 'Passa al tema chiaro' : 'Passa al tema scuro');
      b.textContent = dark ? '☀️' : '🌙';
    });
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0c0f1f' : '#3f3cc7');
  }
  function initTheme() {
    $$('[data-theme-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
        save(); applyTheme();
      });
    });
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);
    applyTheme();
  }

  /* ---------- avvisi (toast) ---------- */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-visible'); }, 3200);
  }

  /* ---------- audio (Web Speech API, en-US) ---------- */
  var synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  var voice = null;
  function pickVoice() {
    if (!synth) return;
    var list = synth.getVoices();
    voice = list.filter(function (v) { return /^en[-_]US$/i.test(v.lang); })[0] || null;
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice);
  }
  function speak(text, rate) {
    if (!synth) { toast('Il tuo browser non supporta l’audio della pronuncia.'); return false; }
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    if (voice) u.voice = voice;
    u.rate = rate || 1;
    synth.speak(u);
    return true;
  }

  /* Coppia di pulsanti audio: normale e lento */
  function audioButtons(text, opts) {
    var o = opts || {};
    var label = o.label || 'Ascolta';
    var wrap = h('div', { class: 'audio-row' });
    wrap.append(
      h('button', { type: 'button', class: 'btn btn--soft btn--sm', 'aria-label': label + ' (velocità normale)', onclick: function (e) { e.stopPropagation(); speak(text, 1); } }, '🔊 Normale'),
      h('button', { type: 'button', class: 'btn btn--soft btn--sm', 'aria-label': label + ' (velocità lenta)', onclick: function (e) { e.stopPropagation(); speak(text, 0.55); } }, '🐢 Lenta')
    );
    return wrap;
  }

  /* ---------- progressi salvati (per articolo) ---------- */
  function arr(obj, id) { if (!Array.isArray(obj[id])) obj[id] = []; return obj[id]; }
  var store = {
    isBookmarked: function (a, t) { return arr(state.bookmarks, a).indexOf(t) !== -1; },
    toggleBookmark: function (a, t) {
      var l = arr(state.bookmarks, a), i = l.indexOf(t);
      if (i === -1) l.push(t); else l.splice(i, 1);
      save();
      document.dispatchEvent(new CustomEvent('i4t:bookmarks'));
      return i === -1;
    },
    markSeen: function (a, t) { var l = arr(state.seen, a); if (l.indexOf(t) === -1) { l.push(t); save(); } },
    seenCount: function (a) { return arr(state.seen, a).length; },
    isKnown: function (a, t) { return !!(state.known[a] && state.known[a][t]); },
    setKnown: function (a, t, v) {
      if (!state.known[a]) state.known[a] = {};
      if (v) state.known[a][t] = true; else delete state.known[a][t];
      save();
    },
    knownCount: function (a) { return Object.keys(state.known[a] || {}).length; },
    bestScore: function (a) {
      var l = state.scores[a] || [];
      return l.length ? l.slice().sort(function (x, y) { return y.pct - x.pct; })[0] : null;
    }
  };

  window.I4T = {
    state: state, save: save, store: store,
    $: $, $$: $$, h: h, shuffle: shuffle, mulberry32: mulberry32, norm: norm,
    fetchJSON: fetchJSON, fetchText: fetchText,
    toast: toast, speak: speak, audioButtons: audioButtons
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTheme);
  else initTheme();
})();
