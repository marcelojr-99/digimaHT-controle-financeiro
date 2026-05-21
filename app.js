'use strict';

// ── i18n ─────────────────────────────────────────────────
const LANG_KEY = 'dgm_lang';
const CUR_KEY  = 'dgm_cur';
let currentLang     = localStorage.getItem(LANG_KEY) || 'pt-BR';
let currentCurrency = localStorage.getItem(CUR_KEY)  || 'BRL';

function t(key, ...args) {
  const dict = TRANSLATIONS[currentLang] || TRANSLATIONS['pt-BR'];
  let val = dict[key];
  if (val === undefined) val = (TRANSLATIONS['pt-BR'])[key] ?? key;
  if (args.length && typeof val === 'string') {
    args.forEach((a, i) => { val = val.replace(`{${i}}`, a); });
  }
  return val;
}

function cur(v) {
  const d = TRANSLATIONS[currentLang] || TRANSLATIONS['pt-BR'];
  return new Intl.NumberFormat(d.locale, { style: 'currency', currency: currentCurrency }).format(v || 0);
}

function months() { return t('months'); }
function monthsShort() { return t('monthsShort'); }

const CHART_COLORS = ['#FFD700','#4CAF50','#F44336','#2196F3','#FF9800','#9C27B0','#00BCD4','#E91E63','#8BC34A','#FF5722'];

function setLang(lang) {
  currentLang = lang;
  localStorage.setItem(LANG_KEY, lang);
  document.getElementById('lang-select').value = lang;
  updateStaticTexts();
  render();
}

function setCurrency(cur) {
  currentCurrency = cur;
  localStorage.setItem(CUR_KEY, cur);
  document.getElementById('cur-select').value = cur;
  render();
}

function updateStaticTexts() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  const banner = document.getElementById('install-banner-text');
  if (banner) banner.textContent = t('misc.banner');
  const ibBtn = document.getElementById('ib-install');
  if (ibBtn) ibBtn.textContent = t('misc.install');
}

// ── Storage ──────────────────────────────────────────────
const K  = { rec:'dgm_receitas', fix:'dgm_fixas', var:'dgm_variaveis', met:'dgm_metas' };
const KC = { rec:'dgm_cats_rec', fix:'dgm_cats_fix', var:'dgm_cats_var' };
const db = {
  get: k => JSON.parse(localStorage.getItem(k) || '[]'),
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

// ── State ─────────────────────────────────────────────────
const S = {
  mes: new Date().getMonth() + 1,
  ano: new Date().getFullYear(),
  tab: 'dashboard',
  subDespesa: 'fixas',
  subMais: 'anual',
};

// ── Utilities ─────────────────────────────────────────────
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pct = (v, total) => total > 0 ? Math.min(100, Math.round((v / total) * 100)) : 0;

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ── Data Accessors ────────────────────────────────────────
const getR = (m, a) => db.get(K.rec).filter(x => x.m == m && x.a == a);
const getF = (m, a) => db.get(K.fix).filter(x => x.m == m && x.a == a);
const getV = (m, a) => db.get(K.var).filter(x => x.m == m && x.a == a);
const getM = ()     => db.get(K.met);
const sumR = (m, a) => getR(m, a).reduce((s, x) => s + x.v, 0);
const sumF = (m, a) => getF(m, a).reduce((s, x) => s + x.v, 0);
const sumV = (m, a) => getV(m, a).reduce((s, x) => s + x.v, 0);

// ── Custom categories ─────────────────────────────────────
function allCats(type) {
  return [...t(type + '.cats'), ...db.get(KC[type])];
}

function catOptions(type) {
  return allCats(type).map(c => `<option>${c}</option>`).join('') +
    `<option value="__nova__">${t('cat.nova')}</option>`;
}

function onCatChange(selId, wrapId) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  const isNova = document.getElementById(selId).value === '__nova__';
  wrap.style.display = isNova ? 'flex' : 'none';
  if (isNova) { const inp = wrap.querySelector('input'); if (inp) inp.focus(); }
}

function confirmNewCat(type, selId, wrapId) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  const inp = wrap.querySelector('input');
  const name = inp ? inp.value.trim() : '';
  if (!name) return toast(t('cat.empty'));
  const list = db.get(KC[type]);
  if (!list.includes(name)) { list.push(name); db.set(KC[type], list); }
  const sel = document.getElementById(selId);
  if (sel) { sel.innerHTML = catOptions(type); sel.value = name; }
  wrap.style.display = 'none';
  if (inp) inp.value = '';
  toast(t('cat.ok'));
}

// ── Navigation ────────────────────────────────────────────
function goTab(tab) {
  S.tab = tab;
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  document.querySelectorAll('[data-tab]').forEach(el =>
    el.classList.toggle('active', el.dataset.tab === tab)
  );
  render();
}

function prevMes() {
  if (S.mes === 1) { S.mes = 12; S.ano--; } else S.mes--;
  refreshPeriod(); render();
}
function nextMes() {
  if (S.mes === 12) { S.mes = 1; S.ano++; } else S.mes++;
  refreshPeriod(); render();
}
function refreshPeriod() {
  document.getElementById('period-display').textContent = `${months()[S.mes - 1]} ${S.ano}`;
}

// ── Render dispatcher ─────────────────────────────────────
function render() {
  ({ dashboard: renderDashboard, receitas: renderReceitas,
     despesas: renderDespesas, metas: renderMetas,
     graficos: renderGraficos, mais: renderMais, ajuda: renderAjuda }
  [S.tab] || renderDashboard)();
}

// ── Dashboard ─────────────────────────────────────────────
function renderDashboard() {
  const { mes: m, ano: a } = S;
  const rec = sumR(m, a), fix = sumF(m, a), varv = sumV(m, a);
  const desp = fix + varv, saldo = rec - desp;
  const eco = rec > 0 ? (saldo / rec) * 100 : 0;
  const pDesp = pct(desp, rec);

  document.getElementById('tab-dashboard').innerHTML = `
    <div class="summary-grid">
      <div class="card card-gold">
        <div class="card-title">${t('dash.receitas')}</div>
        <div class="card-value cv-ok">${cur(rec)}</div>
      </div>
      <div class="card card-gold">
        <div class="card-title">${t('dash.despesas')}</div>
        <div class="card-value cv-err">${cur(desp)}</div>
      </div>
      <div class="card card-gold">
        <div class="card-title">${t('dash.saldo')}</div>
        <div class="card-value ${saldo >= 0 ? 'cv-gold' : 'cv-err'}">${cur(saldo)}</div>
      </div>
      <div class="card card-gold">
        <div class="card-title">${t('dash.economia')}</div>
        <div class="card-value ${eco >= 20 ? 'cv-ok' : eco >= 10 ? 'cv-gold' : 'cv-err'}">${eco.toFixed(1)}%</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="card-title">${t('dash.orcamento')}</span>
        <span class="badge ${desp <= rec ? 'b-ok' : 'b-err'}">${desp <= rec ? t('dash.noLimite') : t('dash.acima')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--txt2);margin-bottom:5px">
        <span>${t('dash.gasto')}: ${cur(desp)}</span>
        <span>${pDesp}% ${t('dash.de')} ${cur(rec)}</span>
      </div>
      <div class="prog-wrap">
        <div class="prog-fill ${pDesp > 90 ? 'pf-err' : 'pf-gold'}" style="width:${pDesp}%"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="card-title">${t('dash.regra')}</span>
        <button class="btn btn-secondary btn-sm" onclick="goTab('mais');setTimeout(()=>showMais('regra'),80)">${t('dash.detalhes')}</button>
      </div>
      ${rule5030mini(rec, fix, varv, saldo)}
    </div>

    <div class="two-col">
      <div class="mini-card mini-card-err">
        <div class="mini-label">${t('dash.fixas')}</div>
        <div class="mini-value" style="color:var(--err)">${cur(fix)}</div>
      </div>
      <div class="mini-card mini-card-warn">
        <div class="mini-label">${t('dash.variaveis')}</div>
        <div class="mini-value" style="color:var(--warn)">${cur(varv)}</div>
      </div>
    </div>

    ${dashCats()}
    ${recentList()}
    ${footer()}
  `;
}

