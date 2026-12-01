/* Inglese 4T — pagina dell'articolo: testo, glossario, flashcard, test, gioco */
(function () {
  'use strict';

  var I = window.I4T;
  var h = I.h, $ = I.$, store = I.store, state = I.state, shuffle = I.shuffle, norm = I.norm;
  var app = $('#app');
  var params = new URLSearchParams(location.search);
  var ID = params.get('a') || 'q-day';
  var uid = 0;

  function fail() {
    app.replaceChildren(h('div', { class: 'container section' },
      h('div', { class: 'card empty' },
        h('p', null, 'Non riesco a caricare questo articolo.'),
        h('p', { class: 'small' }, 'Controlla che i file esistano oppure, se apri il sito dal computer, avvia un piccolo server (vedi README).'),
        h('a', { class: 'btn btn--primary', href: 'index.html' }, '← Torna alla home'))));
  }

  if (!/^[a-z0-9-]+$/.test(ID)) { fail(); return; }

  I.fetchJSON('articles/' + ID + '/article.json').then(function (data) {
    return I.fetchText('articles/' + ID + '/' + (data.textFile || 'testo.txt')).then(function (txt) { init(data, txt); });
  }).catch(fail);

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function formsRegex(forms, flags) {
    var alts = forms.slice().sort(function (a, b) { return b.length - a.length; }).map(esc);
    return new RegExp('\\b(?:' + alts.join('|') + ')\\b', flags);
  }

  function init(data, rawText) {
    var G = data.glossary;
    var byId = {};
    G.forEach(function (g) { byId[g.id] = g; });
    document.title = (data.shortTitle || data.title) + ' · Inglese 4T';

    /* ------------------------------------------------------------
       Evidenziazione parole del glossario nel testo
       ------------------------------------------------------------ */
    var formMap = {};
    G.forEach(function (g) { (g.forms || [g.term]).forEach(function (f) { formMap[f.toLowerCase()] = g.id; }); });
    var termRe = formsRegex(Object.keys(formMap), 'gi');

    function highlight(text) {
      var frag = document.createDocumentFragment();
      var last = 0, m;
      termRe.lastIndex = 0;
      while ((m = termRe.exec(text))) {
        if (m.index > last) frag.append(text.slice(last, m.index));
        var gid = formMap[m[0].toLowerCase()];
        frag.append(h('button', {
          type: 'button', class: 'term', 'aria-haspopup': 'dialog',
          'aria-label': m[0] + ' — apri la scheda della parola',
          dataset: { id: gid },
          onclick: (function (x) { return function () { openTerm(x); }; })(gid)
        }, m[0]));
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.append(text.slice(last));
      return frag;
    }

    /* ------------------------------------------------------------
       Scheda parola (popup / pannello dal basso)
       ------------------------------------------------------------ */
    var dlg = h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-title' });
    document.body.append(dlg);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });

    function field(label, value, cls) {
      return h('div', { class: 'field' },
        h('div', { class: 'field__label' }, label),
        h('p', { class: 'field__value ' + (cls || '') }, value));
    }

    function bookmarkBtn(g) {
      var b = h('button', { type: 'button', class: 'btn btn--sm btn--toggle', 'aria-pressed': String(store.isBookmarked(ID, g.id)) });
      function paint() {
        var on = store.isBookmarked(ID, g.id);
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '★ Nei segnalibri' : '☆ Segnalibro';
      }
      b.addEventListener('click', function () {
        var on = store.toggleBookmark(ID, g.id);
        I.toast(on ? 'Parola salvata nei segnalibri' : 'Segnalibro rimosso');
      });
      document.addEventListener('i4t:bookmarks', paint);
      paint();
      return b;
    }

    function openTerm(gid) {
      var g = byId[gid];
      store.markSeen(ID, gid);
      dlg.replaceChildren(h('div', { class: 'sheet__inner' },
        h('div', { class: 'sheet__head' },
          h('h2', { id: 'sheet-title', class: 'sheet__title' }, g.term),
          h('button', { type: 'button', class: 'btn btn--icon btn--ghost', 'aria-label': 'Chiudi la scheda', onclick: function () { dlg.close(); } }, '✕')),
        h('p', { class: 'ipa', 'aria-label': 'Pronuncia' }, g.ipa),
        field('Significato', g.meaning),
        field('Frase d’esempio', g.example, 'field__value--example'),
        field('Traduzione', g.it, 'field__value--it'),
        h('div', { class: 'field' },
          h('div', { class: 'field__label' }, 'Pronuncia'),
          I.audioButtons(g.speak || g.term, { label: 'Ascolta ' + g.term })),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn btn--sm', onclick: function () { I.speak(g.example, 1); } }, '🔊 Ascolta la frase'),
          bookmarkBtn(g))));
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    }

    /* ------------------------------------------------------------
       Struttura pagina + tab
       ------------------------------------------------------------ */
    var TABS = [
      { id: 'articolo', label: '📰 Articolo' },
      { id: 'glossario', label: '📖 Glossario' },
      { id: 'flashcard', label: '🃏 Flashcard' },
      { id: 'test', label: '✅ Test' },
      { id: 'gioco', label: '🎮 Gioco' }
    ];
    var builders = { articolo: buildArticle, glossario: buildGlossary, flashcard: buildFlash, test: buildQuizPanel, gioco: buildGame };
    var built = {};

    var tablist = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Sezioni dell’articolo' });
    var tabEls = TABS.map(function (t) {
      var b = h('button', {
        type: 'button', class: 'tab', role: 'tab', id: 'tab-' + t.id,
        'aria-controls': 'panel-' + t.id, 'aria-selected': 'false', tabindex: '-1',
        onclick: function () { setTab(t.id); },
        onkeydown: function (e) { onTabKey(e, t.id); }
      }, t.label);
      tablist.append(b);
      return b;
    });
    var panels = TABS.map(function (t) {
      return h('section', { class: 'panel container', id: 'panel-' + t.id, role: 'tabpanel', 'aria-labelledby': 'tab-' + t.id, hidden: true });
    });

    app.replaceChildren.apply(app, [
      h('div', { class: 'container article-head' },
        h('a', { href: 'index.html', class: 'small' }, '← Home'),
        h('p', { class: 'card__meta', style: 'margin:12px 0 0' }, data.source + ' · ' + data.date)),
      h('div', { class: 'tabs-wrap' }, h('div', { class: 'container' }, tablist))
    ].concat(panels));

    function setTab(id, focus) {
      var idx = TABS.findIndex(function (t) { return t.id === id; });
      if (idx < 0) { idx = 0; id = TABS[0].id; }
      TABS.forEach(function (t, i) {
        var sel = i === idx;
        tabEls[i].setAttribute('aria-selected', String(sel));
        tabEls[i].tabIndex = sel ? 0 : -1;
        panels[i].hidden = !sel;
      });
      if (!built[id]) { panels[idx].append(builders[id]()); built[id] = true; }
      if (focus) tabEls[idx].focus();
      tabEls[idx].scrollIntoView({ block: 'nearest', inline: 'center' });
      if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
      window.scrollTo(0, 0);
      updateBar();
    }
    function onTabKey(e, id) {
      var i = TABS.findIndex(function (t) { return t.id === id; });
      var n = null;
      if (e.key === 'ArrowRight') n = (i + 1) % TABS.length;
      else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = TABS.length - 1;
      if (n !== null) { e.preventDefault(); setTab(TABS[n].id, true); }
    }
    window.addEventListener('hashchange', function () { setTab(location.hash.slice(1)); });

    /* barra di avanzamento lettura */
    var bar = $('#reading-bar');
    var ticking = false;
    function updateBar() {
      ticking = false;
      var p = $('#panel-articolo');
      if (!p || p.hidden) { bar.style.width = '0'; return; }
      var r = p.getBoundingClientRect();
      var total = r.height - window.innerHeight;
      var pct = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      bar.style.width = (pct * 100).toFixed(1) + '%';
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(updateBar); } }, { passive: true });
    window.addEventListener('resize', updateBar);

    /* ------------------------------------------------------------
       1. ARTICOLO
       ------------------------------------------------------------ */
    function buildArticle() {
      var lines = rawText.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      var title = lines[0] || data.title;
      var byline = [lines[1], lines[2]].filter(Boolean).join(' · ');
      var body = lines.slice(3);
      var q = function (s) { return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"'); };
      var heads = (data.headings || []).map(q);

      var prose = h('div', { class: 'prose' });
      function applyScale() { prose.style.setProperty('--scale', String(state.fontScale || 1)); }
      applyScale();

      body.forEach(function (line) {
        if (line.indexOf('[Immagine]') === 0) {
          prose.append(h('p', { class: 'caption' }, line.replace('[Immagine]', '').trim()));
        } else if (heads.indexOf(q(line)) !== -1) {
          prose.append(h('h2', null, highlight(line)));
        } else {
          prose.append(h('p', null, highlight(line)));
        }
      });

      function scale(delta) {
        state.fontScale = Math.min(1.5, Math.max(0.85, Math.round(((state.fontScale || 1) + delta) * 100) / 100));
        I.save(); applyScale();
      }

      return h('article', null,
        h('h1', { class: 'article-title' }, title),
        h('p', { class: 'article-meta' }, byline),
        h('div', { class: 'reading-tools' },
          h('span', { class: 'small muted' }, 'Dimensione testo:'),
          h('button', { type: 'button', class: 'btn btn--sm', 'aria-label': 'Riduci il testo', onclick: function () { scale(-0.1); } }, 'A−'),
          h('button', { type: 'button', class: 'btn btn--sm', 'aria-label': 'Ingrandisci il testo', onclick: function () { scale(0.1); } }, 'A+')),
        h('div', { class: 'reading-tools' }, I.voiceSelect()),
        h('p', { class: 'hint' }, '💡 Le parole evidenziate fanno parte del glossario: toccale per vedere la scheda con pronuncia, significato e traduzione.'),
        prose,
        h('div', { class: 'next-step row', style: 'justify-content:center' },
          h('button', { type: 'button', class: 'btn', onclick: function () { setTab('glossario'); } }, '📖 Studia il glossario'),
          h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { setTab('test'); } }, '✅ Fai il test')));
    }

    /* ------------------------------------------------------------
       2. GLOSSARIO (tabella con ricerca)
       ------------------------------------------------------------ */
    function buildGlossary() {
      var search = h('input', { class: 'input', type: 'search', id: 'gl-search', placeholder: 'Cerca una parola, un significato, una traduzione…', 'aria-label': 'Cerca nel glossario', autocomplete: 'off' });
      var onlyBm = h('input', { type: 'checkbox', id: 'gl-bm' });
      var count = h('p', { class: 'small muted', role: 'status', 'aria-live': 'polite', style: 'margin:0' });
      var empty = h('p', { class: 'empty', hidden: true }, 'Nessuna parola trovata.');

      var rows = G.map(function (g) {
        var star = h('button', { type: 'button', class: 'btn btn--icon btn--ghost btn--sm btn--toggle', style: 'width:2.5rem', onclick: function () { store.toggleBookmark(ID, g.id); } });
        function paintStar() {
          var on = store.isBookmarked(ID, g.id);
          star.textContent = on ? '★' : '☆';
          star.setAttribute('aria-pressed', String(on));
          star.setAttribute('aria-label', (on ? 'Rimuovi il segnalibro da ' : 'Aggiungi il segnalibro a ') + g.term);
        }
        paintStar();
        document.addEventListener('i4t:bookmarks', function () { paintStar(); filter(); });
        var tr = h('tr', null,
          h('td', { class: 't-term', 'data-label': 'Parola' }, h('div', { class: 'row', style: 'flex-wrap:nowrap' }, star, h('span', null, g.term))),
          h('td', { class: 't-ipa', 'data-label': 'Pronuncia (IPA)' }, g.ipa),
          h('td', { 'data-label': 'Significato' }, g.meaning),
          h('td', { class: 't-ex', 'data-label': 'Frase d’esempio' }, g.example),
          h('td', { 'data-label': 'Traduzione' }, g.it),
          h('td', { 'data-label': 'Audio' }, I.audioButtons(g.speak || g.term, { label: 'Ascolta ' + g.term })));
        tr.dataset.text = norm([g.term, g.ipa, g.meaning, g.example, g.it].join(' '));
        tr.dataset.id = g.id;
        return tr;
      });

      var tbody = h('tbody', null, rows);
      var table = h('table', { class: 'table' },
        h('caption', { class: 'visually-hidden' }, 'Glossario completo: parola, pronuncia, significato, frase d’esempio, traduzione e audio'),
        h('thead', null, h('tr', null,
          ['Parola', 'Pronuncia (IPA)', 'Significato', 'Frase d’esempio', 'Traduzione', 'Audio'].map(function (t) { return h('th', { scope: 'col' }, t); }))),
        tbody);

      function filter() {
        var q = norm(search.value.trim());
        var shown = 0;
        rows.forEach(function (tr) {
          var ok = (!q || tr.dataset.text.indexOf(q) !== -1) && (!onlyBm.checked || store.isBookmarked(ID, tr.dataset.id));
          tr.hidden = !ok;
          if (ok) shown++;
        });
        count.textContent = shown + ' di ' + G.length + ' parole';
        empty.hidden = shown !== 0;
        table.hidden = shown === 0;
      }
      search.addEventListener('input', filter);
      onlyBm.addEventListener('change', filter);
      filter();

      return h('div', null,
        h('h2', null, 'Glossario'),
        h('div', { class: 'table-tools' },
          h('div', null, h('label', { class: 'visually-hidden', for: 'gl-search' }, 'Cerca nel glossario'), search),
          h('label', { class: 'check', for: 'gl-bm' }, onlyBm, 'Solo segnalibri'),
          count),
        h('div', { class: 'table-wrap' }, table, empty));
    }

    /* ------------------------------------------------------------
       3. FLASHCARD
       ------------------------------------------------------------ */
    function buildFlash() {
      var fc = { filter: 'all', ids: [], i: 0, back: false, mixed: false };
      var filterSel = h('select', { class: 'input', id: 'fc-filter', 'aria-label': 'Quali carte vuoi ripassare?' },
        h('option', { value: 'all' }, 'Tutte le parole'),
        h('option', { value: 'bm' }, '★ Solo segnalibri'),
        h('option', { value: 'review' }, 'Da ripassare (non ancora sapute)'));
      var mixBtn = h('button', { type: 'button', class: 'btn btn--toggle', 'aria-pressed': 'false' }, '🔀 Mescola');
      var stage = h('div', { 'aria-live': 'polite' });
      var audioBox = h('div', { class: 'row', style: 'justify-content:center;margin-top:12px' });
      var actions = h('div', { class: 'fc-actions' });
      var nav = h('div', { class: 'fc-nav' });
      var wrap = h('div', null);

      function rebuild() {
        var ids = G.map(function (g) { return g.id; });
        if (fc.filter === 'bm') ids = ids.filter(function (t) { return store.isBookmarked(ID, t); });
        if (fc.filter === 'review') ids = ids.filter(function (t) { return !store.isKnown(ID, t); });
        if (fc.mixed) shuffle(ids);
        fc.ids = ids; fc.i = 0; fc.back = false;
        render();
      }

      function render(animate) {
        if (!fc.ids.length) {
          stage.replaceChildren(h('div', { class: 'card empty' }, fc.filter === 'bm' ? 'Non hai ancora nessun segnalibro. Aggiungili dalle schede delle parole ⭐' : 'Bravo! Non ci sono parole da ripassare 🎉'));
          audioBox.replaceChildren(); actions.replaceChildren(); nav.replaceChildren();
          return;
        }
        var g = byId[fc.ids[fc.i]];
        store.markSeen(ID, g.id);
        var card = h('button', {
          type: 'button', class: 'fc-card' + (fc.back ? ' is-back' : '') + (animate ? ' flip' : ''),
          'aria-label': fc.back ? 'Retro della carta: ' + g.term + '. Premi per girarla.' : 'Fronte della carta: ' + g.term + '. Premi per vedere il significato.',
          onclick: function () { fc.back = !fc.back; render(true); card2focus(); }
        });
        if (!fc.back) {
          card.append(h('div', { class: 'fc-word' }, g.term), h('div', { class: 'ipa', style: 'margin:0' }, g.ipa), h('div', { class: 'fc-hint' }, 'Tocca la carta per girarla'));
        } else {
          card.append(
            h('div', { class: 'fc-word', style: 'font-size:var(--fs-xl)' }, g.it),
            h('p', { style: 'margin:0' }, g.meaning),
            h('p', { style: 'margin:0;font-style:italic' }, '“' + g.example + '”'));
        }
        stage.replaceChildren(card);
        audioBox.replaceChildren(I.audioButtons(g.speak || g.term, { label: 'Ascolta ' + g.term }), bookmarkBtn(g));
        var known = store.isKnown(ID, g.id);
        actions.replaceChildren(
          h('button', { type: 'button', class: 'btn', onclick: function () { store.setKnown(ID, g.id, false); I.toast('Lo ripassi più tardi'); go(1); } }, '🔁 Da ripassare'),
          h('button', { type: 'button', class: 'btn btn--primary', 'aria-pressed': String(known), onclick: function () { store.setKnown(ID, g.id, true); I.toast('Segnata come saputa ✅'); go(1); } }, known ? '✅ Lo so (già saputa)' : '✅ Lo so'));
        nav.replaceChildren(
          h('button', { type: 'button', class: 'btn', onclick: function () { go(-1); } }, '← Prima'),
          h('span', { class: 'fc-count' }, (fc.i + 1) + ' / ' + fc.ids.length + ' · sapute: ' + store.knownCount(ID) + '/' + G.length),
          h('button', { type: 'button', class: 'btn', onclick: function () { go(1); } }, 'Dopo →'));
      }
      function card2focus() { var c = $('.fc-card', stage); if (c) c.focus(); }
      function go(d) {
        if (!fc.ids.length) return;
        fc.i = (fc.i + d + fc.ids.length) % fc.ids.length;
        fc.back = false;
        render(true);
      }

      filterSel.addEventListener('change', function () { fc.filter = filterSel.value; rebuild(); });
      mixBtn.addEventListener('click', function () { fc.mixed = !fc.mixed; mixBtn.setAttribute('aria-pressed', String(fc.mixed)); rebuild(); });
      wrap.addEventListener('keydown', function (e) {
        if (e.target.tagName === 'SELECT') return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      });
      document.addEventListener('i4t:bookmarks', function () { if (fc.filter === 'bm' && built.flashcard) { /* il mazzo si aggiorna al prossimo cambio filtro */ } });

      wrap.append(
        h('h2', null, 'Flashcard'),
        h('p', { class: 'muted' }, 'Guarda la parola, prova a ricordare il significato, poi gira la carta. Frecce ← → per spostarti.'),
        h('div', { class: 'fc-toolbar' }, h('div', null, h('label', { class: 'visually-hidden', for: 'fc-filter' }, 'Filtro'), filterSel), mixBtn),
        stage, audioBox, actions, nav);
      rebuild();
      return wrap;
    }

    /* ------------------------------------------------------------
       4. TEST INTERATTIVO
       ------------------------------------------------------------ */
    function stems(it) {
      return norm(it).split(/[^a-z]+/).filter(function (w) { return w.length >= 6; }).map(function (w) { return w.slice(0, 7); });
    }
    function itConflict(a, b) {
      var sa = stems(a.it), sb = stems(b.it);
      return sa.some(function (s) { return sb.indexOf(s) !== -1; });
    }
    function termConflict(a, b) {
      var x = a.term.toLowerCase(), y = b.term.toLowerCase();
      return x.indexOf(y) !== -1 || y.indexOf(x) !== -1;
    }
    function distractors(item, n, bad, rnd) {
      return shuffle(G.filter(function (x) { return x.id !== item.id && !bad(item, x); }), rnd).slice(0, n);
    }

    function makeQuestions(random) {
      var rnd = Math.random; /* le domande cambiano a ogni test */
      var pool = shuffle(G.slice(), rnd);
      var p = 0;
      function next() { return p < pool.length ? pool[p++] : pool[Math.floor(rnd() * pool.length)]; }
      function group(n) {
        var out = [], skipped = [];
        while (out.length < n && p < pool.length) {
          var c = pool[p++];
          if (out.every(function (o) { return !itConflict(o, c); })) out.push(c); else skipped.push(c);
        }
        while (out.length < n) out.push(next());
        pool.push.apply(pool, skipped);
        return out;
      }
      var qs = [], k;

      for (k = 0; k < 4; k++) {
        var a = next();
        qs.push({
          kind: 'Significato', type: 'mcq', prompt: 'Quale parola ha questo significato?', context: a.meaning,
          options: shuffle([a.term].concat(distractors(a, 3, termConflict, rnd).map(function (x) { return x.term; })), rnd),
          correct: a.term, explain: 'La risposta è “' + a.term + '”, in italiano: ' + a.it + '.'
        });
      }
      for (k = 0; k < 3; k++) {
        var b = next();
        qs.push({
          kind: 'Traduzione', type: 'mcq', prompt: 'Come si traduce “' + b.term + '”?',
          options: shuffle([b.it].concat(distractors(b, 3, itConflict, rnd).map(function (x) { return x.it; })), rnd),
          correct: b.it, explain: '“' + b.term + '” significa: ' + b.meaning
        });
      }
      for (k = 0; k < 2; k++) {
        var pairs = group(5);
        qs.push({
          kind: 'Abbinamento', type: 'match', prompt: 'Abbina ogni parola alla sua traduzione.',
          pairs: pairs, choices: shuffle(pairs.map(function (x) { return x.it; }), rnd),
          explain: 'Ripassa queste parole nel glossario se hai sbagliato qualche abbinamento.'
        });
      }
      var made = 0, guard = 0;
      while (made < 4 && guard++ < 60) {
        var c = next();
        var re = formsRegex(c.forms || [c.term], 'i');
        if (!re.test(c.example)) continue;
        qs.push({
          kind: 'Completa la frase', type: 'mcq', prompt: 'Scegli la parola che completa la frase.',
          context: c.example.replace(re, '_____'),
          options: shuffle([c.term].concat(distractors(c, 3, termConflict, rnd).map(function (x) { return x.term; })), rnd),
          correct: c.term, explain: 'Frase completa: “' + c.example + '” (' + c.it + ')'
        });
        made++;
      }
      for (k = 0; k < 4; k++) {
        var d = next();
        qs.push({
          kind: 'Ascolto', type: 'listen', prompt: 'Ascolta e scegli la parola che senti.', speak: d.speak || d.term,
          options: shuffle([d.term].concat(distractors(d, 3, termConflict, rnd).map(function (x) { return x.term; })), rnd),
          correct: d.term, explain: 'Hai ascoltato “' + d.term + '” (' + d.ipa + ') = ' + d.it + '.'
        });
      }
      var content = (data.quiz || []).slice();
      shuffle(content, rnd);
      content.slice(0, 8).forEach(function (cq) {
        qs.push({
          kind: 'Comprensione', type: 'mcq', prompt: cq.q,
          options: shuffle(cq.options.slice(), rnd), correct: cq.options[0], explain: cq.explain
        });
      });
      shuffle(qs, rnd);
      return qs;
    }

    function mcqUI(q, onReady, extra) {
      var name = 'opt' + (++uid);
      var items = q.options.map(function (o) {
        var input = h('input', { type: 'radio', name: name, value: o, onchange: function () { onReady(true); } });
        return { o: o, input: input, label: h('label', { class: 'option' }, input, h('span', null, o)) };
      });
      var fs = h('fieldset', { class: 'options' },
        h('legend', { class: 'visually-hidden' }, q.prompt),
        items.map(function (x) { return x.label; }));
      return {
        node: h('div', null, extra, fs),
        evaluate: function () {
          var sel = items.filter(function (x) { return x.input.checked; })[0];
          items.forEach(function (x) {
            x.input.disabled = true;
            if (x.o === q.correct) x.label.classList.add('is-correct');
            else if (x === sel) x.label.classList.add('is-wrong');
          });
          return { ok: !!sel && sel.o === q.correct, user: sel ? sel.o : '—', correct: q.correct };
        }
      };
    }

    function matchUI(q, onReady) {
      var selects = q.pairs.map(function (pr) {
        return h('select', { class: 'input', 'aria-label': 'Traduzione di ' + pr.term, onchange: check },
          h('option', { value: '' }, 'Scegli la traduzione…'),
          q.choices.map(function (c) { return h('option', { value: c }, c); }));
      });
      var rows = q.pairs.map(function (pr, i) { return h('div', { class: 'match-row' }, h('strong', null, pr.term), selects[i]); });
      function check() { onReady(selects.every(function (s) { return s.value; })); }
      return {
        node: h('div', null, rows),
        evaluate: function () {
          var ok = true, user = [];
          q.pairs.forEach(function (pr, i) {
            var good = selects[i].value === pr.it;
            if (!good) ok = false;
            selects[i].disabled = true;
            rows[i].classList.add(good ? 'is-correct' : 'is-wrong');
            if (!good) rows[i].append(h('span', { class: 'small' }, '✗ Risposta corretta: ' + pr.it));
            else rows[i].append(h('span', { class: 'small' }, '✓ Giusto'));
            user.push(pr.term + ' → ' + (selects[i].value || '—'));
          });
          return { ok: ok, user: user.join('; '), correct: q.pairs.map(function (x) { return x.term + ' = ' + x.it; }).join('; ') };
        }
      };
    }

    function makeUI(q, onReady) {
      if (q.type === 'match') return matchUI(q, onReady);
      if (q.type === 'listen') {
        var extra = h('div', { class: 'field' }, I.audioButtons(q.speak, { label: 'Ascolta la parola' }));
        return mcqUI(q, onReady, extra);
      }
      return mcqUI(q, onReady, q.context ? h('p', { class: 'q-context' }, q.context) : null);
    }

    /* Realizzazione = precisione × (70% + 30% × velocità).
       Velocità: 100% se rispondi in 8 secondi a domanda o meno, 0% da 40 secondi a domanda in su. */
    function fmtTime(sec) { return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
    function calcPerf(correct, total, sec) {
      var acc = correct / total;
      var fast = 8 * total, slow = 40 * total;
      var speed = Math.max(0, Math.min(1, (slow - sec) / (slow - fast)));
      return {
        acc: Math.round(acc * 100),
        speed: Math.round(speed * 100),
        perf: Math.round(acc * (0.7 + 0.3 * speed) * 1000) / 10
      };
    }

    function leaderboardNode() {
      var list = (state.scores[ID] || []).filter(function (s) { return typeof s.perf === 'number'; }).slice(0, 10);
      var medals = ['🥇', '🥈', '🥉'];
      return h('section', { class: 'card', 'aria-labelledby': 'lb-title' },
        h('h3', { id: 'lb-title' }, '🏆 Classifica (su questo dispositivo)'),
        list.length
          ? h('ol', { class: 'leaderboard' }, list.map(function (s, i) {
            return h('li', null,
              h('span', { class: 'pos', 'aria-label': 'Posizione ' + (i + 1) }, medals[i] || String(i + 1)),
              h('span', null, s.name,
                h('span', { class: 'small muted', style: 'display:block' }, s.score + '/' + s.total + ' giuste · ⏱ ' + fmtTime(s.time) + ' · ' + new Date(s.date).toLocaleDateString('it-IT'))),
              h('span', { class: 'pts' }, String(s.perf).replace('.', ',') + '%'));
          }))
          : h('p', { class: 'muted', style: 'margin:0' }, 'Ancora nessun punteggio. Fai il test e salva il tuo risultato!'),
        h('p', { class: 'small muted', style: 'margin:12px 0 0' }, 'Realizzazione = precisione × (70% + 30% velocità). Più risposte giuste in meno tempo = percentuale più alta.'));
    }

    function buildQuizPanel() {
      var box = h('div');

      function intro() {
        box.replaceChildren(
          h('h2', null, 'Test interattivo'),
          h('div', { class: 'card stack' },
            h('p', { style: 'margin:0' }, 'Domande a risposta multipla, abbinamenti, frasi da completare e ascolto. Le domande cambiano a ogni test. Dopo ogni risposta vedi subito la correzione.'),
            h('div', { class: 'row' },
              h('span', { class: 'chip' }, '25 domande'),
              h('span', { class: 'chip' }, '⏱ cronometrato'),
              h('span', { class: 'chip chip--accent' }, 'Glossario + contenuto dell’articolo')),
            h('p', { class: 'small muted', style: 'margin:0' }, 'Il tempo parte con la prima domanda. In classifica conta la realizzazione: risposte giuste e velocità insieme.'),
            h('button', { type: 'button', class: 'btn btn--primary btn--block', onclick: function () { run(makeQuestions()); } }, 'Inizia il test')),
          h('div', { style: 'margin-top:16px' }, leaderboardNode()));
      }

      function run(qs) {
        var i = 0, score = 0, log = [];
        var t0 = Date.now();
        var timeEl = h('span', { 'aria-hidden': 'true' }, '⏱ 0:00');
        var tick = setInterval(function () {
          if (!timeEl.isConnected) { clearInterval(tick); return; }
          timeEl.textContent = '⏱ ' + fmtTime(Math.floor((Date.now() - t0) / 1000));
        }, 1000);
        window.scrollTo(0, 0);

        function renderQ() {
          var q = qs[i], checked = false, ctrl;
          var verify = h('button', { type: 'button', class: 'btn btn--primary', disabled: true }, 'Verifica');
          var area = h('div');
          ctrl = makeUI(q, function (ready) { if (!checked) verify.disabled = !ready; });
          area.append(ctrl.node);
          var actions = h('div', { class: 'q-actions' }, verify);

          verify.addEventListener('click', function () {
            if (checked) return;
            checked = true;
            var r = ctrl.evaluate();
            if (r.ok) score++;
            log.push({ q: q, r: r });
            area.append(h('div', { class: 'feedback ' + (r.ok ? 'is-ok' : 'is-bad'), role: 'status' },
              h('strong', null, r.ok ? 'Giusto! 🎉' : 'Sbagliato 😕'),
              r.ok ? null : h('p', null, 'Risposta corretta: ' + r.correct),
              h('p', null, q.explain)));
            var last = i === qs.length - 1;
            var nextBtn = h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { if (last) finish(); else { i++; renderQ(); window.scrollTo(0, 0); } } }, last ? 'Vedi il risultato' : 'Avanti →');
            actions.replaceChildren(nextBtn);
            nextBtn.focus();
          });

          box.replaceChildren(
            h('div', { class: 'quiz-top' },
              h('span', null, 'Domanda ' + (i + 1) + ' di ' + qs.length),
              timeEl,
              h('span', null, 'Giuste: ' + score)),
            h('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(qs.length), 'aria-valuenow': String(i), 'aria-label': 'Avanzamento del test', style: 'margin-bottom:16px' },
              h('span', { style: 'width:' + ((i / qs.length) * 100) + '%' })),
            h('div', { class: 'card q-card' },
              h('div', { class: 'q-kind' }, h('span', { class: 'chip chip--accent' }, q.kind)),
              h('h2', { class: 'q-prompt' }, q.prompt),
              area, actions));
        }

        function finish() {
          clearInterval(tick);
          var total = qs.length;
          var sec = Math.round((Date.now() - t0) / 1000);
          var P = calcPerf(score, total, sec);
          var pct = P.acc;
          var msg = pct >= 90 ? 'Eccellente! 🏆' : pct >= 70 ? 'Molto bene! 👏' : pct >= 50 ? 'Sufficiente: ripassa le parole difficili 📚' : 'Ripassa glossario e flashcard e riprova 💪';
          var lbSlot = h('div', { style: 'margin-top:16px' }, leaderboardNode());
          var nameInput = h('input', { class: 'input', id: 'sc-name', type: 'text', maxlength: '20', value: state.lastName || '', placeholder: 'Il tuo nome', autocomplete: 'nickname' });
          var saveBtn = h('button', { type: 'submit', class: 'btn btn--primary' }, 'Salva in classifica');
          var form = h('form', { class: 'save-score' },
            h('div', null, h('label', { for: 'sc-name', class: 'small muted' }, 'Nome per la classifica'), nameInput), saveBtn);
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = nameInput.value.trim().slice(0, 20) || 'Anonimo';
            var list = state.scores[ID] || [];
            list.push({ name: name, score: score, total: total, pct: pct, time: sec, perf: P.perf, date: new Date().toISOString() });
            list = list.filter(function (s) { return typeof s.perf === 'number'; });
            list.sort(function (a, b) { return b.perf - a.perf || a.time - b.time; });
            state.scores[ID] = list.slice(0, 10);
            state.lastName = name;
            I.save();
            saveBtn.disabled = true; nameInput.disabled = true;
            saveBtn.textContent = 'Salvato ✅';
            lbSlot.replaceChildren(leaderboardNode());
            I.toast('Punteggio salvato!');
          });

          var review = h('details', { class: 'card', style: 'margin-top:16px' },
            h('summary', null, 'Rivedi tutte le risposte'),
            h('ol', { class: 'review' }, log.map(function (L, n) {
              return h('li', { class: L.r.ok ? 'is-ok' : 'is-bad' },
                h('strong', null, (n + 1) + '. ' + (L.r.ok ? '✓ ' : '✗ ') + L.q.prompt),
                L.q.context ? h('div', { class: 'muted' }, L.q.context) : null,
                L.r.ok ? null : h('div', null, 'La tua risposta: ' + L.r.user),
                h('div', null, 'Corretta: ' + L.r.correct));
            })));

          box.replaceChildren(
            h('div', { class: 'card score-card' },
              h('p', { class: 'card__meta' }, 'Risultato finale'),
              h('div', { class: 'score-big', 'aria-label': 'Punteggio ' + score + ' su ' + total }, score + '/' + total),
              h('p', { style: 'font-size:var(--fs-xl);font-weight:700;margin:12px 0 4px' }, msg),
              h('div', { class: 'row', style: 'justify-content:center;margin:12px 0' },
                h('span', { class: 'chip' }, '⏱ Tempo: ' + fmtTime(sec)),
                h('span', { class: 'chip' }, 'Precisione: ' + P.acc + '%'),
                h('span', { class: 'chip' }, 'Velocità: ' + P.speed + '%'),
                h('span', { class: 'chip chip--accent' }, 'Realizzazione: ' + String(P.perf).replace('.', ',') + '%')),
              form,
              h('div', { class: 'row', style: 'justify-content:center;margin-top:20px' },
                h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { run(makeQuestions()); } }, '🔀 Rifai con nuove domande'),
                h('button', { type: 'button', class: 'btn', onclick: function () { intro(); } }, 'Torna all’inizio'))),
            lbSlot, review);
          window.scrollTo(0, 0);
        }

        renderQ();
      }

      intro();
      return box;
    }

    /* ------------------------------------------------------------
       5. MINI-GIOCO: MEMORY parola ↔ traduzione
       ------------------------------------------------------------ */
    function buildGame() {
      var box = h('div');
      var timer = null;

      function newGame() {
        clearInterval(timer);
        var pairs = shuffle(G.filter(function (g) { return g.it.length <= 32; })).slice(0, 6);
        var cards = [];
        pairs.forEach(function (g) {
          cards.push({ pid: g.id, label: g.term, side: 'term' }, { pid: g.id, label: g.it, side: 'it' });
        });
        shuffle(cards);
        var first = null, locked = false, moves = 0, matched = 0, seconds = 0, started = false;
        var movesEl = h('strong', null, '0');
        var timeEl = h('strong', null, '0s');
        var status = h('p', { class: 'small', role: 'status', 'aria-live': 'polite', style: 'margin:12px 0 0;min-height:1.5em' });
        var best = state.game[ID];

        var btns = cards.map(function (c) {
          var b = h('button', { type: 'button', class: 'mem-card', 'aria-label': 'Carta coperta' }, h('span', { class: 'q', 'aria-hidden': 'true' }, '?'));
          b.addEventListener('click', function () { flip(c, b); });
          c.btn = b;
          return b;
        });
        function show(c) { c.open = true; c.btn.classList.add('is-open'); c.btn.textContent = c.label; c.btn.setAttribute('aria-label', (c.side === 'term' ? 'Parola: ' : 'Traduzione: ') + c.label); }
        function hide(c) { c.open = false; c.btn.classList.remove('is-open'); c.btn.replaceChildren(h('span', { class: 'q', 'aria-hidden': 'true' }, '?')); c.btn.setAttribute('aria-label', 'Carta coperta'); }

        function flip(c, b) {
          if (locked || c.open || c.done) return;
          if (!started) { started = true; timer = setInterval(function () { seconds++; timeEl.textContent = seconds + 's'; }, 1000); }
          show(c);
          if (!first) { first = c; return; }
          moves++; movesEl.textContent = String(moves);
          if (first.pid === c.pid && first.side !== c.side) {
            first.done = c.done = true;
            first.btn.classList.add('is-matched'); c.btn.classList.add('is-matched');
            first.btn.disabled = c.btn.disabled = true;
            var g = byId[c.pid];
            status.textContent = '✓ ' + g.term + ' = ' + g.it;
            first = null; matched++;
            if (matched === pairs.length) win();
          } else {
            locked = true;
            var a = first; first = null;
            setTimeout(function () { hide(a); hide(c); locked = false; }, 900);
          }
        }
        function win() {
          clearInterval(timer);
          var isBest = !best || moves < best.moves || (moves === best.moves && seconds < best.time);
          if (isBest) { state.game[ID] = { moves: moves, time: seconds }; I.save(); }
          status.textContent = '🎉 Bravo! Hai finito in ' + moves + ' mosse e ' + seconds + ' secondi.' + (isBest ? ' Nuovo record!' : '');
        }

        box.replaceChildren(
          h('h2', null, 'Memory delle parole'),
          h('p', { class: 'muted' }, 'Gira due carte alla volta e trova le coppie parola inglese ↔ traduzione italiana.'),
          h('div', { class: 'memory-top' },
            h('span', null, 'Mosse: ', movesEl, ' · Tempo: ', timeEl),
            h('span', { class: 'small muted' }, best ? 'Record: ' + best.moves + ' mosse, ' + best.time + 's' : 'Nessun record ancora'),
            h('button', { type: 'button', class: 'btn btn--sm', onclick: newGame }, '🔄 Nuova partita')),
          h('div', { class: 'memory-grid' }, btns),
          status);
      }

      newGame();
      return box;
    }

    /* ------------------------------------------------------------ */
    setTab(location.hash.slice(1) || 'articolo');
  }
})();
