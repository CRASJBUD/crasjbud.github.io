/* =====================================================================================
   ci.js — PARTE 7 (2ª entrega): a aba CI (Comunicação Interna), só para quem tem a função CI.
   É o rCi, ciRender, ciGerar, ciLv…, ciHist e ciPesq do sistema antigo (Index.html antigo
   ~2082–2173), com os mesmos textos e o mesmo fluxo:
     • Número, data e tipo da CI; "Buscar nomes no sistema" no período (semana atual ou
       anterior) ou "Criar CI manualmente" (blocos vazios);
     • Conferir blocos e nomes: desmarcar, corrigir (✏️), adicionar, aviso "⚠ já na CI…";
     • Gerar CI = o ajudante escreve o documento no Google Docs e grava no banco; depois
       abre o PDF aqui (imprimir / baixar);
     • CI livre (modelos): De, Para, A/C, Assunto, texto, tabela e lista de nomes;
     • Histórico: Ver, ↗ Docs, ✏️ Editar (reescreve o mesmo documento), Excluir (só Adm, botão vermelho);
       Pesquisar nome (e corrigir o nome numa CI já gerada).
   Quem busca os nomes é o banco (ci_buscar); quem escreve o documento é o ajudante (Ci.gs).
   ===================================================================================== */
const Ci = (() => {
  const e = App.esc;

  // ---------- funções puras (testadas no Node) ----------

  /** Data do computador em 'aaaa-mm-dd'. */
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /** Segunda a sexta da semana de "hoje" (o = 0) ou de semanas antes (o = -1…). */
  function semana(o, hoje) {
    const h = hoje ? new Date(hoje) : new Date(), dia = h.getDay() || 7, seg = new Date(h);
    seg.setDate(h.getDate() - dia + 1 + o * 7);
    const sex = new Date(seg);
    sex.setDate(seg.getDate() + 4);
    return [iso(seg), iso(sex)];
  }

  /** CIs anteriores em que o nome já esteve (menos a que está sendo feita), pelo ajuste do aviso. */
  function previas(hist, numero, aviso, tipoLabel) {
    return (hist || []).filter(x => x.numero !== numero && (aviso === 'todos' || x.tipo === tipoLabel));
  }

  /** Os blocos que vão para o "Gerar": só os marcados; 'manual' vai vazio (o banco grava 'manual'). */
  function paraGerar(blocos) {
    return (blocos || []).map(x => ({ titulo: x.titulo, nomes: x.nomes.filter(y => y.on).map(y => ({ nome: y.nome, data: y.data === 'manual' ? '' : y.data })) }));
  }

  /** Os nomes digitados (um por linha), em maiúsculas. */
  function linhas(txt) { return String(txt || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim().toUpperCase()).filter(Boolean); }

  /** 'dd/mm/aaaa' → 'aaaa-mm-dd' (ou ''). */
  // ---------- data no formato brasileiro (07/12, Irving: "calendário da CI em formato USA") ----------
  // O <input type="date"> mostra a data no formato do idioma do navegador (num Chrome em inglês,
  // mm/dd/aaaa). Agora a pessoa vê e digita dd/mm/aaaa numa caixa de texto; o 📅 abre o
  // calendário do navegador. A data "de verdade" (aaaa-mm-dd) continua no input escondido com o
  // mesmo id (#ciData, #ciIni, #ciFim), então o resto do código não muda.
  function dataBrHtml(id, rotulo) {
    return '<div><label for="' + id + 'Tx">' + e(rotulo) + '</label>' +
      '<div style="position:relative;display:flex;gap:4px;align-items:center">' +
        '<input id="' + id + 'Tx" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa" autocomplete="off">' +
        '<button type="button" class="sec sm" data-cal="' + id + '" title="Abrir o calendário" aria-label="Abrir o calendário"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button>' +
        '<input id="' + id + '" type="date" tabindex="-1" aria-hidden="true" style="position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0;margin:0">' +
      '</div></div>';
  }
  function isoBr(v) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function maskDt(v) { const d = String(v || '').replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; }
  /** dd/mm/aaaa válido (31/02 não passa) → aaaa-mm-dd; senão ''. */
  function brParaIso(v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(v || ''));
    if (!m) return '';
    const dt = new Date(+m[3], +m[2] - 1, +m[1], 12);
    return dt.getFullYear() === +m[3] && dt.getMonth() === +m[2] - 1 && dt.getDate() === +m[1] ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  const DATAS = ['ciData', 'ciIni', 'ciFim'];
  function ligaDatas() {
    DATAS.forEach(id => {
      const tx = q('#' + id + 'Tx'), hd = q('#' + id), bt = q('[data-cal="' + id + '"]');
      if (!tx || !hd) return;
      tx.addEventListener('input', () => { tx.value = maskDt(tx.value); hd.value = brParaIso(tx.value); });
      tx.addEventListener('blur', () => { if (tx.value && !hd.value) App.aviso('Data inválida: use dd/mm/aaaa.', 'err'); });
      hd.addEventListener('change', () => { tx.value = isoBr(hd.value); });
      hd.addEventListener('input', () => { tx.value = isoBr(hd.value); });
      if (bt) bt.onclick = () => {
        try { if (hd.showPicker) { hd.showPicker(); return; } } catch (x) { /* navegador antigo: cai no foco */ }
        hd.focus(); hd.click();
      };
    });
  }
  /** Depois de o código pôr uma data no input escondido, a caixa de texto mostra a mesma. */
  function sincDatas() { DATAS.forEach(id => { const tx = q('#' + id + 'Tx'), hd = q('#' + id); if (tx && hd) tx.value = isoBr(hd.value); }); }

  /** Nome sem acento e em maiúscula, para o filtro da lista de nomes. */
  function nrmF(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); }

  function brIso(s) { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(String(s || '')); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; }

  // ---------- estado ----------
  let C = null, el = null;
  const q = s => el.querySelector(s);
  const ehLivre = () => String((q('#ciTipo') || {}).value || '').indexOf('L:') === 0;
  const tipoAtual = () => (C.tipos || []).find(t => t.id === q('#ciTipo').value);
  const numAtual = () => q('#ciNum').value.trim();
  const previasDe = n => { const t = tipoAtual(); return previas(n.hist, numAtual(), C.aviso, t ? t.label : ''); };

  /** Botão ocupado enquanto a tarefa roda (o "chamar" do antigo). Devolve o resultado ou undefined. */
  async function com(b, fn, txt) {
    const ant = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>' + (txt || 'Aguarde…'); }
    try { return await App.tarefa(fn); }
    finally { if (b && b.isConnected) { b.disabled = false; b.innerHTML = ant; } }
  }

  /** O prompt() do antigo, numa janela do sistema. Devolve o texto ou null. */
  function pedeTexto(titulo, valor) {
    return new Promise(ok => {
      const j = App.janela('<h2>' + e(titulo) + '</h2><input id="ciPT" value="' + e(valor || '') + '">' +
        '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button><button type="button" data-s>OK</button></div>');
      const vai = () => { const v = j.el.querySelector('#ciPT').value; j.fechar(); ok(v); };
      j.el.querySelector('[data-n]').onclick = () => { j.fechar(); ok(null); };
      j.el.querySelector('[data-s]').onclick = vai;
      j.el.querySelector('#ciPT').addEventListener('keydown', ev => { if (ev.key === 'Enter') vai(); });
    });
  }

  // ---------- abrir ----------
  function abrir(elemento) {
    el = elemento;
    el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando…</div>';
    carrega();
  }

  async function carrega() {
    let r;
    try { r = await BD.rpc('ci_inicio', {}); }
    catch (erro) { if (el && el.isConnected) el.innerHTML = '<div class="card">' + e(erro.message || erro) + '</div>'; return; }
    if (!el || !el.isConnected) return;
    C = Object.assign({}, r, { blocos: null, manual: false, edit: null, editTipo: '', lv: null, q: [] });
    C.hist = r.historico;
    desenha();
  }

  function desenha() {
    el.innerHTML =
      '<div class="card"><h2>Comunicação interna (CI)</h2>' +
        (C.assinatura ? '' : '<div class="pr">Falta preencher as assinaturas da CI (remetente e destinatário) em Configurações → Ajustes do sistema → CI.</div>') +
        '<div id="ciEd" class="pr hide"></div>' +
        '<div class="g3"><div><label for="ciNum">Número da CI</label><input id="ciNum" inputmode="numeric" maxlength="5"><small id="ciNumI"></small></div>' +
        dataBrHtml('ciData', 'Data da CI') +
        '<div><label for="ciTipo">Tipo</label><select id="ciTipo"></select></div></div>' +
        '<div class="chips" id="ciChips" style="margin:6px 0"></div>' +
        '<div id="ciBusca"><div class="g2">' + dataBrHtml('ciIni', 'Período – de') + dataBrHtml('ciFim', 'até') + '</div>' +
          '<div class="acs"><button type="button" id="ciBB">Buscar nomes no sistema</button><button type="button" class="sec" id="ciMan">Criar CI manualmente</button>' +
          '<button type="button" class="sec sm" id="ciS0">Semana atual</button><button type="button" class="sec sm" id="ciS1">Semana anterior</button>' +
          '<label class="ck"><input type="checkbox" id="ciUni" checked>Remover repetidos</label></div></div></div>' +
      '<div class="card hide" id="ciLv"></div>' +
      '<div class="card hide" id="ciCard"><h2>Conferir blocos e nomes</h2><div id="ciBlocos"></div>' +
        '<div class="acs" id="ciManBt"></div><p class="sub">O título de cada bloco pode ser editado (o total entra sozinho). Desmarque quem não deve entrar; clique no ✏️ para corrigir um nome.</p>' +
        '<div class="acs"><button type="button" class="ok" id="ciGB">Gerar CI</button><button type="button" class="sec hide" id="ciCanc">Cancelar edição</button></div><div id="ciRes"></div></div>' +
      '<div class="card"><div class="row"><h2 style="margin:0;flex:1">Histórico</h2><select id="ciFT" style="max-width:300px"><option value="">Todos os tipos</option></select></div>' +
        '<div id="ciHL" class="rlist" style="max-height:50vh"></div>' +
        '<h3>Pesquisar nome</h3><div class="row"><input id="ciQ" placeholder="Parte do nome (mín. 2 letras)"><button type="button" class="sec" id="ciQB">Pesquisar</button></div><div id="ciQR"></div></div>';

    opcoesTipo();

    q('#ciNum').addEventListener('input', () => { const i = q('#ciNum'); i.value = i.value.replace(/\D/g, ''); checaNum(); relista(); });
    q('#ciTipo').onchange = () => tipoMuda();
    q('#ciBB').onclick = () => buscar(q('#ciBB'));
    q('#ciMan').onclick = () => manual(q('#ciMan'));
    q('#ciS0').onclick = () => poeSemana(0);
    q('#ciS1').onclick = () => poeSemana(-1);
    q('#ciGB').onclick = () => gerar(q('#ciGB'));
    q('#ciCanc').onclick = () => carrega();
    q('#ciFT').onchange = () => hist();
    q('#ciQB').onclick = () => pesq(q('#ciQB'));
    q('#ciQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') pesq(q('#ciQB')); });
    ligaHist();
    ligaBlocos();
    ligaDatas();

    q('#ciData').value = iso(new Date());
    poeSemana(0);   // poeSemana já chama sincDatas()
    tipoMuda();
    hist();
    checaNum();
  }

  /** As opções do "Tipo" e do filtro do histórico. Separado para redesenhar depois de salvar
   *  ou excluir um modelo da CI livre sem perder o que está na tela. */
  function opcoesTipo(manter) {
    const pad = C.tipos.filter(t => !t.custom), cus = C.tipos.filter(t => t.custom);
    q('#ciTipo').innerHTML = pad.map(t => '<option value="' + e(t.id) + '">' + e(t.label) + '</option>').join('') +
      (cus.length ? '<optgroup label="Criados manualmente (sem busca)">' + cus.map(t => '<option value="' + e(t.id) + '">' + e(t.label) + '</option>').join('') + '</optgroup>' : '') +
      '<optgroup label="CI livre (modelos)">' + (C.modelos || []).map(m => '<option value="L:' + e(m.id) + '">' + e(m.nome) + '</option>').join('') + '<option value="L:">CI livre em branco</option></optgroup>';
    if (manter !== undefined) q('#ciTipo').value = manter;
    const ft = q('#ciFT').value;
    const nomesFT = C.tipos.map(t => t.label).concat([...new Set((C.modelos || []).map(m => m.nome))]);
    q('#ciFT').innerHTML = '<option value="">Todos os tipos</option>' + nomesFT.map(n => '<option>' + e(n) + '</option>').join('');
    q('#ciFT').value = ft;
  }

  function poeSemana(o) { const s = semana(o); q('#ciIni').value = s[0]; q('#ciFim').value = s[1]; sincDatas(); }

  function tipoMuda(manter) {
    const lv = ehLivre(), t = tipoAtual(), c = !!(t && t.custom);
    q('#ciBB').disabled = c || lv;
    q('#ciCard').classList.add('hide');
    q('#ciBusca').classList.toggle('hide', lv);
    if (lv) { if (!manter) lvNovo(); }
    else q('#ciLv').classList.add('hide');
  }

  function checaNum() {
    const n = numAtual(), u = n && C.hist.cis.find(c => c.numero === n), i = q('#ciNumI');
    if (C.edit) { i.textContent = 'Editando a CI ' + C.edit; i.style.color = ''; return; }
    i.textContent = !n ? '' : u ? '⚠ Já usada: CI ' + n + ' (' + u.tipo + ', ' + u.dataCI + ')' : '✓ Número livre';
    i.style.color = u ? 'var(--err)' : 'var(--ok)';
  }

  function relista() { if (C && C.blocos) render(); }

  // ---------- histórico ----------
  function hist() {
    const ft = q('#ciFT').value, l = C.hist.cis.filter(c => !ft || c.tipo === ft);
    q('#ciChips').innerHTML = C.hist.cis.slice(0, 10).map(c => '<span class="tg" title="' + e(c.tipo + ' · ' + c.dataCI) + '">' + e(c.numero) + '</span>').join('') +
      ' <button type="button" class="ghost sm" data-prox>próximo livre: ' + e(C.hist.proximo) + ' ➜ usar</button>';
    q('#ciHL').innerHTML = l.map(c =>
      '<div class="cd"><div class="row"><div style="flex:1"><b>CI ' + e(c.numero) + '</b> · ' + e(c.tipo) +
        '<br><small>CI de ' + e(c.dataCI) + (c.de ? ' · período ' + e(c.de) + (c.ate ? ' a ' + e(c.ate) : '') : '') + ' · ' + e(c.total) + ' nomes · gerada ' + e(c.geradaEm) + (c.por ? ' por ' + e(c.por) : '') + '</small></div>' +
        '<button type="button" class="sec sm" data-ver="' + e(c.numero) + '" title="Ver o PDF aqui na página (e imprimir ou baixar)">📄 Ver</button>' +
        (c.url ? '<a class="abrir" href="' + e(c.url) + '" target="_blank" rel="noopener" title="Abrir o documento no Google Docs">↗ Docs</a>' : '') +
        '<button type="button" class="sec sm" data-edt="' + e(c.numero) + '">✏️ Editar</button>' +
        (C.adm ? '<button type="button" class="dang sm" data-exc="' + e(c.numero) + '">Excluir</button>' : '') + '</div></div>').join('') ||
      '<p class="sub">Nenhuma CI registrada.</p>';
  }

  // Um ouvinte só para os botões do histórico e das pesquisas (a lista é redesenhada várias vezes).
  function ligaHist() {
    q('#ciChips').addEventListener('click', ev => {
      if (!ev.target.closest('[data-prox]')) return;
      q('#ciNum').value = C.hist.proximo; checaNum(); relista();
    });
    q('#ciHL').addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.ver) ver(b.dataset.ver, b);
      else if (b.dataset.edt) editar(b.dataset.edt, b);
      else if (b.dataset.exc) excluir(b.dataset.exc, b);
    });
    q('#ciQR').addEventListener('click', ev => {
      const b = ev.target.closest('[data-cq]');
      if (b) corrigeHist(Number(b.dataset.cq), b);
    });
  }

  /** CI em PDF dentro da página (no lugar de abrir o Docs em outra aba). */
  async function ver(num, b) {
    const r = await com(b, () => BD.ajudante('ciPdf', { numero: num }), 'Abrindo…');
    if (r) Form.mostrarPdf(r, r.titulo || ('CI ' + num));
  }

  async function excluir(num, b) {
    if (!(await App.confirmar('Excluir a CI ' + num + '? O documento vai para a lixeira do Drive e os nomes saem do histórico.', 'Excluir', true))) return;
    const r = await com(b, () => BD.ajudante('ciExcluir', { numero: num }));
    if (r) { App.aviso('CI ' + num + ' excluída.', 'ok'); await voltarInicio(); }
  }

  async function pesq(b) {
    const t = q('#ciQ').value.trim();
    if (t.length < 2) return App.aviso('Digite ao menos 2 letras.', 'err');
    const r = await com(b, () => BD.rpc('ci_buscar_nome', { p_q: t, p_tipo: q('#ciFT').value }));
    if (!r) return;
    C.q = r;
    q('#ciQR').innerHTML = r.length
      ? '<table class="ltab"><tr><th>Nome</th><th>CI</th><th>Tipo / bloco</th><th>Registro</th><th>Data da CI</th><th></th></tr>' +
        r.map((x, i) => '<tr><td>' + e(x.nome) + '</td><td><b>' + e(x.numero) + '</b></td><td>' + e(x.tipo) + '<br><small>' + e(x.bloco) + '</small></td><td>' + e(x.dataReg) + '</td><td>' + e(x.dataCI) + '</td>' +
          '<td><button type="button" class="ghost sm" title="Corrigir este nome na CI (documento e histórico)" data-cq="' + i + '">✏️</button></td></tr>').join('') + '</table>'
      : '<p class="sub">Nenhum registro encontrado.</p>';
  }

  async function corrigeHist(i, b) {
    const x = C.q[i];
    const novo = await pedeTexto('Nome certo para a CI ' + x.numero + ':', x.nome);
    if (!novo || novo.trim().toUpperCase() === x.nome) return;
    const r = await com(b, () => BD.ajudante('ciCorrigirNome', { numero: x.numero, antigo: x.nome, novo: novo }));
    if (r) { App.aviso(r.mensagem, 'ok'); pesq(q('#ciQB')); }
  }

  // ---------- busca e blocos ----------
  async function buscar(b) {
    if (!q('#ciIni').value || !q('#ciFim').value) return App.aviso('Informe o período.', 'err');
    const r = await com(b, () => BD.rpc('ci_buscar', { p_tipo: q('#ciTipo').value, p_inicio: q('#ciIni').value, p_fim: q('#ciFim').value, p_unicos: q('#ciUni').checked }), 'Buscando…');
    if (r) { C.blocos = r; C.manual = false; render(); }
  }

  async function manual(b) {
    if (ehLivre()) return;
    const r = await com(b, () => BD.rpc('ci_blocos_tipo', { p_tipo: q('#ciTipo').value }));
    if (r) { C.blocos = r; C.manual = true; render(); }
  }

  function render() {
    q('#ciCard').classList.remove('hide');
    q('#ciRes').innerHTML = '';
    q('#ciManBt').innerHTML = C.manual || C.edit
      ? '<button type="button" class="sec sm" data-nb>＋ Bloco</button>' + (C.manual ? '<button type="button" class="sec sm" data-st><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg> Salvar como tipo de CI</button>' : '')
      : '';
    q('#ciBlocos').innerHTML = C.blocos.map((bl, bi) => {
      bl.nomes.forEach(n => { if (n.on === undefined) n.on = true; });
      return '<div class="fsec"><div class="row"><input value="' + e(bl.titulo) + '" data-bt="' + bi + '" style="font-weight:700"><small id="ciTot' + bi + '" style="white-space:nowrap"></small>' +
        '<button type="button" class="ghost sm" title="Desmarca quem já esteve em CI anterior" data-desm="' + bi + '">Desmarcar já incluídos</button>' +
        ((C.manual || C.edit) && C.blocos.length > 1 ? '<button type="button" class="ghost sm" data-rmb="' + bi + '">✕</button>' : '') + '</div>' +
        // 07/12 (Irving: "melhorar a rolagem dos nomes"): lista mais alta, a rolagem não passa
        // para a página quando chega no fim, linhas listradas e um filtro para achar um nome.
        (bl.nomes.length > 8 ? '<input class="ciFiltro" data-filtro="' + bi + '" placeholder="🔎 Filtrar nomes deste bloco" autocomplete="off">' : '') +
        '<div class="rlist ciNomes" id="ciNomes' + bi + '">' + (bl.nomes.map((n, i) => {
          const pv = previasDe(n);
          return '<div class="row ciLinha' + (pv.length ? ' rep' : '') + '" data-nm="' + e(nrmF(n.nome)) + '">' +
            '<input type="checkbox" style="width:auto"' + (n.on ? ' checked' : '') + ' data-on="' + bi + ':' + i + '">' +
            '<small style="width:26px;text-align:right">' + (i + 1) + '.</small>' +
            '<span style="flex:1' + (n.reg ? ';cursor:help' : '') + '"' + (n.reg ? ' title="' + e(n.reg) + '"' : '') + '>' + e(n.nome) +
              (pv.length ? ' <span class="tg tri" title="' + e(pv.map(x => 'CI ' + x.numero + ' – ' + x.tipo + ' / ' + x.bloco + ' – registro de ' + x.dataReg).join('\n')) + '">⚠ já na CI ' + e(pv[0].numero) + (pv.length > 1 ? ' +' + (pv.length - 1) : '') + '</span>' : '') +
            '</span><small>' + e(n.data || '') + '</small>' +
            '<button type="button" class="ghost sm" title="Corrigir o nome" data-cor="' + bi + ':' + i + '">✏️</button></div>';
        }).join('') || '<p class="sub">Nenhum registro no período.</p>') + '</div>' +
        '<div class="row"><textarea id="ciAdd' + bi + '" rows="2" placeholder="Adicionar nome(s) — um por linha"></textarea><button type="button" class="sec sm" data-add="' + bi + '">Adicionar</button></div></div>';
    }).join('');
    C.blocos.forEach((x, bi) => tot(bi));
  }

  function tot(bi) {
    const b = C.blocos[bi], on = b.nomes.filter(n => n.on), rep = on.filter(n => previasDe(n).length).length, t = q('#ciTot' + bi);
    if (t) t.textContent = 'Total: ' + on.length + ' de ' + b.nomes.length + (rep ? ' · ⚠ ' + rep + ' já em CI anterior' : '');
  }

  // Os ouvintes dos blocos ficam no cartão (ele não é redesenhado; só o miolo).
  function ligaBlocos() {
    const card = q('#ciCard');
    card.addEventListener('input', ev => {
      const t = ev.target;
      if (t.dataset.bt !== undefined) C.blocos[Number(t.dataset.bt)].titulo = t.value;
      if (t.dataset.filtro !== undefined) {
        // Filtro da lista: só esconde as linhas (nada é desmarcado nem apagado).
        const f = nrmF(t.value.trim()), lista = q('#ciNomes' + t.dataset.filtro);
        if (lista) lista.querySelectorAll('.ciLinha').forEach(l => { l.style.display = !f || l.dataset.nm.indexOf(f) >= 0 ? '' : 'none'; });
      }
    });
    card.addEventListener('change', ev => {
      const t = ev.target;
      if (t.dataset.on !== undefined) { const p = t.dataset.on.split(':').map(Number); C.blocos[p[0]].nomes[p[1]].on = t.checked; tot(p[0]); }
    });
    card.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b || b.id === 'ciGB' || b.id === 'ciCanc') return;
      const d = b.dataset;
      if (d.nb !== undefined) { C.blocos.push({ id: 'x' + Date.now(), titulo: 'NOVO BLOCO', nomes: [] }); render(); }
      else if (d.st !== undefined) salvaTipo(b);
      else if (d.desm !== undefined) { C.blocos[Number(d.desm)].nomes.forEach(n => { if (previasDe(n).length) n.on = false; }); render(); }
      else if (d.rmb !== undefined) { C.blocos.splice(Number(d.rmb), 1); render(); }
      else if (d.add !== undefined) add(Number(d.add));
      else if (d.cor !== undefined) { const p = d.cor.split(':').map(Number); corrige(p[0], p[1]); }
    });
  }

  async function add(bi) {
    const t = linhas(q('#ciAdd' + bi).value);
    if (!t.length) return;
    const nv = t.map(n => ({ nome: n, data: 'manual', on: true, hist: [] }));
    C.blocos[bi].nomes.push(...nv);
    C.blocos[bi].nomes.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    render();
    // Já esteve em alguma CI? (o aviso aparece depois que o banco responde)
    try {
      const r = await BD.rpc('ci_consultar_nomes', { p_nomes: t });
      nv.forEach((n, k) => { n.hist = r[k] || []; });
      if (el.isConnected && C.blocos) render();
    } catch (x) { /* sem o aviso: os nomes continuam lá */ }
  }

  async function corrige(bi, i) {
    const n = C.blocos[bi].nomes[i];
    const v = await pedeTexto('Corrigir nome', n.nome);
    if (v === null) return;
    const novo = v.replace(/\s+/g, ' ').trim().toUpperCase();
    if (!novo) return;
    n.nome = novo;
    render();
  }

  async function salvaTipo(b) {
    const nome = await pedeTexto('Nome do tipo de CI a salvar (ex.: Passe livre):', '');
    if (!nome) return;
    const r = await com(b, () => BD.rpc('ci_salvar_tipo', { p_label: nome, p_titulos: C.blocos.map(x => x.titulo) }));
    if (r) { App.aviso(r.mensagem, 'ok'); carrega(); }
  }

  /** Quando a CI saiu: histórico novo, aviso, link e o PDF na tela. */
  // 07/12 (Irving: "ao gerar ou excluir CI, voltar para a tela inicial da CI"): depois de gerar,
  // a tela volta ao começo (blocos limpos, próximo número livre, semana atual) e a CI gerada
  // abre na janela para ver/imprimir. Ela também fica no histórico, logo abaixo.
  async function voltarInicio() {
    await carrega();
    try { if (el && el.isConnected) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) { }
  }
  async function feito(r, n) {
    App.aviso(r.mensagem, 'ok');
    await voltarInicio();
    ver(n);
  }

  /** "A CI n já existe": apagar a anterior e gerar esta, ou voltar ao próximo número livre. */
  async function conflito(x, n) {
    const txt = 'A CI ' + n + ' já existe (' + x.tipo + ', CI de ' + x.dataCI + (x.total ? ', ' + x.total + ' nomes' : '') + '). Apagar a anterior e gerar esta? (para só corrigir a anterior, use ✏️ Editar no histórico)';
    if (await App.confirmar(txt, 'Apagar a anterior e gerar', true)) return true;
    q('#ciNum').value = C.hist.proximo;
    checaNum();
    return false;
  }

  async function gerar(b, subst) {
    const n = numAtual();
    if (!n) return App.aviso('Informe o número da CI.', 'err');
    if (!q('#ciData').value) return App.aviso('Informe a data da CI.', 'err');
    const bl = paraGerar(C.blocos);
    if (!bl.some(x => x.nomes.length)) return App.aviso('Nenhum nome selecionado.', 'err');
    q('#ciRes').innerHTML = '<p class="sub"><span class="spin"></span>Gerando o documento… (leva uns 15 segundos)</p>';
    const r = await com(b, () => BD.ajudante('ciGerar', {
      numero: n, tipo: C.edit ? (C.editTipo || q('#ciTipo').value) : q('#ciTipo').value, data: q('#ciData').value,
      inicio: q('#ciIni').value, fim: q('#ciFim').value, substituir: !!subst, editar: !!C.edit, blocos: bl }), 'Gerando…');
    q('#ciRes').innerHTML = '';
    if (!r) return;
    if (r.conflito) { if (await conflito(r.conflito, n)) gerar(b, true); return; }
    feito(r, n, '#ciRes');
  }

  async function editar(num, b) {
    const d = await com(b, () => BD.rpc('ci_abrir', { p_numero: num }));
    if (!d) return;
    const sel = q('#ciTipo');
    q('#ciNum').value = d.ci.numero;
    q('#ciNum').disabled = true;
    if (brIso(d.ci.dataCI)) { q('#ciData').value = brIso(d.ci.dataCI); sincDatas(); }
    q('#ciEd').innerHTML = '✏️ Editando a <b>CI ' + e(d.ci.numero) + '</b> (' + e(d.ci.tipo) + '). Ao gerar, o mesmo documento é reescrito (o link não muda).';
    q('#ciEd').classList.remove('hide');
    if (d.livre) {
      // CI livre: volta para o formulário dela com os campos usados.
      const v = d.livre, op = 'L:' + (v.modelo || '');
      C.edit = d.ci.numero; C.blocos = null;
      sel.value = [...sel.options].some(o => o.value === op) ? op : 'L:';
      C.lv = Object.assign({ cols: [], linhas: [], nomes: [] }, v);
      C.lv.nomesTxt = (v.nomes || []).join('\n');
      C.lv.lista = !!(v.nomes || []).length;
      if (C.lv.cols.length && !C.lv.linhas.length) C.lv.linhas = [C.lv.cols.map(() => '')];
      tipoMuda(true);
      lvRender();
      checaNum();
      q('#ciLv').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    C.edit = d.ci.numero; C.editTipo = d.tipo; C.manual = false; C.blocos = d.blocos;
    if (d.tipo && [...sel.options].some(o => o.value === d.tipo)) sel.value = d.tipo;
    q('#ciBusca').classList.remove('hide');
    q('#ciLv').classList.add('hide');
    q('#ciCanc').classList.remove('hide');
    checaNum();
    render();
    q('#ciCard').scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- CI livre (modelos): De, Para, A/C, Assunto, texto, tabela e lista de nomes ----------
  // O que está entre [colchetes] no modelo é para trocar (o ajudante não deixa gerar com colchetes sobrando).
  function lvModelo() {
    const id = q('#ciTipo').value.slice(2);
    return (C.modelos || []).find(m => m.id === id) || { id: '', nome: 'CI livre', para: '', ac: '', assunto: '', saud: true, texto: '', cols: [], lista: false };
  }

  function lvNovo() {
    const m = lvModelo();
    C.lv = { modelo: m.id, nomeModelo: m.nome, de: C.de || '', para: m.para, ac: m.ac, assunto: m.assunto, saud: m.saud, texto: m.texto,
      cols: (m.cols || []).slice(), linhas: (m.cols || []).length ? [m.cols.map(() => '')] : [], lista: m.lista, nomesTxt: '' };
    lvRender();
  }

  function lvRender() {
    const L = C.lv, c = q('#ciLv');
    const inp = (k, rot) => '<div><label>' + rot + '</label><input value="' + e(L[k] || '') + '" data-lv="' + k + '"></div>';
    c.classList.remove('hide');
    const tab = L.cols.length
      ? '<label>Tabela</label><div style="overflow:auto"><table class="ltab"><tr>' +
          L.cols.map((x, j) => '<th><input value="' + e(x) + '" data-lvc="' + j + '" style="margin:0;font-weight:700"></th>').join('') + '<th></th></tr>' +
          L.linhas.map((r, i) => '<tr>' + L.cols.map((x, j) => '<td><input value="' + e(r[j] || '') + '" data-lvl="' + i + ':' + j + '" style="margin:0"></td>').join('') +
            '<td><button type="button" class="ghost sm" title="Tirar esta linha" data-lvrm="' + i + '">✕</button></td></tr>').join('') + '</table></div>' +
        '<div class="acs"><button type="button" class="sec sm" data-lvadd>＋ Linha</button><button type="button" class="ghost sm" data-lvsemtab>Tirar a tabela</button></div>'
      : '<button type="button" class="sec sm" data-lvtab>＋ Tabela</button> ';
    const lst = L.lista
      ? '<label>Lista de nomes <small style="font-weight:400">(um por linha)</small></label><textarea rows="8" data-lvn>' + e(L.nomesTxt || '') + '</textarea>' +
        '<div class="acs"><button type="button" class="ghost sm" data-lvsemlst>Tirar a lista</button></div>'
      : '<button type="button" class="sec sm" data-lvlst>＋ Lista de nomes</button>';
    c.innerHTML = '<div class="row"><h2 style="margin:0;flex:1">' + e(L.nomeModelo) + '</h2></div>' +
      '<p class="sub" style="margin:4px 0 8px">Troque o que está entre [colchetes].</p>' +
      '<div class="g2">' + inp('de', 'De') + inp('para', 'Para') + inp('ac', 'A/C (opcional)') + inp('assunto', 'Assunto (opcional)') + '</div>' +
      '<label class="ck"><input type="checkbox"' + (L.saud ? ' checked' : '') + ' data-lvs>Começar com "Prezado(a) Senhor(a),"</label>' +
      '<label>Texto <small style="font-weight:400">(linha em branco = novo parágrafo)</small></label><textarea rows="6" data-lvt>' + e(L.texto || '') + '</textarea>' +
      tab + lst +
      '<div class="acs"><button type="button" class="ok" data-lvg>Gerar CI</button>' + (C.edit ? '<button type="button" class="sec" data-lvcanc>Cancelar edição</button>' : '') + '</div><div id="ciLvRes"></div>' +
      // Editor dos modelos (sql/21): grava no banco e o ajudante copia para a aba CI_MODELOS.
      '<details class="ciModEd" style="margin-top:10px"><summary class="sub">Modelo</summary>' +
        '<p class="sub" style="margin:4px 0">Salva no modelo o Para, A/C, Assunto, a saudação, o texto, as colunas da tabela e a lista (as linhas da tabela e os nomes não entram). Deixe [colchetes] no que muda a cada CI.</p>' +
        '<div class="acs">' + (L.modelo ? '<button type="button" class="sec sm" data-lvmsal><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg> Salvar no modelo "' + e(L.nomeModelo) + '"</button>' : '') +
          '<button type="button" class="sec sm" data-lvmnovo>＋ Salvar como novo modelo</button>' +
          (L.modelo && C.adm ? '<button type="button" class="dang sm" data-lvmexc>🗑 Excluir este modelo</button>' : '') + '</div></details>';

    // Digitar só guarda (sem redesenhar, para o cursor não pular).
    c.oninput = ev => {
      const t = ev.target, d = t.dataset;
      if (d.lv) L[d.lv] = t.value;
      else if (d.lvc !== undefined) L.cols[Number(d.lvc)] = t.value;
      else if (d.lvl !== undefined) { const p = d.lvl.split(':').map(Number); L.linhas[p[0]][p[1]] = t.value; }
      else if (d.lvn !== undefined) L.nomesTxt = t.value;
      else if (d.lvt !== undefined) L.texto = t.value;
    };
    c.onchange = ev => { if (ev.target.dataset.lvs !== undefined) L.saud = ev.target.checked; };
    c.onclick = ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.lvrm !== undefined) { L.linhas.splice(Number(d.lvrm), 1); lvRender(); }
      else if (d.lvadd !== undefined) { L.linhas.push(L.cols.map(() => '')); lvRender(); }
      else if (d.lvsemtab !== undefined) { L.cols = []; L.linhas = []; lvRender(); }
      else if (d.lvtab !== undefined) { L.cols = ['Servidor', 'Matrícula']; L.linhas = [['', '']]; lvRender(); }
      else if (d.lvsemlst !== undefined) { L.lista = false; L.nomesTxt = ''; lvRender(); }
      else if (d.lvlst !== undefined) { L.lista = true; lvRender(); }
      else if (d.lvg !== undefined) lvGerar(b);
      else if (d.lvcanc !== undefined) carrega();
      else if (d.lvmsal !== undefined) modSalvar(b, false);
      else if (d.lvmnovo !== undefined) modSalvar(b, true);
      else if (d.lvmexc !== undefined) modExcluir(b);
    };
  }

  /** O que vai para o banco ao salvar o modelo (função pura, testada no Node). */
  function modeloDe(L, id, nome) {
    return { id: id || '', nome: nome, para: L.para || '', ac: L.ac || '', assunto: L.assunto || '', saud: !!L.saud,
      texto: L.texto || '', cols: (L.cols || []).map(s => String(s || '').trim()).filter(Boolean), lista: !!L.lista };
  }

  async function modSalvar(b, novo) {
    const L = C.lv;
    let nome = L.nomeModelo;
    if (novo) {
      nome = await pedeTexto('Nome do novo modelo', L.modelo ? L.nomeModelo + ' (cópia)' : '');
      if (nome === null) return;
      nome = nome.replace(/\s+/g, ' ').trim();
      if (nome.length < 2) return App.aviso('Dê um nome ao modelo.', 'err');
    } else if (!(await App.confirmar('Trocar o modelo "' + L.nomeModelo + '" pelo que está na tela? Todos passam a ver o modelo novo.', 'Salvar'))) return;
    const r = await com(b, () => BD.rpc('ci_modelo_salvar', { p: modeloDe(L, novo ? '' : L.modelo, nome) }), 'Salvando…');
    if (!r) return;
    C.modelos = r.modelos || [];
    L.modelo = r.id; L.nomeModelo = nome;
    opcoesTipo('L:' + r.id);
    lvRender();
    App.aviso('Modelo salvo. A aba CI_MODELOS da planilha é atualizada em até 1 minuto.', 'ok');
  }

  async function modExcluir(b) {
    const L = C.lv;
    if (!(await App.confirmar('Excluir o modelo "' + L.nomeModelo + '"? As CIs já geradas com ele continuam no histórico.', 'Excluir', true))) return;
    const r = await com(b, () => BD.rpc('ci_modelo_excluir', { p_id: L.modelo }), 'Excluindo…');
    if (!r) return;
    C.modelos = r.modelos || [];
    L.modelo = ''; L.nomeModelo = 'CI livre';
    opcoesTipo('L:');
    lvRender();
    App.aviso('Modelo excluído.', 'ok');
  }

  async function lvGerar(b, subst) {
    const L = C.lv, n = numAtual();
    if (!n) return App.aviso('Informe o número da CI.', 'err');
    if (!q('#ciData').value) return App.aviso('Informe a data da CI.', 'err');
    q('#ciLvRes').innerHTML = '<p class="sub"><span class="spin"></span>Gerando o documento… (leva uns 15 segundos)</p>';
    const r = await com(b, () => BD.ajudante('ciLivreGerar', {
      numero: n, data: q('#ciData').value, modelo: L.modelo, nomeModelo: L.nomeModelo, de: L.de, para: L.para, ac: L.ac, assunto: L.assunto,
      saud: L.saud, texto: L.texto, cols: L.cols, linhas: L.linhas, nomes: L.lista ? linhas(L.nomesTxt) : [],
      substituir: !!subst, editar: !!C.edit }), 'Gerando…');
    const res = q('#ciLvRes');
    if (res) res.innerHTML = '';
    if (!r) return;
    if (r.conflito) { if (await conflito(r.conflito, n)) lvGerar(b, true); return; }
    feito(r, n, '#ciLvRes');
  }

  // Só quem tem a função CI (no antigo: S.ctx.ci). O banco e o ajudante conferem de novo.
  App.registrar({ id: 'ci', titulo: 'CI', pode: u => (u && u.funcoes || []).indexOf('CI') >= 0, abrir: abrir });

  return { iso, semana, previas, paraGerar, linhas, brIso, modeloDe };
})();