function recentList() {
  const { mes: m, ano: a } = S;
  const all = [
    ...getR(m, a).map(x => ({ ...x, tipo: 'rec' })),
    ...getF(m, a).map(x => ({ ...x, tipo: 'fix' })),
    ...getV(m, a).map(x => ({ ...x, tipo: 'var' })),
  ].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 6);

  if (!all.length) return `
    <div class="empty">
      <div class="empty-icon">📊</div>
      <div class="empty-text">${t('dash.nenhumaTrans')}<br>${t('dash.comece')}</div>
    </div>`;

  const tipoLabel = tipo =>
    tipo === 'rec' ? t('dash.tipoRec') : tipo === 'fix' ? t('dash.tipoFix') : t('dash.tipoVar');

  return `
    <div class="card">
      <div class="card-title" style="margin-bottom:10px">${t('dash.ultimasTrans')}</div>
      ${all.map(tx => `
        <div class="list-item">
          <div class="li-info">
            <div class="li-title">${tx.desc}</div>
            <div class="li-sub">${tx.cat} · ${tipoLabel(tx.tipo)}</div>
          </div>
          <div class="li-value ${tx.tipo !== 'rec' ? 'expense' : ''}">${tx.tipo === 'rec' ? '+' : '-'}${cur(tx.v)}</div>
        </div>`).join('')}
    </div>`;
}

// ── Receitas ──────────────────────────────────────────────
function renderReceitas() {
  const { mes: m, ano: a } = S;
  const lista = getR(m, a);
  const total = lista.reduce((s, x) => s + x.v, 0);

  document.getElementById('tab-receitas').innerHTML = `
    <div class="card card-gold" style="margin-bottom:14px;padding:12px">
      <div class="card-title">${t('rec.titulo')} — ${months()[m - 1]}</div>
      <div class="card-value cv-ok">${cur(total)}</div>
    </div>

    <button class="form-toggle" onclick="toggleForm('frm-rec')">${t('rec.nova')}</button>
    <div class="add-form" id="frm-rec">
      <div class="form-group">
        <label class="form-label">${t('rec.descLabel')}</label>
        <input class="form-control" id="r-desc" placeholder="${t('rec.descHint')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${t('rec.valorLabel')}</label>
          <input class="form-control" id="r-val" type="number" step="0.01" min="0" placeholder="0,00" />
        </div>
        <div class="form-group">
          <label class="form-label">${t('rec.catLabel')}</label>
          <select class="form-control" id="r-cat" onchange="onCatChange('r-cat','r-cat-new')">${catOptions('rec')}</select>
          <div id="r-cat-new" class="new-cat-wrap">
            <input class="form-control" placeholder="${t('cat.placeholder')}"
              onkeydown="if(event.key==='Enter')confirmNewCat('rec','r-cat','r-cat-new')" />
            <button class="btn btn-secondary btn-sm" onclick="confirmNewCat('rec','r-cat','r-cat-new')">${t('cat.salvar')}</button>
          </div>
        </div>
      </div>
      <button class="btn btn-primary" onclick="addReceita()">${t('rec.salvar')}</button>
    </div>

    <div class="sec-title">${t('rec.lista')} ${months()[m - 1]}</div>

    ${!lista.length
      ? `<div class="empty"><div class="empty-icon">💰</div><div class="empty-text">${t('rec.vazia')}<br>${t('rec.vaziaInfo')}</div></div>`
      : lista.map(r => `
        <div class="list-item">
          <div class="li-info">
            <div class="li-title">${r.desc}</div>
            <div class="li-sub">${r.cat}</div>
          </div>
          <div class="li-value">${cur(r.v)}</div>
          <div class="li-actions">
            <button class="btn btn-danger btn-sm" onclick="delItem('${K.rec}','${r.id}')">🗑</button>
          </div>
        </div>`).join('')}
    ${footer()}
  `;
}

function addReceita() {
  const desc = document.getElementById('r-desc').value.trim();
  const v = parseFloat(document.getElementById('r-val').value);
  const cat = document.getElementById('r-cat').value;
  if (!desc || !v || v <= 0) return toast(t('toast.required'));
  if (cat === '__nova__') return toast(t('cat.empty'));
  const lista = db.get(K.rec);
  lista.push({ id: uid(), m: S.mes, a: S.ano, desc, v, cat });
  db.set(K.rec, lista);
  toast(t('rec.ok'));
  toggleForm('frm-rec', false);
  renderReceitas();
}

// ── Despesas ──────────────────────────────────────────────
function renderDespesas() {
  document.getElementById('tab-despesas').innerHTML = `
    <div class="sub-tabs">
      <button class="sub-tab ${S.subDespesa === 'fixas' ? 'active' : ''}" data-sub="fixas" onclick="setSubDesp('fixas')">${t('sub.fixas')}</button>
      <button class="sub-tab ${S.subDespesa === 'variaveis' ? 'active' : ''}" data-sub="variaveis" onclick="setSubDesp('variaveis')">${t('sub.variaveis')}</button>
    </div>
    <div id="sub-desp"></div>
  `;
  renderSubDesp();
}

function setSubDesp(sub) {
  S.subDespesa = sub;
  document.querySelectorAll('[data-sub]').forEach(b =>
    b.classList.toggle('active', b.dataset.sub === sub)
  );
  renderSubDesp();
}

function renderSubDesp() {
  if (S.subDespesa === 'fixas') renderFixas();
  else renderVariaveis();
}

