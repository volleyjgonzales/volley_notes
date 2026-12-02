// Page behaviour: theme, section list, symbol lookup and hover cards.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;

  // ---------- theme ----------
  try { var saved = localStorage.getItem('nav-theme'); if (saved) root.dataset.theme = saved; } catch (e) { /* no storage */ }
  $('#theme-toggle').addEventListener('click', function () {
    var dark = root.dataset.theme ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('nav-theme', root.dataset.theme); } catch (e) { /* no storage */ }
  });

  // ---------- section list ----------
  var links = $$('#toc a');
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var ticking = false;
  function spy() {
    ticking = false;
    var active = 0;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i] && heads[i].getBoundingClientRect().top <= 110) active = i;
    }
    links.forEach(function (a, i) {
      var on = i === active;
      if (on && !a.classList.contains('active')) a.scrollIntoView({ block: 'nearest' });
      a.classList.toggle('active', on);
    });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } },
    { passive: true });
  spy();
  $('#nav-toggle').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
  $('#toc').addEventListener('click', function (ev) {
    if (ev.target.closest('a')) document.body.classList.remove('nav-open');
  });

  // ---------- symbol lookup ----------
  var gloss = $('#glossary'), search = $('#g-search'), entries = $$('.g-entry', gloss);
  function setGloss(open) {
    gloss.hidden = !open;
    document.body.classList.toggle('gloss-open', open);
  }
  function filter() {
    var q = search.value.trim().toLowerCase(), shown = 0;
    entries.forEach(function (e) {
      var hit = !q || e.dataset.search.indexOf(q) !== -1;
      e.hidden = !hit;
      if (hit) shown++;
    });
    $$('.g-group', gloss).forEach(function (g) { g.hidden = !$('.g-entry:not([hidden])', g); });
    $('#g-empty').hidden = shown > 0;
  }
  function openEntry(id) {
    search.value = '';
    filter();
    setGloss(true);
    var e = document.getElementById('g-' + id);
    if (!e) return;
    e.scrollIntoView({ block: 'center' });
    e.classList.add('flash');
    setTimeout(function () { e.classList.remove('flash'); }, 1600);
  }
  search.addEventListener('input', filter);
  $('#gloss-toggle').addEventListener('click', function () { setGloss(gloss.hidden); });
  $('#gloss-close').addEventListener('click', function () { setGloss(false); });
  document.addEventListener('keydown', function (ev) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
    if (ev.key === 'Escape') { setGloss(false); hide(); document.body.classList.remove('nav-open'); return; }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'g') { setGloss(gloss.hidden); }
    if (ev.key === '/') { ev.preventDefault(); setGloss(true); search.focus(); }
  });

  // ---------- hover cards ----------
  var pop = $('#pop'), showTimer = null, hideTimer = null, owner = null;
  function idsOf(el) {
    if (el.classList.contains('chip')) return [el.dataset.sym];
    return (el.dataset.syms || '').split(',').filter(Boolean);
  }
  function show(el) {
    var ids = idsOf(el);
    if (!ids.length) return;
    owner = el;
    pop.innerHTML = '';
    ids.slice(0, 6).forEach(function (id) {
      var src = document.getElementById('g-' + id);
      if (!src) return;
      var n = src.cloneNode(true);
      n.removeAttribute('id');
      n.classList.remove('flash');
      n.hidden = false;
      pop.appendChild(n);
    });
    if (ids.length > 6) {
      var more = document.createElement('div');
      more.className = 'more';
      more.textContent = 'and ' + (ids.length - 6) + ' more. Click to open the list.';
      pop.appendChild(more);
    }
    pop.hidden = false;
    var r = el.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8)) + window.scrollX;
    var top = r.bottom + 8;
    if (top + ph > window.innerHeight - 8 && r.top - ph - 8 > 0) top = r.top - ph - 8;
    pop.style.left = left + 'px';
    pop.style.top = (top + window.scrollY) + 'px';
  }
  function hide() { pop.hidden = true; owner = null; }
  function target(ev) { return ev.target.closest && ev.target.closest('.mi[data-syms], .chip'); }
  document.addEventListener('mouseover', function (ev) {
    var el = target(ev);
    if (el) {
      clearTimeout(hideTimer);
      if (el !== owner) { clearTimeout(showTimer); showTimer = setTimeout(function () { show(el); }, 140); }
    } else if (ev.target.closest && ev.target.closest('#pop')) {
      clearTimeout(hideTimer);
    }
  });
  document.addEventListener('mouseout', function (ev) {
    if (target(ev) || (ev.target.closest && ev.target.closest('#pop'))) {
      clearTimeout(showTimer);
      hideTimer = setTimeout(hide, 220);
    }
  });
  document.addEventListener('focusin', function (ev) { var el = target(ev); if (el) show(el); });
  document.addEventListener('focusout', function (ev) { if (target(ev)) hideTimer = setTimeout(hide, 220); });
  document.addEventListener('click', function (ev) {
    var el = target(ev);
    if (el) { var ids = idsOf(el); hide(); openEntry(ids[0]); return; }
    if (!ev.target.closest('#pop')) hide();
  });
})();
