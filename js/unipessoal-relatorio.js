/* =====================================================================================
   unipessoal-relatorio.js — PARTE 8c-3: o relatório geral da Unipessoal (a aba
   "📊 Relatório" dentro de Acompanhamento → Unipessoal).
   É o uniRel/urDesenha/urLista/urItens/urEditar/urNovo do sistema antigo (Index.html
   antigo ~877–985), com as mesmas abas (Geral, Revisão, Visitas obrigatórias), os mesmos
   cartões e tabelas, e os números clicáveis.
   Diferença de propósito: o antigo trazia TODAS as pessoas junto com o relatório e filtrava
   na tela. Aqui o relatório traz só números (uni_relatorio) e, quando você clica num
   número, o banco devolve quem está nele (uni_relatorio_lista, até 200 pessoas). Regra do
   sistema novo: nenhuma função devolve a lista inteira de pessoas.
   ===================================================================================== */
const UniRel = (() => {
  const e = App.esc;

  // ---------- funções puras (testadas no Node) ----------

  const FIN = ['ARQUIVADO', 'ATUALIZADO', 'OUTRA ABRANGENCIA'];
  function chave(v) {
    return String(v == null ? '' : v).trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ');
  }
  function fin(s) { return FIN.indexOf(chave(s)) >= 0; }
  function num(n) { return Number(n || 0).toLocaleString('pt-BR'); }
  function pc(o) { return o && o.total ? Math.round(o.finalizados / o.total * 100) : 0; }

  // A ordem dos status nas tabelas (a do antigo); os que não estão aqui vão para o fim.
  const ORDEM = ['NÃO PROCESSADO', 'IMPRESSO', '1 VISITA', 'REABERTO', 'CRAS MARCAR COM VISITA', 'PRESENCIALMENTE',
    'ARQUIVADO', 'ATUALIZADO', 'OUTRA ABRANGENCIA'];
  /** Os status que aparecem em alguma das contagens, na ordem do antigo. */
  function statusOrdem(objs) {
    const vistos = [];
    ORDEM.concat(...objs.map(o => Object.keys(o || {}))).forEach(s => {
      if (vistos.indexOf(s) < 0 && objs.some(o => (o || {})[s])) vistos.push(s);
    });
    return vistos;
  }

  /** 'ano|público' → 'REV26 PUB1' (o selo da REVISÃO). */
  function revRot(k) {
    const p = String(k || '').split('|');
    return 'REV' + (p[0] || '') + ' PUB' + (p[1] || '');
  }

  const NOME = { UNI: 'UNIPESSOAL', AVER: 'AVERIGUAÇÃO', REV: 'REVISÃO', VIS: 'VISITA OBRIGATORIA', SEM: 'SEM CADASTRO' };
  const SIG = { 'UNIPESSOAL': 'UNI', 'AVERIGUAÇÃO': 'AVER', 'REVISÃO': 'REV' };
  const ORDENS = {
    UNI: [['', 'Há mais tempo sem atualizar'], ['rec', 'Atualizados há menos tempo'], ['nome', 'Nome (A-Z)'], ['st', 'Status'], ['ba', 'Bairro']],
    REV: [['', 'Nome (A-Z)'], ['st', 'Status'], ['pu', 'Público']],
    VIS: [['', 'Há mais tempo na lista'], ['rec', 'Entraram há menos tempo'], ['nome', 'Nome (A-Z)'], ['st', 'Status'], ['env', 'Envio']]
  };
  // Os filtros de dentro da lista: [chave do filtro, campo das opções, rótulo].
  const FILTROS = {
    UNI: [['bairro', 'bairro', 'Bairro'], ['situacao', 'situacao', 'Situação'], ['motivo', 'motivo', 'Benefício']],
    REV: [['k', 'k', 'Público']],
    VIS: [['envio', 'envio', 'Envio'], ['visita', 'visita', 'Visita'], ['org', 'org', 'Origem']]
  };

  /** O rótulo de uma opção de filtro (o valor que vai para o banco continua o mesmo). */
  function rotOpcao(campo, v) {
    if (campo === 'k') return revRot(v);
    if (campo === 'org') return NOME[v] || v;
    return v;
  }

  // ---------- estado ----------
  let el = null;
  let D = null;          // o relatório (só números)
  let aba = 'ger';       // ger | rev | vis
  let F = [];            // os números clicáveis: { t, g, sel }
  let L = null;          // a lista aberta: { i, q, f, ord, r }
  let seq = 0;
  let tq = null;

  function abrir(elemento) {
    el = elemento;
    L = null;
    carrega();
  }

  function recarrega() { if (el && el.isConnected) { L ? lista() : carrega(); } }

  async function carrega() {
    if (!el) return;
    const meu = ++seq;
    if (!D) el.innerHTML = '<div class="card sub"><span class="spin"></span>Montando o relatório…</div>';
    let r;
    try { r = await BD.rpc('uni_relatorio', {}); } catch (err) {
      if (meu !== seq || !el.isConnected) return;
      el.innerHTML = '<div class="card"><p class="sub">' + e((err && err.message) || String(err)) + '</p></div>';
      return;
    }
    if (meu !== seq || !el.isConnected) return;
    D = r || {};
    desenha();
  }

  // ---------- o relatório ----------

  /** Registra um número clicável e devolve os atributos do elemento. */
  function lk(t, g, sel) { const i = F.push({ t: t, g: g, sel: sel || {} }) - 1; return ' data-uf="' + i + '" title="Ver quem são"'; }
  function bnum(n, t, g, sel) { return n ? '<b class="urLk"' + lk(t, g, sel) + '>' + num(n) + '</b>' : '<b>' + num(n) + '</b>'; }
  function tit(t, ft, g, sel, n, est) {
    return '<div class="urNome' + (n ? ' urLk"' + lk(ft, g, sel) : '"') + (est ? ' style="' + est + '"' : '') + '>' + e(t) + '</div>';
  }
  function tres(base, g, o, sel) {
    return '<div class="urNums">' +
      [[o.finalizados, 'finalizados', { fin: 'S' }], [o.pendentes, 'pendentes', { fin: 'N' }], [o.total, 'no total', {}]]
        .map(x => '<span>' + bnum(x[0], base + ' · ' + (x[1] === 'no total' ? 'todos' : x[1]), g, Object.assign({}, sel, x[2])) +
          '<small>' + x[1] + '</small></span>').join('') +
      '</div>';
  }
  function cartao(nome, g, o, sel) {
    sel = sel || {};
    const p = pc(o);
    return '<div class="urCard' + (o.total ? '' : ' urVazio') + '">' + tit(nome, nome + ' · todos', g, sel, o.total) +
      (o.total
        ? '<div class="urPc">' + p + '<small>%</small></div><div class="urBar"><i style="width:' + p + '%"></i></div>' + tres(nome, g, o, sel)
        : '<div class="urPc">—</div><p class="sub" style="margin:6px 0 0">Aba vazia.</p>') +
      '</div>';
  }
  function bol(s) { return '<i class="bol ' + e(corDe(s)) + '"></i>'; }
  // A cor do status igual à do banco (alerta_cor_, sql/14); aqui só para a bolinha das
  // tabelas. "NÃO PROCESSADO" é o status vazio (amarelo); desconhecido = cinza.
  const CORES = {
    '': 'amarelo', 'NAO PROCESSADO': 'amarelo', 'IMPRESSO': 'amarelo', '1 VISITA': 'laranja', 'ARQUIVADO': 'vermelho',
    'ATUALIZADO': 'verde', 'PRESENCIALMENTE': 'azul', 'OUTRA ABRANGENCIA': 'cinza', 'REABERTO': 'ciano',
    'CRAS MARCAR COM VISITA': 'preto'
  };
  function corDe(s) { return CORES[chave(s)] || 'cinza'; }
  function linhaStatus(s, cols, mx) {
    return '<tr' + (fin(s) ? ' class="urFin"' : '') + '><th><span class="stt">' + bol(s) + e(s) + '</span></th>' +
      cols.map(c => {
        const n = (c.st || {})[s] || 0;
        return '<td>' + (n
          ? '<div class="urCel urLk"' + lk(c.t + ' · ' + s, c.g, Object.assign({}, c.sel, { status: s })) + '><b>' + num(n) + '</b>' +
            '<span class="urMini"><i style="width:' + Math.max(4, Math.round(n / mx * 100)) + '%"></i></span></div>'
          : '<span class="urZero">·</span>') + '</td>';
      }).join('') + '</tr>';
  }
  function tabelaStatus(cols) {
    const sts = statusOrdem(cols.map(c => c.st));
    const mx = Math.max(1, ...sts.map(s => Math.max(...cols.map(c => (c.st || {})[s] || 0))));
    return '<div class="urTabW"><table class="urTab"><tr><th>Status</th>' + cols.map(c => '<th>' + e(c.nome) + '</th>').join('') + '</tr>' +
      sts.map(s => linhaStatus(s, cols, mx)).join('') + '</table></div>';
  }
  function chips(lista, base, g, sel) {
    return '<div class="chips" style="margin-top:8px">' + ((lista || []).map(x =>
      '<span class="urChip urLk"' + lk(base + ': ' + x[0], g, Object.assign({}, sel, x[2] || {})) + '>' + e(x[0]) + ' <b>' + num(x[1]) + '</b></span>').join('') ||
      '<span class="sub">nenhum</span>') + '</div>';
  }

  function geralHtml() {
    const abas = D.abas || [];
    const ben = (D.pendentes || []).map(b => {
      const sel = { fin: 'N', motivo: b.benef };
      return '<div class="urCard"><div class="row" style="align-items:baseline">' +
        tit(b.benef, 'Pendentes · ' + b.benef, 'UNI', sel, b.total, 'flex:1') +
        '<span class="tg' + (b.total ? ' urLk"' + lk('Pendentes · ' + b.benef, 'UNI', sel) : '"') + '>' + num(b.total) + ' pendentes</span></div>' +
        chips((b.sits || []).map(x => [x[0], x[1], { situacao: x[0] }]), b.benef, 'UNI', sel) + '</div>';
    }).join('');
    return '<div class="urGrid">' + abas.map(a => cartao(a[0], SIG[a[0]], a[1])).join('') + '</div>' +
      '<h3>Pendentes da UNIPESSOAL por benefício</h3><div class="urGrid urGrid2">' + ben + '</div>' +
      '<h3>Por status</h3>' + tabelaStatus(abas.map(a => ({ nome: a[0], t: a[0], g: SIG[a[0]], sel: {}, st: a[1].status })));
  }

  function revisaoHtml() {
    const c = D.cruz || {};
    const cruz = '<div class="pr" style="margin-top:10px;line-height:1.55"><b>⚠ Não some os cartões:</b> a mesma pessoa pode estar em mais de uma aba.' +
      '<ul style="margin:6px 0 0;padding-left:20px">' +
      '<li>As ' + bnum(c.rev, 'REVISÃO · todos', 'REV', {}) + ' pessoas da REVISÃO já estão nas outras abas: <b>' + num(c.revUni) +
        '</b> na UNIPESSOAL e <b>' + num(c.revAver) + '</b> na AVERIGUAÇÃO' +
        (c.revFora ? '. ' + bnum(c.revFora, 'REVISÃO · sem cadastro na UNIPESSOAL nem na AVERIGUAÇÃO', 'REV', { fora: 'S' }) + ' não foram achadas em nenhuma' : '') + '.</li>' +
      '<li>' + bnum(c.uniAver, 'Na UNIPESSOAL e na AVERIGUAÇÃO ao mesmo tempo', 'UNI', { cruz: 'S' }) + ' ' +
        (c.uniAver === 1 ? 'pessoa está' : 'pessoas estão') + ' na UNIPESSOAL e na AVERIGUAÇÃO ao mesmo tempo.</li>' +
      '<li>Somando UNIPESSOAL e AVERIGUAÇÃO sem repetir ninguém: <b>' + num(c.pessoas) + '</b> pessoas.' +
        (c.semCpf > 0 ? ' Fora isso, <b>' + num(c.semCpf) + '</b> linha' + (c.semCpf === 1 ? ' está' : 's estão') + ' sem CPF ou com o CPF repetido.' : '') +
      '</li></ul></div>';
    const rp = D.revPub || [];
    const cel = (n, t, sel) => n
      ? '<div class="urCel urCelS urLk"' + lk(t, 'REV', sel) + '><b>' + num(n) + '</b></div>'
      : '<div class="urCel urCelS"><b class="urZero">0</b></div>';
    const pub = rp.length
      ? '<h3>REVISÃO por público</h3><p class="sub" style="margin:0 0 6px">Cada público tem a sua data de bloqueio. "Sem cadastro" = o CPF não está na UNIPESSOAL nem na AVERIGUAÇÃO.</p>' +
        '<div class="urTabW"><table class="urTab urTabC"><tr><th>Público</th><th>Bloqueio</th><th>Pessoas</th><th>Finaliz.</th><th>Pendentes</th><th>Sem cad.</th><th>Andamento</th></tr>' +
        rp.map(p => {
          const tg = revRot(p.k), s = { k: p.k }, x = pc(p);
          return '<tr><th><span class="tg rev urLk"' + lk(tg + ' · todos', 'REV', s) + '>' + e(tg) + '</span></th>' +
            '<td>' + ((p.bloq || []).map(e).join('<br>') || '·') + '</td>' +
            '<td>' + cel(p.total, tg + ' · todos', s) + '</td>' +
            '<td>' + cel(p.finalizados, tg + ' · finalizados', Object.assign({ fin: 'S' }, s)) + '</td>' +
            '<td>' + cel(p.pendentes, tg + ' · pendentes', Object.assign({ fin: 'N' }, s)) + '</td>' +
            '<td>' + cel(p.fora, tg + ' · sem cadastro', Object.assign({ fora: 'S' }, s)) + '</td>' +
            '<td><div class="urCel"><b>' + x + '%</b><span class="urMini"><i style="width:' + Math.max(4, x) + '%"></i></span></div></td></tr>';
        }).join('') + '</table></div>'
      : '<p class="sub">A aba REVISÃO está vazia ou sem a coluna PÚBLICO.</p>';
    return cruz + pub;
  }

  function visitasHtml() {
    const V = D.vis || {};
    if (!V.total) return '<p class="sub">A aba VISITA OBRIGATORIA está vazia (ou não foi encontrada).</p>';
    const T = 'Visitas obrigatórias';
    const bloco = (rot, campo, lista) => {
      const tot = (lista || []).reduce((t, x) => t + x[1], 0);
      return '<div class="urCard"><div class="row" style="align-items:baseline">' +
        tit(rot, T + ' · pendentes', 'VIS', { fin: 'N' }, tot, 'flex:1') +
        '<span class="tg' + (tot ? ' urLk"' + lk(T + ' · pendentes', 'VIS', { fin: 'N' }) : '"') + '>' + num(tot) + ' pendentes</span></div>' +
        chips((lista || []).map(x => [x[0], x[1], { [campo]: x[0] }]), T + ' · pendentes · ' + rot, 'VIS', { fin: 'N' }) + '</div>';
    };
    const orgs = ['UNI', 'AVER', 'SEM'].filter(o => (V.status || {})[o]);
    return '<p class="sub" style="margin:4px 0 0">Pessoas da aba VISITA OBRIGATORIA, cada uma ligada à sua linha da UNIPESSOAL/AVERIGUAÇÃO. ' +
        'As digitadas à mão saem sozinhas quando o sistema grava <b>ATUALIZADO</b> ou <b>ARQUIVADO</b>.</p>' +
      '<div class="urNums urNumsL">' +
        [[V.total, 'no total', {}], [V.finalizados, 'finalizados', { fin: 'S' }], [V.pendentes, 'pendentes', { fin: 'N' }],
         [V.mao, 'digitadas à mão', { mao: 'S' }], [V.formula, 'pela fórmula', { mao: 'N' }]]
          .map(x => '<span>' + bnum(x[0], T + ' · ' + x[1], 'VIS', x[2]) + '<small>' + x[1] + '</small></span>').join('') +
      '</div>' +
      '<h3>Pendentes por envio e por visita</h3><div class="urGrid urGrid2">' + bloco('Envio (J)', 'envio', V.envio) + bloco('Visita (K)', 'visita', V.visita) + '</div>' +
      '<h3>Por status</h3>' + tabelaStatus(orgs.map(o => ({ nome: NOME[o], t: T + ' · ' + NOME[o], g: 'VIS', sel: { org: o }, st: V.status[o] })));
  }

  function desenha() {
    F = [];
    el.innerHTML =
      '<div class="card">' +
        '<h2 style="margin:0">📊 Relatório geral – Unipessoal</h2>' +
        '<p class="sub" style="margin:2px 0 0">Situação em ' + e(D.hoje || '') + (D.copia_em ? ' (cópia da planilha de ' + e(D.copia_em) + ')' : '') +
          '. Finalizado = arquivado, atualizado ou outra abrangência. <b>Clique nos títulos e nos números sublinhados</b> para ver as pessoas.</p>' +
        '<div class="chips-f" style="margin:10px 0 4px">' +
          [['ger', 'Geral'], ['rev', 'Revisão'], ['vis', 'Visitas obrigatórias']].map(t =>
            '<button type="button" class="' + (aba === t[0] ? '' : 'sec ') + 'sm" data-ra="' + t[0] + '">' + t[1] + '</button>').join('') +
        '</div>' +
        '<div id="urCorpo">' + (aba === 'rev' ? revisaoHtml() : aba === 'vis' ? visitasHtml() : geralHtml()) + '</div>' +
      '</div>';
    el.querySelectorAll('[data-ra]').forEach(b => { b.onclick = () => { aba = b.dataset.ra; desenha(); }; });
    el.querySelectorAll('[data-uf]').forEach(x => { x.onclick = () => verLista(Number(x.dataset.uf)); });
  }

  // ---------- a lista de quem está num número ----------

  function verLista(i) {
    if (!F[i]) return;
    L = { i: i, x: F[i], q: '', f: {}, ord: '', r: null };
    lista();
  }

  async function lista() {
    if (!el || !L) return;
    const meu = ++seq;
    if (!L.r) el.innerHTML = '<div class="card sub"><span class="spin"></span>Buscando as pessoas…</div>';
    let r;
    try {
      r = await BD.rpc('uni_relatorio_lista', { p: { grupo: L.x.g, sel: L.x.sel, f: L.f, q: L.q, ordem: L.ord } });
    } catch (err) {
      if (meu !== seq) return;
      App.aviso((err && err.message) || String(err), 'err');
      if (!L.r) { L = null; desenha(); }
      return;
    }
    if (meu !== seq || !el.isConnected || !L) return;
    L.r = r || {};
    desenhaLista();
  }

  function grupoF(g) { return g === 'AVER' ? 'UNI' : g; }

  function desenhaLista() {
    const g = L.x.g, R = L.r;
    const st = R.status || {};
    const sk = Object.keys(st).sort((a, b) => st[b] - st[a]);
    const stH = sk.length > 1
      ? '<div class="chips-f urSt" style="margin:6px 0 0">' +
        [['', 'TODOS', R.total_sel]].concat(sk.map(s => [s, s, st[s]])).map(o =>
          '<button type="button" class="' + ((L.f.status || '') === o[0] ? '' : 'sec ') + 'sm" data-us="' + e(o[0]) + '">' +
          (o[0] ? bol(o[0]) : '') + e(o[1]) + ' <small>(' + num(o[2]) + ')</small></button>').join('') + '</div>'
      : '';
    const sel = (k, campo, rot) => {
      const op = (R.opcoes || {})[campo] || [];
      if (op.length < 2) return '';
      return '<select data-uk="' + k + '" style="margin:0;max-width:220px"><option value="">' + e(rot) + ': todos</option>' +
        op.map(o => '<option value="' + e(o[0]) + '"' + (L.f[k] === o[0] ? ' selected' : '') + '>' + e(rotOpcao(campo, o[0])) + ' (' + num(o[1]) + ')</option>').join('') +
        '</select>';
    };
    const sim = (k, rot, cont, sTxt, nTxt) => {
      if (!cont || !cont[sTxt[0]] || !cont[nTxt[0]]) return '';
      return '<select data-uk="' + k + '" style="margin:0;max-width:220px"><option value="">' + e(rot) + ': todos</option>' +
        '<option value="S"' + (L.f[k] === 'S' ? ' selected' : '') + '>' + sTxt[1] + ' (' + num(cont[sTxt[0]]) + ')</option>' +
        '<option value="N"' + (L.f[k] === 'N' ? ' selected' : '') + '>' + nTxt[1] + ' (' + num(cont[nTxt[0]]) + ')</option></select>';
    };
    const filtros = (FILTROS[grupoF(g)] || []).map(x => sel(x[0], x[1], x[2])).join('') +
      (g === 'REV' ? sim('fora', 'Cadastro', R.cadastro, ['SEM', 'SEM CADASTRO'], ['COM', 'COM CADASTRO']) : '') +
      (g === 'VIS' ? sim('mao', 'Como entrou', R.mao, ['S', 'DIGITADA À MÃO'], ['N', 'PELA FÓRMULA']) : '');
    const ords = ORDENS[grupoF(g)] || ORDENS.UNI;

    el.innerHTML =
      '<div class="card">' +
        '<div class="urHd">' +
          '<div class="row" style="align-items:center;gap:8px">' +
            '<button type="button" class="sec sm" id="urVolta">← Relatório</button>' +
            '<h2 style="margin:0;flex:1;font-size:18px">' + e(L.x.t) + '</h2>' +
          '</div>' +
          '<p class="sub" style="margin:6px 0"><b>' + num(R.total) + '</b> de ' + num(R.total_sel) + ' pessoa' + (R.total_sel === 1 ? '' : 's') +
            ' · aba ' + e(NOME[g]) + '. A lista é da cópia da planilha; o que você salvar aparece aqui quando a cópia for atualizada.</p>' +
          '<input id="urQ" placeholder="Filtrar por nome ou CPF" value="' + e(L.q) + '" style="margin:0">' + stH +
          '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">' + filtros +
            '<span class="sub" style="align-self:center">Ordem</span>' +
            '<select id="urOrd" style="margin:0;max-width:240px">' + ords.map(o => '<option value="' + o[0] + '"' + (L.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
          '</div>' +
        '</div>' +
        '<div id="urLs" style="margin-top:8px">' + itensHtml() + '</div>' +
      '</div>';

    const q = s => el.querySelector(s);
    q('#urVolta').onclick = () => { L = null; desenha(); };
    const inp = q('#urQ');
    inp.addEventListener('input', () => {
      clearTimeout(tq);
      tq = setTimeout(() => { if (!L) return; L.q = inp.value; lista().then(() => focaQ()); }, 400);
    });
    el.querySelectorAll('[data-us]').forEach(b => { b.onclick = () => { L.f.status = b.dataset.us || undefined; lista(); }; });
    el.querySelectorAll('[data-uk]').forEach(s => { s.onchange = () => { L.f[s.dataset.uk] = s.value || undefined; lista(); }; });
    q('#urOrd').onchange = () => { L.ord = q('#urOrd').value; lista(); };
    el.querySelectorAll('[data-ue]').forEach(b => { b.onclick = () => editar(Number(b.dataset.ue), b); });
    el.querySelectorAll('[data-un]').forEach(b => { b.onclick = () => novo(Number(b.dataset.un)); });
  }

  function focaQ() {
    const i = el && el.querySelector('#urQ');
    if (i) { i.focus(); if (i.setSelectionRange) i.setSelectionRange(i.value.length, i.value.length); }
  }

  function itensHtml() {
    const g = L.x.g, R = L.r, it = R.itens || [];
    if (!it.length) return '<p class="sub">Ninguém com esse filtro.</p>';
    return it.map((r, j) => {
      let info, tags = [], bt = '';
      if (g === 'VIS') {
        info = [r.cpf, r.tel, r.endereco, r.data ? 'desde ' + r.data : '', r.envio ? 'envio: ' + r.envio : '', r.visita ? 'visita: ' + r.visita : '']
          .filter(Boolean).map(e).join(' · ') +
          (r.motivacao ? '<span style="display:block;white-space:pre-wrap;margin-top:2px">' + e(r.motivacao) + '</span>' : '');
        tags.push('<span class="tg">' + (r.mao ? 'à mão' : 'fórmula') + '</span>');
        tags.push(r.org !== 'SEM' ? '<span class="tg">' + e(NOME[r.org]) + ' linha ' + e(r.linha_la) + '</span>' : '<span class="tg am">sem cadastro</span>');
        if (r.org !== 'SEM') bt = '<button type="button" class="sm" data-ue="' + j + '" title="Abre a edição da linha da ' + e(NOME[r.org]) + '">Editar</button>';
      } else if (g === 'REV') {
        info = [r.cpf || 'sem CPF', r.tel].filter(Boolean).map(e).join(' · ');
        tags.push('<span class="tg rev">' + e(revRot(r.k)) + '</span>');
        if (r.fora) {
          tags.push('<span class="tg am">sem cadastro</span>');
          bt = '<button type="button" class="sm" data-un="' + j + '" title="Criar a linha na UNIPESSOAL com este CPF">＋ Cadastrar</button>';
        } else {
          tags.push('<span class="tg">' + e(NOME[r.aba_la]) + ' linha ' + e(r.linha_la) + '</span>');
          bt = '<button type="button" class="sm" data-ue="' + j + '">Editar</button>';
        }
      } else {
        info = [r.cpf || 'sem CPF', r.tel, r.bairro, r.motivo ? r.motivo + (r.situacao ? ' · ' + r.situacao : '') : '',
          r.ult ? 'últ. atualização ' + r.ult : 'nunca atualizado'].filter(Boolean).map(e).join(' · ');
        bt = '<button type="button" class="sm" data-ue="' + j + '">Editar</button>';
      }
      return '<div class="urIt"><div class="urIn"><b>' + e(r.nome) + '</b><small class="sub">' + info + '</small></div>' +
        '<div class="urIs"><span class="stt"><i class="bol ' + e(r.cor || '') + '"></i>' + e(r.status) + '</span></div>' +
        '<div class="urItg">' + tags.join(' ') + '</div><div class="urIb">' + bt + '</div></div>';
    }).join('') +
      (R.total > it.length ? '<p class="sub">Mostrando ' + num(it.length) + ' de ' + num(R.total) + '. Use a busca ou os filtros para achar os outros.</p>' : '');
  }

  /** Editar: abre a edição de sempre da Unipessoal (a linha vem da cópia, pelo uni_ver). */
  async function editar(j, b) {
    const r = (L && L.r && L.r.itens || [])[j];
    if (!r) return;
    const g = L.x.g;
    const aba = g === 'VIS' ? r.org : g === 'REV' ? r.aba_la : g;
    const linha = g === 'VIS' || g === 'REV' ? r.linha_la : r.linha;
    if (!aba || !linha) return App.aviso('Não achei a linha desta pessoa na cópia. Abra o relatório de novo.', 'err');
    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      const it = await BD.rpc('uni_ver', { p_aba: aba, p_linha: linha });
      Uni.editar(it, 'tudo', () => lista());
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** REVISÃO sem cadastro: abre o cadastro novo da UNIPESSOAL já com o CPF, o nome e o telefone. */
  function novo(j) {
    const r = (L && L.r && L.r.itens || [])[j];
    if (!r) return;
    if (String(r.cpf || '').replace(/\D/g, '').length !== 11) return App.aviso('Esta linha da REVISÃO está sem CPF completo: confira na planilha.', 'err');
    Uni.novoCom({ aba: 'UNI', cpf: r.cpf, nome: r.nome, tel: r.tel }, () => lista());
  }

  return { abrir, recarrega, chave, fin, num, pc, statusOrdem, revRot, rotOpcao, corDe };
})();