function renderFixas() {
  const { mes: m, ano: a } = S;
  const lista = getF(m, a);
  const total = lista.reduce((s, x) => s + x.v, 0);
  const pago  = lista.filter(x => x.pago).reduce((s, x) => s + x.v, 0);

  document.getElementById('sub-desp').innerHTML = `
    <div class="two-col">
      <div class="mini-card mini-card-err">
        <div class="mini-label">${t('fix.totalLabel')}</div>
        <div class="mini-value" style="color:var(--err)">${cur(total)}</div>
      </div>
      <div class="mini-card mini-card-warn">
        <div class="mini-label">${t('fix.pendLabel')}</div>
        <div class="mini-value" style="color:var(--warn)">${cur(total - pago)}</div>
      </div>
    </div>

    <button class="form-toggle" onclick="toggleForm('frm-fix')">${t('fix.nova')}</button>
    <div class="add-form" id="frm-fix">
      <div class="form-group">
        <label class="form-label">${t('rec.descLabel')}</label>
        <input class="form-control" id="f-desc" placeholder="${t('fix.descHint')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${t('rec.valorLabel')}</label>
          <input class="form-control" id="f-val" type="number" step="0.01" min="0" placeholder="0,00" />
        </div>
        <div class="form-group">
          <label class="form-label">${t('rec.catLabel')}</label>
          <select class="form-control" id="f-cat" onchange="onCatChange('f-cat','f-cat-new')">${catOptions('fix')}</select>
          <div id="f-cat-new" class="new-cat-wrap">
            <input class="form-control" placeholder="${t('cat.placeholder')}"
              onkeydown="if(event.key==='Enter')confirmNewCat('fix','f-cat','f-cat-new')" />
            <button class="btn btn-secondary btn-sm" onclick="confirmNewCat('fix','f-cat','f-cat-new')">${t('cat.salvar')}</button>
          </div>
        </div>
      </div>
      <div class="form-group" style="display:flex;align-items:center;gap:12px">
        <span class="form-label" style="margin:0">${t('fix.pagoLabel')}</span>
        <label class="toggle-wrap">
          <input type="checkbox" id="f-pago" />
          <span class="toggle-track"></span>
        </label>
      </div>
      <button class="btn btn-primary" onclick="addFixa()">${t('fix.salvar')}</button>
    </div>

    <div class="sec-title">${t('fix.lista')}</div>

    ${!lista.length
      ? `<div class="empty"><div class="empty-icon">🏠</div><div class="empty-text">${t('fix.vazia')}</div></div>`
      : lista.map(d => `
        <div class="list-item">
          <div class="li-info">
            <div class="li-title">${d.desc}</div>
            <div class="li-sub">${d.cat} · <span style="color:${d.pago ? 'var(--ok)' : 'var(--warn)'}">${d.pago ? t('fix.pago') : t('fix.pend')}</span></div>
          </div>
          <div class="li-value expense">${cur(d.v)}</div>
          <div class="li-actions">
            <label class="toggle-wrap" title="${d.pago ? t('fix.pend') : t('fix.pago')}">
              <input type="checkbox" ${d.pago ? 'checked' : ''} onchange="togglePago('${d.id}')" />
              <span class="toggle-track"></span>
            </label>
            <button class="btn btn-danger btn-sm" onclick="delItem('${K.fix}','${d.id}')">🗑</button>
          </div>
        </div>`).join('')}
    ${footer()}
  `;
}

function addFixa() {
  const desc = document.getElementById('f-desc').value.trim();
  const v = parseFloat(document.getElementById('f-val').value);
  const cat = document.getElementById('f-cat').value;
  const pago = document.getElementById('f-pago').checked;
  if (!desc || !v || v <= 0) return toast(t('toast.required'));
  if (cat === '__nova__') return toast(t('cat.empty'));
  const lista = db.get(K.fix);
  lista.push({ id: uid(), m: S.mes, a: S.ano, desc, v, cat, pago });
  db.set(K.fix, lista);
  toast(t('fix.ok'));
  toggleForm('frm-fix', false);
  renderFixas();
}

function togglePago(id) {
  const lista = db.get(K.fix);
  const item = lista.find(x => x.id === id);
  if (item) item.pago = !item.pago;
  db.set(K.fix, lista);
  renderFixas();
}

function renderVariaveis() {
  const { mes: m, ano: a } = S;
  const lista = getV(m, a);
  const total = lista.reduce((s, x) => s + x.v, 0);

  const grupos = {};
  lista.forEach(d => {
    if (!grupos[d.cat]) grupos[d.cat] = { total: 0, items: [] };
    grupos[d.cat].total += d.v;
    grupos[d.cat].items.push(d);
  });

  document.getElementById('sub-desp').innerHTML = `
    <div class="mini-card mini-card-warn" style="margin-bottom:12px;text-align:center;padding:12px">
      <div class="mini-label">${t('var.totalLabel')} — ${months()[m - 1]}</div>
      <div class="mini-value" style="color:var(--warn)">${cur(total)}</div>
    </div>

    <button class="form-toggle" onclick="toggleForm('frm-var')">${t('var.nova')}</button>
    <div class="add-form" id="frm-var">
      <div class="form-group">
        <label class="form-label">${t('rec.descLabel')}</label>
        <input class="form-control" id="v-desc" placeholder="${t('var.descHint')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${t('rec.valorLabel')}</label>
          <input class="form-control" id="v-val" type="number" step="0.01" min="0" placeholder="0,00" />
        </div>
        <div class="form-group">
          <label class="form-label">${t('rec.catLabel')}</label>
          <select class="form-control" id="v-cat" onchange="onCatChange('v-cat','v-cat-new')">${catOptions('var')}</select>
          <div id="v-cat-new" class="new-cat-wrap">
            <input class="form-control" placeholder="${t('cat.placeholder')}"
              onkeydown="if(event.key==='Enter')confirmNewCat('var','v-cat','v-cat-new')" />
            <button class="btn btn-secondary btn-sm" onclick="confirmNewCat('var','v-cat','v-cat-new')">${t('cat.salvar')}</button>
          </div>
        </div>
      </div>
      <button class="btn btn-primary" onclick="addVariavel()">${t('var.salvar')}</button>
    </div>

    <div class="sec-title">${t('var.catTit')}</div>

    ${!lista.length
      ? `<div class="empty"><div class="empty-icon">🛍</div><div class="empty-text">${t('var.vazia')}</div></div>`
      : Object.entries(grupos).map(([cat, g]) => `
        <div class="card" style="margin-bottom:10px">
          <div class="card-header" style="margin-bottom:8px">
            <span style="font-weight:700;font-size:14px">${cat}</span>
            <span class="badge b-warn">${cur(g.total)}</span>
          </div>
          ${g.items.map(d => `
            <div class="list-item" style="background:transparent;border-color:rgba(255,255,255,0.04)">
              <div class="li-info"><div class="li-title">${d.desc}</div></div>
              <div class="li-value expense">${cur(d.v)}</div>
              <div class="li-actions">
                <button class="btn btn-danger btn-sm" onclick="delItem('${K.var}','${d.id}')">🗑</button>
              </div>
            </div>`).join('')}
        </div>`).join('')}
    ${footer()}
  `;
}

