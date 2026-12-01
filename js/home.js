/* Inglese 4T — home page */
(function () {
  'use strict';
  var I = window.I4T, h = I.h;

  var cards = I.$('#cards');
  var wod = I.$('#wod');

  function articleCard(a) {
    var total = a.glossary.length;
    var seen = I.store.seenCount(a.id);
    var best = I.store.bestScore(a.id);
    var pct = total ? Math.round((seen / total) * 100) : 0;
    return h('a', { class: 'card card--link', href: 'article.html?a=' + encodeURIComponent(a.id) },
      h('span', { class: 'card__icon', 'aria-hidden': 'true' }, a.icon || '📰'),
      h('span', { class: 'card__meta' }, a.source + ' · ' + a.date),
      h('h3', { class: 'card__title' }, a.shortTitle || a.title),
      h('p', { class: 'muted', style: 'margin:0' }, a.description),
      h('div', { class: 'row' },
        h('span', { class: 'chip' }, total + ' parole'),
        best ? h('span', { class: 'chip chip--accent' }, 'Miglior test: ' + String(best.perf).replace('.', ',') + '%') : null
      ),
      h('div', null,
        h('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(seen), 'aria-label': 'Parole viste' },
          h('span', { style: 'width:' + pct + '%' })),
        h('p', { class: 'small muted', style: 'margin:6px 0 0' }, 'Parole viste: ' + seen + ' su ' + total)
      )
    );
  }

  function wordOfTheDay(articles) {
    var all = [];
    articles.forEach(function (a) { a.glossary.forEach(function (g) { all.push({ a: a, g: g }); }); });
    if (!all.length) return;
    var d = new Date();
    var day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
    var pick = all[day % all.length];
    var g = pick.g;
    wod.replaceChildren(
      h('p', { class: 'card__meta' }, '✨ Parola del giorno'),
      h('p', { class: 'wod__word' }, g.term),
      h('p', { class: 'ipa', style: 'margin-bottom:8px' }, g.ipa),
      h('p', { style: 'margin:0 0 8px' }, g.meaning),
      h('p', { style: 'font-weight:700;margin:0 0 12px' }, g.it),
      h('div', { class: 'row' },
        I.audioButtons(g.speak || g.term, { label: 'Ascolta ' + g.term }),
        h('a', { class: 'btn btn--sm', href: 'article.html?a=' + encodeURIComponent(pick.a.id) + '#glossario' }, 'Vai al glossario')
      )
    );
    wod.hidden = false;
  }

  I.fetchJSON('articles/index.json')
    .then(function (idx) {
      return Promise.all(idx.articles.map(function (id) { return I.fetchJSON('articles/' + id + '/article.json'); }));
    })
    .then(function (articles) {
      cards.replaceChildren.apply(cards, articles.map(articleCard).concat([
        h('div', { class: 'card card--soon' }, h('div', null, h('div', { class: 'card__icon', 'aria-hidden': 'true' }, '➕'), h('p', { class: 'small', style: 'margin:8px 0 0' }, 'Altri articoli in arrivo')))
      ]));
      wordOfTheDay(articles);
    })
    .catch(function () {
      cards.replaceChildren(h('div', { class: 'card empty' },
        h('p', null, 'Non riesco a caricare gli articoli.'),
        h('p', { class: 'small' }, 'Se hai aperto il file direttamente dal computer, avvia un piccolo server (vedi README) oppure usa il sito su GitHub Pages.')));
    });
})();
