/* Gridlet: playtest.js. Dono: orquestrador. So age com ?playtest=1 na URL; sem ele nao faz nada.
 *
 * 1. Ponte de playtest: window.__GRIDLET_PLAYTEST__.snapshot() devolve o estado do jogo em JSON (dia, fase,
 *    orcamento, strikes, carros, pior cruzamento...). Um agente que joga pelo navegador le os fatos daqui em vez de
 *    adivinhar por screenshot. set(id, valor) e tuning() mexem nos botoes do painel pelo mesmo caminho.
 * 2. Painel Tune: botao no meio do topo (o canto de baixo e do botao Road) que abre controles deslizantes para as chaves de tuning.json. O valor vem sempre de
 *    CRZ.CFG (config.js continua a unica fonte); o painel so muda CRZ.CFG nesta aba, ao vivo. "Copy link" gera a URL
 *    com ?cfg= (main.js aplica antes do jogo comecar) para reproduzir o ajuste ou passar para outra pessoa.
 * Ideia adaptada do conceito de ponte de playtest e arquivo de tuning do OhMyGame (Apache-2.0); nenhum codigo copiado.
 * Texto na tela em ingles (regra do jogo). */
(function (root) {
  'use strict';
  var CRZ = (root.CRZ = root.CRZ || {});
  var PARAM = 'playtest';
  var GLOBAL = '__GRIDLET_PLAYTEST__';

  function on() {
    try { return new URLSearchParams(root.location.search).get(PARAM) === '1'; } catch (e) { return false; }
  }
  if (!on() || typeof document === 'undefined') { return; }

  var items = [];          // de tuning.json: { id, label, min, max, step }
  var base = {};           // valor de config.js/difficulty.js de cada chave do painel (Reset volta a ele)
  // carregado antes de main.js: guarda os numeros de CFG antes de o ?cfg= ser aplicado
  var orig = {};
  (function () { var C = CRZ.CFG || {}; for (var k in C) { if (typeof C[k] === 'number') { orig[k] = C[k]; } } })();
  var panel = null, rows = {};

  function round(v, step) {
    var d = String(step).indexOf('.') >= 0 ? String(step).split('.')[1].length : 0;
    return +(+v).toFixed(d);
  }
  function cfg() { return CRZ.CFG || {}; }
  function show(v) { return typeof v === 'number' ? String(+v.toFixed(2)) : String(v); }
  function itemOf(id) { for (var i = 0; i < items.length; i++) { if (items[i].id === id) { return items[i]; } } return null; }

  // ---------- snapshot ----------
  function snapshot() {
    var app = CRZ.app || {}, g = app.game, s = g && g.state, w = g && g.world, C = cfg();
    if (!s) { return { ready: false }; }
    var nodes = (w && w.nodes) || {}, ids = Object.keys(nodes), tools = {}, locked = [], worst = null;
    for (var i = 0; i < ids.length; i++) {
      var n = nodes[ids[i]];
      if (!n) { continue; }
      if (n.tool) { tools[n.tool] = (tools[n.tool] || 0) + 1; }
      if (n.locked) { locked.push(+ids[i]); }
      if ((n.stress || 0) > 0 && (!worst || n.stress > worst.stress)) {
        worst = { id: +ids[i], stress: round(n.stress, 0.01), wait: w.waitOf ? round(w.waitOf(ids[i]), 0.1) : null,
                  lockClock: w.lockClock ? round(w.lockClock(ids[i]), 0.01) : null };
      }
    }
    var sum = s.summary;
    return {
      ready: true,
      day: s.day, maxDays: s.maxDays, chapter: s.chapter, phase: s.phase, mode: s.mode,
      difficulty: C.difficultyName || null, iron: !!s.iron,
      budget: s.budget, strikes: s.strikes, maxStrikes: C.maxStrikes,
      speed: s.speed, paused: !!s.paused, dayTime: round(s.dayTime || 0, 0.1), dayLen: s.dayLen,
      die: { state: s.dieState, face: s.die ? { id: s.die.id, value: s.die.value } : null },
      hand: s.hand ? { light: s.lightHand || 0, stop: s.hand.stop, yield: s.hand.yield, upgrade: s.hand.upgrade } : null,
      map: { nodes: ids.length, edges: w ? Object.keys(w.edges || {}).length : 0, cars: w && w.cars ? w.cars.length : 0,
             tools: tools, locked: locked, worst: worst },
      delivered: s.totalDelivered, score: s.totalScore,
      summary: sum ? { delivered: sum.delivered, spawned: sum.spawned, score: sum.score, failed: !!sum.failed, gridlocks: sum.gridlocks,
                      peak: sum.peak, avgWait: sum.avgWait, close: !!sum.close } : null,
      final: s.final ? { win: !!s.final.win } : null,
      tuning: changed()
    };
  }

  // ---------- tuning ----------
  function changed() {
    var out = {}, C = cfg();
    for (var i = 0; i < items.length; i++) {
      var id = items[i].id;
      if (C[id] !== base[id]) { out[id] = C[id]; }
    }
    return out;
  }
  // exact: o valor entra como veio (Reset devolve o do jogo, que a dificuldade pode deixar fora do passo, ex.: 27,5)
  function set(id, v, exact) {
    var it = itemOf(id);
    if (!it) { return false; }
    v = +v;
    if (!isFinite(v)) { return false; }
    if (!exact) { v = round(Math.min(it.max, Math.max(it.min, v)), it.step); }
    CRZ.CFG[id] = v;
    var r = rows[id];
    if (r) { r.input.value = v; r.out.textContent = show(v); r.row.classList.toggle('pt-changed', v !== base[id]); }
    return v;
  }
  function linkFor() {
    var u = new URL(root.location.href), ch = changed();
    u.searchParams.set(PARAM, '1');
    if (Object.keys(ch).length) { u.searchParams.set('cfg', JSON.stringify(ch)); } else { u.searchParams.delete('cfg'); }
    return u.toString();
  }

  // ---------- painel ----------
  function css() {
    var st = document.createElement('style');
    st.textContent =
      '#pt-btn{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 8px);z-index:1000;font:600 12px system-ui,sans-serif;padding:6px 12px;' +
      'border-radius:8px;border:0;background:#1d2430;color:#fff;opacity:.85}' +
      '#pt-panel{position:fixed;left:0;right:0;bottom:0;z-index:1001;max-height:62vh;overflow:auto;background:#fff;' +
      'color:#1d2430;font:13px system-ui,sans-serif;box-shadow:0 -4px 16px rgba(0,0,0,.25);border-radius:12px 12px 0 0;padding:10px 14px 14px}' +
      '#pt-panel h3{margin:2px 0 8px;font-size:15px}' +
      '#pt-panel .pt-row{padding:6px 0;border-bottom:1px solid #eee}' +
      '#pt-panel .pt-row label{display:flex;justify-content:space-between;gap:8px}' +
      '#pt-panel .pt-row output{font-variant-numeric:tabular-nums;font-weight:600}' +
      '#pt-panel .pt-changed output{color:#d9261c}' +
      '#pt-panel input[type=range]{width:100%;margin:6px 0 0}' +
      '#pt-panel .pt-bar{display:flex;gap:8px;margin-top:10px}' +
      '#pt-panel .pt-bar button{flex:1;padding:9px 6px;border-radius:8px;border:1px solid #ccd;background:#f4f5f8;font:600 13px system-ui,sans-serif;color:#1d2430}' +
      '#pt-panel .pt-note{color:#667;font-size:12px;margin-top:8px;word-break:break-all}';
    document.head.appendChild(st);
  }
  function build() {
    css();
    var btn = document.createElement('button');
    btn.id = 'pt-btn'; btn.type = 'button'; btn.textContent = 'Tune';
    document.body.appendChild(btn);

    panel = document.createElement('div');
    panel.id = 'pt-panel'; panel.hidden = true;
    var h = document.createElement('h3'); h.textContent = 'Tune (this tab only)';
    panel.appendChild(h);
    items.forEach(function (it) {
      var row = document.createElement('div'); row.className = 'pt-row';
      var lab = document.createElement('label');
      var name = document.createElement('span'); name.textContent = it.label;
      var out = document.createElement('output'); out.textContent = show(cfg()[it.id]);
      lab.appendChild(name); lab.appendChild(out);
      var input = document.createElement('input');
      input.type = 'range'; input.min = it.min; input.max = it.max; input.step = it.step; input.value = cfg()[it.id];
      input.setAttribute('aria-label', it.label);
      input.addEventListener('input', function () { set(it.id, input.value); });
      row.appendChild(lab); row.appendChild(input);
      panel.appendChild(row);
      rows[it.id] = { row: row, input: input, out: out };
      row.classList.toggle('pt-changed', cfg()[it.id] !== base[it.id]);
    });
    var bar = document.createElement('div'); bar.className = 'pt-bar';
    var note = document.createElement('div'); note.className = 'pt-note';
    function button(text, fn) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = text;
      b.addEventListener('click', fn); bar.appendChild(b); return b;
    }
    button('Reset', function () { items.forEach(function (it) { set(it.id, base[it.id], true); }); note.textContent = 'Back to the game values.'; });
    button('Copy link', function () {
      var link = linkFor();
      var done = function () { note.textContent = 'Copied: ' + link; };
      var fail = function () { note.textContent = link; };
      try { root.navigator.clipboard.writeText(link).then(done, fail); } catch (e) { fail(); }
    });
    button('Close', function () { panel.hidden = true; btn.hidden = false; });
    panel.appendChild(bar); panel.appendChild(note);
    document.body.appendChild(panel);
    // o toque no painel nao chega ao mapa por baixo
    ['pointerdown', 'touchstart', 'mousedown', 'wheel'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
    btn.addEventListener('click', function () { panel.hidden = false; btn.hidden = true; });
  }

  function load(list) {
    var C = cfg();
    items = (Array.isArray(list) ? list : []).filter(function (it) {
      return it && typeof it.id === 'string' && typeof C[it.id] === 'number' &&
        isFinite(it.min) && isFinite(it.max) && it.max > it.min && it.step > 0;
    });
    // base = o valor do jogo; um ?cfg= ja aplicado conta como mudanca (o link copiado o mantem)
    items.forEach(function (it) { base[it.id] = Object.prototype.hasOwnProperty.call(orig, it.id) ? orig[it.id] : C[it.id]; });
    build();
  }

  root[GLOBAL] = {
    snapshot: snapshot,
    set: function (id, v) { return set(id, v); },
    reset: function () { items.forEach(function (it) { set(it.id, base[it.id], true); }); return true; },
    tuning: function () { return items.map(function (it) { return { id: it.id, label: it.label, value: cfg()[it.id], min: it.min, max: it.max, step: it.step }; }); },
    link: linkFor
  };

  function start() {
    // tuning.json vai sempre a rede (sw.js o deixa passar), para nao ficar preso numa VERSION velha
    root.fetch('tuning.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (j) { load(j && j.items); }, function () { load([]); });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})(typeof window !== 'undefined' ? window : globalThis);