function addVariavel() {
  const desc = document.getElementById('v-desc').value.trim();
  const v = parseFloat(document.getElementById('v-val').value);
  const cat = document.getElementById('v-cat').value;
  if (!desc || !v || v <= 0) return toast(t('toast.required'));
  if (cat === '__nova__') return toast(t('cat.empty'));
  const lista = db.get(K.var);
  lista.push({ id: uid(), m: S.mes, a: S.ano, desc, v, cat });
  db.set(K.var, lista);
  toast(t('var.ok'));
  toggleForm('frm-var', false);
  renderVariaveis();
}

// ── Metas ─────────────────────────────────────────────────
function renderMetas() {
  const metas = getM();
  const cats = t('met.cats');

  document.getElementById('tab-metas').innerHTML = `
    <button class="form-toggle" onclick="toggleForm('frm-met')">${t('met.nova')}</button>
    <div class="add-form" id="frm-met">
      <div class="form-group">
        <label class="form-label">${t('met.descLabel')}</label>
        <input class="form-control" id="m-desc" placeholder="${t('met.descHint')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${t('met.metaLabel')}</label>
          <input class="form-control" id="m-meta" type="number" step="0.01" min="0" placeholder="0,00" />
        </div>
        <div class="form-group">
          <label class="form-label">${t('met.atualLabel')}</label>
          <input class="form-control" id="m-atual" type="number" step="0.01" min="0" placeholder="0,00" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">${t('met.prazoLabel')}</label>
          <input class="form-control" id="m-prazo" type="month" />
        </div>
        <div class="form-group">
          <label class="form-label">${t('met.catLabel')}</label>
          <select class="form-control" id="m-cat">${cats.map(c => `<option>${c}</option>`).join('')}</select>
        </div>
      </div>
      <button class="btn btn-primary" onclick="addMeta()">${t('met.criar')}</button>
    </div>

    <div class="sec-title">${t('met.lista')}</div>

    ${!metas.length
      ? `<div class="empty"><div class="empty-icon">🎯</div><div class="empty-text">${t('met.vazia')}<br>${t('met.vaziaInfo')}</div></div>`
      : metas.map(mt => {
          const p = pct(mt.atual, mt.meta);
          const done = p >= 100;
          return `
            <div class="goal-card ${done ? 'completed' : ''}">
              <div class="goal-header">
                <div>
                  <div class="goal-name">${mt.desc}</div>
                  <div class="goal-sub">${mt.cat}${mt.prazo ? ' · ' + mt.prazo : ''}</div>
                </div>
                <span class="badge ${done ? 'b-ok' : 'b-gold'}">${p}%</span>
              </div>
              <div class="goal-amounts">
                <span>${cur(mt.atual)} ${t('met.acumulado')}</span>
                <span>${t('met.label')} ${cur(mt.meta)}</span>
              </div>
              <div class="prog-wrap" style="height:10px">
                <div class="prog-fill ${done ? 'pf-ok' : 'pf-gold'}" style="width:${p}%"></div>
              </div>
              <div style="font-size:12px;color:var(--txt3);margin-top:6px">
                ${done ? t('met.done') : t('met.falta', cur(Math.max(0, mt.meta - mt.atual)))}
              </div>
              <div class="goal-aporte">
                <input class="form-control" type="number" step="0.01" min="0"
                  id="ap-${mt.id}" placeholder="0,00" style="flex:1" />
                <button class="btn btn-secondary btn-sm" onclick="aportar('${mt.id}')">${t('met.aportar')}</button>
                <button class="btn btn-danger btn-sm" onclick="delItem('${K.met}','${mt.id}')">🗑</button>
              </div>
            </div>`;
        }).join('')}
    ${footer()}
  `;
}

function addMeta() {
  const desc = document.getElementById('m-desc').value.trim();
  const meta = parseFloat(document.getElementById('m-meta').value) || 0;
  const atual = parseFloat(document.getElementById('m-atual').value) || 0;
  const prazo = document.getElementById('m-prazo').value;
  const cat = document.getElementById('m-cat').value;
  if (!desc || meta <= 0) return toast(t('met.descObrig'));
  const lista = db.get(K.met);
  lista.push({ id: uid(), desc, meta, atual: Math.min(atual, meta), prazo, cat });
  db.set(K.met, lista);
  toast(t('met.criada'));
  toggleForm('frm-met', false);
  renderMetas();
}

function aportar(id) {
  const v = parseFloat(document.getElementById(`ap-${id}`).value);
  if (!v || v <= 0) return toast(t('toast.invalidVal'));
  const lista = db.get(K.met);
  const mt = lista.find(x => x.id === id);
  if (mt) mt.atual = Math.min(mt.meta, mt.atual + v);
  db.set(K.met, lista);
  toast(t('met.aportado'));
  renderMetas();
}

// ── Mais ──────────────────────────────────────────────────
function renderMais() {
  document.getElementById('tab-mais').innerHTML = `
    <div class="sub-tabs">
      <button class="sub-tab ${S.subMais === 'anual' ? 'active' : ''}" data-mais="anual" onclick="showMais('anual')">${t('sub.anual')}</button>
      <button class="sub-tab ${S.subMais === 'regra' ? 'active' : ''}" data-mais="regra" onclick="showMais('regra')">${t('sub.regra')}</button>
      <button class="sub-tab ${S.subMais === 'cats' ? 'active' : ''}" data-mais="cats" onclick="showMais('cats')">${t('sub.cats')}</button>
      <button class="sub-tab ${S.subMais === 'config' ? 'active' : ''}" data-mais="config" onclick="showMais('config')">${t('sub.config')}</button>
    </div>
    <div id="mais-body"></div>
  `;
  showMais(S.subMais);
}

function showMais(sec) {
  S.subMais = sec;
  document.querySelectorAll('[data-mais]').forEach(b =>
    b.classList.toggle('active', b.dataset.mais === sec)
  );
  const container = document.getElementById('mais-body');
  if (!container) return;
  if (sec === 'anual') container.innerHTML = buildAnual();
  else if (sec === 'regra') container.innerHTML = buildRegra();
  else if (sec === 'cats') container.innerHTML = buildCategorias();
  else container.innerHTML = buildConfig();
}

