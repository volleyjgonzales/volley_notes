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

  // ---------- tabs ----------
  // Each tab is a <section class="tab-panel" data-tab="..."> with its own group of links in the section list.
  // The address keeps the reader's place: "#tab-<id>" for a tab, or the id of a heading inside one.
  var panels = $$('.tab-panel'), tabButtons = $$('.tabs .tab'), current = null, scrollAt = {};
  var links = [], heads = [];
  function tabOf(el) { var p = el && el.closest && el.closest('.tab-panel'); return p ? p.dataset.tab : null; }
  function showTab(tab, keepScroll) {
    if (!tab || tab === current) return false;
    if (current) scrollAt[current] = window.scrollY;
    current = tab;
    panels.forEach(function (p) { p.classList.toggle('is-active', p.dataset.tab === tab); });
    $$('.toc-group').forEach(function (g) { g.classList.toggle('is-active', g.dataset.tab === tab); });
    tabButtons.forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      // on a narrow screen the tab bar scrolls sideways: keep the chosen tab in view
      if (on && b.parentNode.scrollWidth > b.parentNode.clientWidth) {
        b.parentNode.scrollLeft = b.offsetLeft - b.parentNode.offsetLeft - 8;
      }
    });
    links = $$('#toc .toc-group.is-active a');
    heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    try { localStorage.setItem('nav-tab', tab); } catch (e) { /* no storage */ }
    if (!keepScroll) {
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, scrollAt[tab] || 0);
      root.style.scrollBehavior = '';
    }
    // the figures size themselves to their column; tell them it is on screen now
    window.dispatchEvent(new Event('resize'));
    spy();
    return true;
  }
  function tabForHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return null;
    if (id.indexOf('tab-') === 0 && document.getElementById(id)) return { tab: id.slice(4), el: null };
    var el = document.getElementById(id), tab = tabOf(el);
    return tab ? { tab: tab, el: el } : null;
  }
  tabButtons.forEach(function (b, i) {
    b.addEventListener('click', function () {
      if (showTab(b.dataset.tab)) history.replaceState(null, '', '#tab-' + b.dataset.tab);
    });
    b.addEventListener('keydown', function (ev) {
      var step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      var next = tabButtons[(i + step + tabButtons.length) % tabButtons.length];
      next.focus();
      next.click();
    });
  });

  // ---------- section list ----------
  var ticking = false, toc = $('#toc');
  // Keep the active entry visible by moving the list itself. scrollIntoView here would also act on the page and
  // stop a smooth scroll that is still on its way to a section.
  function showInToc(a) {
    var r = a.getBoundingClientRect(), box = toc.getBoundingClientRect();
    if (r.top < box.top + 8) toc.scrollTop -= box.top + 8 - r.top;
    else if (r.bottom > box.bottom - 8) toc.scrollTop += r.bottom - box.bottom + 8;
  }
  function spy() {
    ticking = false;
    var active = 0;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i] && heads[i].getBoundingClientRect().top <= 110) active = i;
    }
    links.forEach(function (a, i) {
      var on = i === active;
      if (on && !a.classList.contains('active')) showInToc(a);
      a.classList.toggle('active', on);
    });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } },
    { passive: true });
  // The tabs are switched on only once the figures have been drawn, so that every figure is laid out at its
  // real width. This script and the figures' script have both run by the time DOMContentLoaded fires.
  function startTabs() {
    var want = tabForHash(), saved = null;
    try { saved = localStorage.getItem('nav-tab'); } catch (e) { /* no storage */ }
    var first = (want && want.tab) || (panels.some(function (p) { return p.dataset.tab === saved; }) && saved)
      || (panels[0] && panels[0].dataset.tab);
    root.classList.add('tabs-on');
    showTab(first, true);
    if (want && want.el) { root.style.scrollBehavior = 'auto'; want.el.scrollIntoView(); root.style.scrollBehavior = ''; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startTabs);
  else startTabs();
  window.addEventListener('hashchange', function () {
    var want = tabForHash();
    if (!want) return;
    showTab(want.tab, !!want.el);
    if (want.el) { root.style.scrollBehavior = 'auto'; want.el.scrollIntoView(); root.style.scrollBehavior = ''; }
  });
  $('#nav-toggle').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
  $('#toc').addEventListener('click', function (ev) {
    if (ev.target.closest('a')) document.body.classList.remove('nav-open');
  });

  // ---------- links inside the page ----------
  // A smooth scroll can stop short of its target if the page changes height on the way. Once the page has stopped
  // moving, check where the target ended up and correct it. Any input from the reader cancels the check.
  var settle = null;
  function alignTo(el) {
    var pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    var off = el.getBoundingClientRect().top - pad;
    var atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    if (Math.abs(off) < 4 || (off > 0 && atEnd)) return;
    root.style.scrollBehavior = 'auto';
    window.scrollBy(0, off);
    root.style.scrollBehavior = '';
  }
  function settleOn(el) {
    var mine = settle = {}, last = window.scrollY, still = 0;
    (function watch() {
      if (settle !== mine) return;
      if (window.scrollY === last) still++; else { still = 0; last = window.scrollY; }
      if (still < 6) { setTimeout(watch, 50); return; }
      settle = null;
      alignTo(el);
    })();
  }
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (type) {
    window.addEventListener(type, function () { settle = null; }, { passive: true, capture: true });
  });
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="#"]');
    var id = a && decodeURIComponent(a.getAttribute('href').slice(1));
    var el = id && document.getElementById(id);
    if (!el) return;
    // A link into another tab: show that tab and jump there at once. A smooth scroll across a page that has
    // just changed height starts late, and the correction below would then add to it.
    var tab = id.indexOf('tab-') === 0 ? id.slice(4) : tabOf(el);
    if (tab && tab !== current) {
      ev.preventDefault();
      showTab(tab, true);
      root.style.scrollBehavior = 'auto';
      el.scrollIntoView();
      root.style.scrollBehavior = '';
      history.pushState(null, '', '#' + id);
    }
    settleOn(el);
  }, true);
  // a link that opens the page at a section: the figures are drawn after the browser has jumped there
  window.addEventListener('load', function () {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && (!nav || nav.type === 'navigate')) settleOn(el);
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