function buildAnual() {
  const ano = S.ano;
  let tR = 0, tD = 0;
  const rows = months().map((nm, i) => {
    const mes = i + 1;
    const r = sumR(mes, ano), d = sumF(mes, ano) + sumV(mes, ano), s = r - d;
    tR += r; tD += d;
    return { nm: monthsShort()[i], r, d, s };
  });
  const maxV = Math.max(...rows.map(r => Math.max(r.r, r.d)), 1);

  return `
    <div class="sec-title">${t('anual.titulo')} ${ano}</div>
    <div class="card" style="overflow-x:auto;-webkit-overflow-scrolling:touch">
      <table class="annual-table">
        <thead>
          <tr>
            <th>${t('anual.mes')}</th>
            <th>${t('anual.rec')}</th>
            <th>${t('anual.desp')}</th>
            <th>${t('anual.saldo')}</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td>${r.nm}</td>
              <td style="color:var(--ok)">${r.r > 0 ? cur(r.r) : '—'}</td>
              <td style="color:var(--err)">${r.d > 0 ? cur(r.d) : '—'}</td>
              <td style="color:${r.s >= 0 ? 'var(--gold)' : 'var(--err)'};font-weight:700">
                ${r.r > 0 || r.d > 0 ? cur(r.s) : '—'}
              </td>
            </tr>`).join('')}
          <tr class="total-row">
            <td style="color:var(--gold);font-weight:900">${t('anual.total')}</td>
            <td style="color:var(--ok);font-weight:900">${cur(tR)}</td>
            <td style="color:var(--err);font-weight:900">${cur(tD)}</td>
            <td style="color:${tR - tD >= 0 ? 'var(--gold)' : 'var(--err)'};font-weight:900">${cur(tR - tD)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px">${t('anual.grafico')} — ${ano}</div>
      <div class="bar-chart">
        ${rows.map(r => `
          <div class="bc-col">
            <div class="bc-bars">
              <div class="bc-bar" style="height:${(r.r / maxV) * 100}%;background:rgba(76,175,80,0.7)"></div>
              <div class="bc-bar" style="height:${(r.d / maxV) * 100}%;background:rgba(244,67,54,0.7)"></div>
            </div>
            <div class="bc-label">${r.nm}</div>
          </div>`).join('')}
      </div>
      <div style="display:flex;gap:14px;margin-top:10px;font-size:11px">
        <span style="color:var(--ok)">■ ${t('anual.rec')}</span>
        <span style="color:var(--err)">■ ${t('anual.desp')}</span>
      </div>
    </div>
    ${buildLineChart()}
    ${footer()}
  `;
}

function buildRegra() {
  const { mes: m, ano: a } = S;
  const rec = sumR(m, a), fix = sumF(m, a), varv = sumV(m, a), saldo = rec - fix - varv;

  return `
    <div class="sec-title">${t('r5.titulo')}</div>
    <div class="card card-gold">
      <div style="font-size:13px;color:var(--txt2);margin-bottom:14px;line-height:1.8">
        ${t('r5.desc')}<br>
        <strong style="color:#F44336">50%</strong> — ${t('r5.needsLabel')}<br>
        <strong style="color:#FF9800">30%</strong> — ${t('r5.wantsLabel')}<br>
        <strong style="color:#4CAF50">20%</strong> — ${t('r5.savingsLabel')}
      </div>
      ${rule5030full(rec, fix, varv, saldo)}
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:8px">${t('r5.basedOn')} ${months()[m - 1]} ${a}</div>
      <div class="stat-row">
        <span class="stat-label">${t('r5.renda')}</span>
        <span class="stat-value" style="color:var(--ok)">${cur(rec)}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">${t('r5.needsIdeal')}</span>
        <span class="stat-value" style="color:var(--err)">${cur(rec * 0.5)}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">${t('r5.wantsIdeal')}</span>
        <span class="stat-value" style="color:var(--warn)">${cur(rec * 0.3)}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">${t('r5.savingsIdeal')}</span>
        <span class="stat-value" style="color:var(--ok)">${cur(rec * 0.2)}</span>
      </div>
      ${rec === 0 ? `<div style="color:var(--warn);font-size:12px;margin-top:10px">${t('r5.semRec')}</div>` : ''}
    </div>
    ${footer()}
  `;
}

function buildConfig() {
  const andSteps = t('cfg.andSteps');
  const iosSteps = t('cfg.iosSteps');
  return `
    <div class="sec-title">${t('cfg.titulo')}</div>

    <div class="card">
      <div class="card-title" style="margin-bottom:10px">${t('cfg.expTit')}</div>
      <p style="font-size:13px;color:var(--txt2);margin-bottom:12px;line-height:1.5">${t('cfg.expDesc')}</p>
      <button class="btn btn-primary" onclick="exportar()">${t('cfg.expBtn')}</button>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:10px">${t('cfg.impTit')}</div>
      <p style="font-size:13px;color:var(--txt2);margin-bottom:12px;line-height:1.5">${t('cfg.impDesc')}</p>
      <input type="file" id="file-import" accept=".json" style="display:none" onchange="importar(event)" />
      <button class="btn btn-secondary" onclick="document.getElementById('file-import').click()">${t('cfg.impBtn')}</button>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px">${t('cfg.instTit')}</div>
      <div style="margin-bottom:18px">
        <div style="color:var(--gold);font-weight:700;font-size:13px;margin-bottom:8px">${t('cfg.andTit')}</div>
        <ol style="font-size:13px;color:var(--txt2);padding-left:18px;line-height:2">
          ${andSteps.map(s => `<li>${s}</li>`).join('')}
        </ol>
      </div>
      <div>
        <div style="color:var(--gold);font-weight:700;font-size:13px;margin-bottom:8px">${t('cfg.iosTit')}</div>
        <ol style="font-size:13px;color:var(--txt2);padding-left:18px;line-height:2">
          ${iosSteps.map(s => `<li>${s}</li>`).join('')}
        </ol>
      </div>
    </div>

    <div class="card" style="border-color:rgba(244,67,54,0.3)">
      <div class="card-title" style="margin-bottom:10px;color:var(--err)">${t('cfg.dangTit')}</div>
      <p style="font-size:13px;color:var(--txt2);margin-bottom:12px;line-height:1.5">${t('cfg.dangDesc')}</p>
      <button class="btn btn-danger" onclick="limparTudo()">${t('cfg.dangBtn')}</button>
    </div>
    ${footer()}
  `;
}

// ── 50-30-20 ──────────────────────────────────────────────
function rule5030mini(rec, fix, varv, saldo) {
  const pN = pct(fix, rec), pD = pct(varv, rec), pP = pct(Math.max(0, saldo), rec);
  return `
    <div class="rule-bar">
      <div class="rule-seg" style="width:${pN}%;background:#F44336">${pN > 12 ? pN + '%' : ''}</div>
      <div class="rule-seg" style="width:${pD}%;background:#FF9800">${pD > 12 ? pD + '%' : ''}</div>
      <div class="rule-seg" style="width:${pP}%;background:#4CAF50">${pP > 12 ? pP + '%' : ''}</div>
      <div class="rule-seg" style="flex:1;background:rgba(255,255,255,0.06)"></div>
    </div>
    <div class="rule-legend">
      <div class="rl-dot"><span style="color:#F44336">●</span> ${t('r5.needs')} ${pN}%</div>
      <div class="rl-dot"><span style="color:#FF9800">●</span> ${t('r5.wants')} ${pD}%</div>
      <div class="rl-dot"><span style="color:#4CAF50">●</span> ${t('r5.savings')} ${pP}%</div>
    </div>`;
}

function rule5030full(rec, fix, varv, saldo) {
  const pN = pct(fix, rec), pD = pct(varv, rec), pP = pct(Math.max(0, saldo), rec);
  const card = (label, valor, pAtual, pMeta, cor) => {
    const ok = pAtual <= pMeta;
    return `
      <div class="rule-card">
        <div class="rc-label">${label}</div>
        <div class="rc-pct" style="color:${cor}">${pAtual}%</div>
        <div class="rc-meta">${t('r5.metaLbl')} ${pMeta}%</div>
        <div class="prog-wrap" style="margin:8px 0">
          <div style="height:100%;border-radius:4px;background:${cor};width:${Math.min(100, (pAtual / pMeta) * 100)}%;transition:width .6s"></div>
        </div>
        <div class="rc-status" style="color:${ok ? 'var(--ok)' : 'var(--err)'}">${ok ? t('r5.ok') : t('r5.over')}</div>
        <div class="rc-amount">${cur(valor)}</div>
      </div>`;
  };
  return `
    <div class="rule-bar">
      <div class="rule-seg" style="width:${pN}%;background:#F44336">${pN > 10 ? pN + '%' : ''}</div>
      <div class="rule-seg" style="width:${pD}%;background:#FF9800">${pD > 10 ? pD + '%' : ''}</div>
      <div class="rule-seg" style="width:${pP}%;background:#4CAF50">${pP > 10 ? pP + '%' : ''}</div>
      <div class="rule-seg" style="flex:1;background:rgba(255,255,255,0.06)"></div>
    </div>
    <div class="rule-cards">
      ${card(t('r5.needs'), fix, pN, 50, '#F44336')}
      ${card(t('r5.wants'), varv, pD, 30, '#FF9800')}
      ${card(t('r5.savings'), Math.max(0, saldo), pP, 20, '#4CAF50')}
    </div>`;
}

// ── Dashboard category bars (compact) ────────────────────
function dashCats() {
  const { mes: m, ano: a } = S;
  const all = [...getF(m, a), ...getV(m, a)];
  const totalDesp = all.reduce((s, x) => s + x.v, 0);
  if (!totalDesp) return '';

  const grupos = {};
  all.forEach(d => { grupos[d.cat] = (grupos[d.cat] || 0) + d.v; });
  const entries = Object.entries(grupos).sort(([, x], [, y]) => y - x).slice(0, 8);

  return `
    <div class="card">
      <div class="card-title" style="margin-bottom:10px">${t('cats.titulo')}</div>
      ${entries.map(([cat, v], i) => {
        const p = pct(v, totalDesp);
        const color = CHART_COLORS[i % CHART_COLORS.length];
        return `
          <div class="cat-row">
            <div class="cat-header">
              <span class="cat-dot" style="background:${color}"></span>
              <span class="cat-name">${cat}</span>
              <span class="cat-pct">${p}%</span>
              <span class="cat-val">${cur(v)}</span>
            </div>
            <div class="prog-wrap" style="height:6px;margin-top:4px">
              <div style="height:100%;border-radius:4px;background:${color};width:${p}%;transition:width .6s"></div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

// ── Gráficos ──────────────────────────────────────────────
function renderGraficos() {
  document.getElementById('tab-graficos').innerHTML = `
    ${buildMonthlyBarChart()}
    ${buildPieChart()}
    ${buildLineChart()}
    ${footer()}
  `;
}

// ── Charts ────────────────────────────────────────────────
function buildMonthlyBarChart() {
  const pts = [];
  for (let i = 5; i >= 0; i--) {
    let mm = S.mes - i, aa = S.ano;
    while (mm <= 0) { mm += 12; aa--; }
    pts.push({ nm: monthsShort()[mm - 1], r: sumR(mm, aa), d: sumF(mm, aa) + sumV(mm, aa) });
  }
  if (!pts.some(p => p.r > 0 || p.d > 0))
    return `<div class="chart-empty">${t('charts.semDados')}</div>`;

  const W = 320, H = 160, pl = 46, pr = 10, pt = 10, pb = 28;
  const cW = W - pl - pr, cH = H - pt - pb;
  const maxV = Math.max(...pts.map(p => Math.max(p.r, p.d)), 1);
  const gW = cW / pts.length;
  const bW = Math.min(gW * 0.34, 17);

  const bars = pts.map((p, i) => {
    const cx = pl + i * gW + gW / 2;
    const hR = (p.r / maxV) * cH, hD = (p.d / maxV) * cH;
    return `
      <rect x="${cx - bW - 1}" y="${pt + cH - hR}" width="${bW}" height="${hR}" fill="rgba(76,175,80,.8)" rx="2"/>
      <rect x="${cx + 1}" y="${pt + cH - hD}" width="${bW}" height="${hD}" fill="rgba(244,67,54,.8)" rx="2"/>
      <text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="9" fill="#666">${p.nm}</text>`;
  }).join('');

  const yLines = [0, .5, 1].map(f => {
    const v = maxV * f, y = pt + cH * (1 - f);
    const lbl = v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0);
    return `<text x="${pl - 4}" y="${y + 4}" text-anchor="end" font-size="9" fill="#555">${lbl}</text>
      <line x1="${pl}" y1="${y}" x2="${W - pr}" y2="${y}" stroke="rgba(255,255,255,.05)"/>`;
  }).join('');

  return `
    <div class="card" style="margin-bottom:14px">
      <div class="card-title" style="margin-bottom:10px">${t('charts.monthly')}</div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${yLines}${bars}</svg>
      <div style="display:flex;gap:14px;margin-top:6px;font-size:11px">
        <span style="color:var(--ok)">■ ${t('dash.receitas')}</span>
        <span style="color:var(--err)">■ ${t('dash.despesas')}</span>
      </div>
    </div>`;
}

function buildPieChart() {
  const { mes: m, ano: a } = S;
  const grupos = {};
  [...getF(m, a), ...getV(m, a)].forEach(d => { grupos[d.cat] = (grupos[d.cat] || 0) + d.v; });
  const entries = Object.entries(grupos).sort(([, x], [, y]) => y - x);
  if (!entries.length) return `<div class="chart-empty">${t('charts.semDados')}</div>`;

  const total = entries.reduce((s, [, v]) => s + v, 0);
  const R = 56, ri = 30, cx = 90, cy = 76;
  let ang = -Math.PI / 2;

  const paths = entries.map(([, v], i) => {
    const sweep = (v / total) * 2 * Math.PI;
    const a1 = ang, a2 = ang + sweep;
    const lg = sweep > Math.PI ? 1 : 0;
    const cos1 = Math.cos(a1), sin1 = Math.sin(a1), cos2 = Math.cos(a2), sin2 = Math.sin(a2);
    const d = `M${cx + R * cos1} ${cy + R * sin1} A${R} ${R} 0 ${lg} 1 ${cx + R * cos2} ${cy + R * sin2}
      L${cx + ri * cos2} ${cy + ri * sin2} A${ri} ${ri} 0 ${lg} 0 ${cx + ri * cos1} ${cy + ri * sin1}Z`;
    ang = a2;
    return `<path d="${d}" fill="${CHART_COLORS[i % CHART_COLORS.length]}" opacity=".9"/>`;
  }).join('');

  const legend = entries.slice(0, 7).map(([cat, v], i) =>
    `<div class="pie-row">
      <span class="pie-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>
      <span class="pie-cat">${cat}</span>
      <span class="pie-val">${cur(v)}</span>
    </div>`
  ).join('');

  return `
    <div class="card" style="margin-bottom:14px">
      <div class="card-title" style="margin-bottom:10px">${t('charts.pie')}</div>
      <div class="pie-wrap">
        <svg viewBox="0 0 180 152" width="160" style="flex-shrink:0">
          ${paths}
          <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="9" fill="#777">${t('dash.despesas')}</text>
          <text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="12" font-weight="bold" fill="#FFD700">${cur(total)}</text>
        </svg>
        <div class="pie-legend">${legend}</div>
      </div>
    </div>`;
}

function buildLineChart() {
  const ano = S.ano;
  const data = months().map((_, i) => {
    const mm = i + 1;
    const r = sumR(mm, ano), d = sumF(mm, ano) + sumV(mm, ano);
    return { nm: monthsShort()[i], s: r - d, has: r > 0 || d > 0 };
  });
  if (!data.some(d => d.has)) return `<div class="chart-empty">${t('charts.semDados')}</div>`;

  const W = 320, H = 140, pl = 50, pr = 10, pt = 14, pb = 26;
  const cW = W - pl - pr, cH = H - pt - pb;
  const vals = data.map(d => d.s);
  const minV = Math.min(...vals, 0), maxV = Math.max(...vals, 0);
  const range = maxV - minV || 1;
  const toX = i => pl + (i / 11) * cW;
  const toY = v => pt + cH - ((v - minV) / range) * cH;
  const zY = toY(0);

  const pts = data.map((d, i) => `${toX(i)},${toY(d.s)}`).join(' ');
  const area = `${pl},${zY} ${pts} ${pl + cW},${zY}`;
  const dots = data.map((d, i) => d.has
    ? `<circle cx="${toX(i)}" cy="${toY(d.s)}" r="3" fill="${d.s >= 0 ? '#4CAF50' : '#F44336'}" stroke="var(--bg)" stroke-width="1.5"/>`
    : '').join('');
  const xLbls = data.map((d, i) =>
    (i % 2 === 0 || i === 11)
      ? `<text x="${toX(i)}" y="${H - 4}" text-anchor="middle" font-size="9" fill="#666">${d.nm}</text>`
      : '').join('');
  const yLbls = [minV, (minV + maxV) / 2, maxV].map(v => {
    const lbl = Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v);
    return `<text x="${pl - 4}" y="${toY(v) + 4}" text-anchor="end" font-size="9" fill="#555">${lbl}</text>`;
  }).join('');

  return `
    <div class="card" style="margin-bottom:14px">
      <div class="card-title" style="margin-bottom:10px">${t('charts.line')} — ${ano}</div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">
        <line x1="${pl}" y1="${zY}" x2="${W - pr}" y2="${zY}" stroke="rgba(255,255,255,.15)" stroke-dasharray="4,3"/>
        ${yLbls}
        <polygon points="${area}" fill="rgba(76,175,80,.07)"/>
        <polyline points="${pts}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}${xLbls}
      </svg>
    </div>`;
}

function buildCategorias() {
  const { mes: m, ano: a } = S;
  const fixas = getF(m, a), vars = getV(m, a);
  const totalDesp = [...fixas, ...vars].reduce((s, x) => s + x.v, 0);

  if (!totalDesp) return `
    <div class="sec-title">${t('cats.titulo')} — ${months()[m - 1]}</div>
    <div class="empty"><div class="empty-icon">📊</div><div class="empty-text">${t('cats.semDados')}</div></div>
    ${footer()}`;

  const rec = sumR(m, a);
  const makeCatRows = items => {
    const g = {};
    items.forEach(d => { g[d.cat] = (g[d.cat] || 0) + d.v; });
    return Object.entries(g).sort(([, x], [, y]) => y - x).map(([cat, v], i) => {
      const p = pct(v, totalDesp);
      const color = CHART_COLORS[i % CHART_COLORS.length];
      return `
        <div class="cat-row">
          <div class="cat-header">
            <span class="cat-dot" style="background:${color}"></span>
            <span class="cat-name">${cat}</span>
            <span class="cat-pct">${p}%</span>
            <span class="cat-val">${cur(v)}</span>
          </div>
          <div class="prog-wrap" style="height:6px;margin-top:4px">
            <div style="height:100%;border-radius:4px;background:${color};width:${p}%;transition:width .6s"></div>
          </div>
        </div>`;
    }).join('');
  };

  const fixBlock = fixas.length
    ? `<div class="sec-title" style="margin-top:16px">${t('cats.fixas')}</div>${makeCatRows(fixas)}`
    : '';
  const varBlock = vars.length
    ? `<div class="sec-title" style="margin-top:16px">${t('cats.variaveis')}</div>${makeCatRows(vars)}`
    : '';

  return `
    <div class="sec-title">${t('cats.titulo')} — ${months()[m - 1]}</div>
    <div class="card">
      <div class="cat-summary">
        <div><span style="color:var(--txt2);font-size:12px">${t('dash.despesas')}</span>&nbsp;<strong style="color:var(--err)">${cur(totalDesp)}</strong></div>
        ${rec > 0 ? `<div><span style="color:var(--txt2);font-size:12px">${t('dash.receitas')}</span>&nbsp;<strong style="color:var(--ok)">${cur(rec)}</strong></div>` : ''}
      </div>
    </div>
    ${fixBlock}${varBlock}
    ${footer()}`;
}

// ── Ajuda ─────────────────────────────────────────────────
function renderAjuda() {
  const steps   = t('ajuda.comecar.steps');
  const abas    = t('ajuda.abas');
  const faq     = t('ajuda.faq');
  const expSt   = t('ajuda.backup.exp.steps');
  const impSt   = t('ajuda.backup.imp.steps');

  document.getElementById('tab-ajuda').innerHTML = `
    <div class="sec-title">${t('ajuda.titulo')}</div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px">${t('ajuda.comecar.titulo')}</div>
      <ol class="help-steps">
        ${steps.map(s => `<li class="help-step">${s}</li>`).join('')}
      </ol>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px">${t('ajuda.abas.titulo')}</div>
      ${abas.map(ab => `
        <div class="help-tab-row">
          <span class="help-tab-icon">${ab.icon}</span>
          <div class="help-tab-info">
            <div class="help-tab-name">${ab.name}</div>
            <div class="help-tab-desc">${ab.desc}</div>
          </div>
        </div>`).join('')}
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:4px">${t('ajuda.faq.titulo')}</div>
      ${faq.map(item => `
        <div class="faq-item" onclick="toggleFaq(this)">
          <div class="faq-q">
            <span>${item.q}</span>
            <span class="faq-arrow">▼</span>
          </div>
          <div class="faq-a">${item.a}</div>
        </div>`).join('')}
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:14px">${t('ajuda.backup.titulo')}</div>
      <div class="help-backup-grid">
        <div>
          <div class="help-backup-title">${t('ajuda.backup.exp.titulo')}</div>
          <ol class="help-backup-list">
            ${expSt.map(s => `<li>${s}</li>`).join('')}
          </ol>
        </div>
        <div>
          <div class="help-backup-title">${t('ajuda.backup.imp.titulo')}</div>
          <ol class="help-backup-list">
            ${impSt.map(s => `<li>${s}</li>`).join('')}
          </ol>
        </div>
      </div>
      <div class="help-dica">${t('ajuda.backup.dica')}</div>
    </div>

    <div class="card" style="border-color:rgba(255,215,0,0.35)">
      <div class="card-title" style="margin-bottom:12px">${t('ajuda.dados.titulo')}</div>
      ${t('ajuda.dados.items').map(item => `
        <div class="dados-row">
          <span class="dados-icon">${item.icon}</span>
          <span class="dados-text">${item.text}</span>
        </div>`).join('')}
    </div>

    <div class="card card-gold" style="text-align:center;padding:22px 16px">
      <div class="card-title" style="margin-bottom:16px">${t('ajuda.autor.titulo')}</div>
      <div style="font-size:22px;font-weight:900;color:var(--gold);margin-bottom:4px">${t('ajuda.autor.nome')}</div>
      <div style="font-size:13px;color:var(--gold-l);font-weight:700;margin-bottom:14px">${t('ajuda.autor.empresa')}</div>
      <div style="font-size:13px;color:var(--txt2);line-height:1.7;margin-bottom:14px">${t('ajuda.autor.desc')}</div>
      <div style="font-size:11px;color:var(--txt3);border-top:1px solid rgba(255,215,0,0.15);padding-top:12px">${t('ajuda.autor.copy')}</div>
    </div>

    ${footer()}
  `;
}

function toggleFaq(el) {
  const a = el.querySelector('.faq-a');
  const arrow = el.querySelector('.faq-arrow');
  const isOpen = el.classList.contains('faq-open');
  el.classList.toggle('faq-open', !isOpen);
  a.style.display = isOpen ? 'none' : 'block';
  if (arrow) arrow.style.transform = isOpen ? '' : 'rotate(180deg)';
}

// ── Helpers ───────────────────────────────────────────────
function footer() {
  return `<div class="tab-footer">${t('misc.footer')}</div>`;
}

function toggleForm(id, force) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('open', force === undefined ? !el.classList.contains('open') : !!force);
}

function delItem(key, id) {
  if (!confirm(t('dlg.delete'))) return;
  db.set(key, db.get(key).filter(x => x.id !== id));
  toast(t('toast.deleted'));
  render();
}

// ── Export / Import ───────────────────────────────────────
function exportar() {
  const data = {
    version: '1.0', exportDate: new Date().toISOString(),
    receitas: db.get(K.rec), despesas_fixas: db.get(K.fix),
    despesas_variaveis: db.get(K.var), metas: db.get(K.met),
    cats_rec: db.get(KC.rec), cats_fix: db.get(KC.fix), cats_var: db.get(KC.var),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `digima-financeiro-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast(t('toast.exported'));
}

function importar(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!Array.isArray(data.receitas)) throw new Error();
      if (!confirm(t('dlg.import'))) return;
      db.set(K.rec, data.receitas || []);
      db.set(K.fix, data.despesas_fixas || []);
      db.set(K.var, data.despesas_variaveis || []);
      db.set(K.met, data.metas || []);
      db.set(KC.rec, data.cats_rec || []);
      db.set(KC.fix, data.cats_fix || []);
      db.set(KC.var, data.cats_var || []);
      toast(t('toast.imported'));
      render();
    } catch { toast(t('toast.invalidFile')); }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function limparTudo() {
  if (!confirm(t('dlg.clear1'))) return;
  if (!confirm(t('dlg.clear2'))) return;
  [...Object.values(K), ...Object.values(KC)].forEach(k => localStorage.removeItem(k));
  toast(t('toast.cleared'));
  render();
}

// ── PWA Install ───────────────────────────────────────────
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById('btn-install').style.display = 'flex';
  document.getElementById('install-banner').classList.add('visible');
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  document.getElementById('btn-install').style.display = 'none';
  document.getElementById('install-banner').classList.remove('visible');
  toast(t('toast.installedOk'));
});

document.getElementById('btn-install').addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') toast(t('toast.installed'));
    deferredPrompt = null;
  } else {
    goTab('mais');
    setTimeout(() => showMais('config'), 100);
  }
});

document.getElementById('ib-install').addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') toast(t('toast.installed'));
    deferredPrompt = null;
  }
  document.getElementById('install-banner').classList.remove('visible');
});

document.getElementById('ib-close').addEventListener('click', () => {
  document.getElementById('install-banner').classList.remove('visible');
});

// ── Init ──────────────────────────────────────────────────
function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  document.getElementById('btn-prev').addEventListener('click', prevMes);
  document.getElementById('btn-next').addEventListener('click', nextMes);
  document.getElementById('btn-export').addEventListener('click', exportar);

  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => goTab(btn.dataset.tab));
  });

  // Language selector
  const langSel = document.getElementById('lang-select');
  langSel.value = currentLang;
  langSel.addEventListener('change', e => setLang(e.target.value));

  // Currency selector
  const curSel = document.getElementById('cur-select');
  curSel.value = currentCurrency;
  curSel.addEventListener('change', e => setCurrency(e.target.value));

  // Check URL param
  const urlParams = new URLSearchParams(window.location.search);
  const tabParam = urlParams.get('tab');
  if (tabParam && ['receitas', 'despesas', 'metas', 'graficos', 'mais', 'ajuda'].includes(tabParam)) {
    S.tab = tabParam;
    document.querySelectorAll('[data-tab]').forEach(el =>
      el.classList.toggle('active', el.dataset.tab === tabParam)
    );
    document.querySelectorAll('.tab-content').forEach(el =>
      el.classList.toggle('active', el.id === `tab-${tabParam}`)
    );
  }

  updateStaticTexts();
  refreshPeriod();
  render();
}

document.addEventListener('DOMContentLoaded', init);
