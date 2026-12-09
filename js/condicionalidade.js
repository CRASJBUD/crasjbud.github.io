/* =====================================================================================
   condicionalidade.js — PARTE 9a: a tela da Condicionalidade (Acompanhamento →
   Condicionalidade), para quem tem a função COND.
   É o rCond/cdAba/cdLista/cdEd/cdSalva/cdImprimir/condConv/cdPresenca do sistema antigo
   (Index.html antigo ~2300–2413), com os mesmos textos e o mesmo desenho — mas lendo a
   CÓPIA da planilha no banco (rápido, não abre planilha nenhuma).
   Como funciona (o mesmo combinado da Unipessoal, 06/12/2026):
     • o ajudante lê a planilha da equipe de 15 em 15 min (e no botão "↻ Ler a planilha de
       novo"): os títulos da linha 1, as listas suspensas, o link do WhatsApp da coluna
       MENSAGEM e a linha inteira. A aba do período aparece aqui sozinha — quem trata o
       relatório novo continua sendo o script da planilha (menu Condicionalidade);
     • salvar grava na cópia na hora e deixa um aviso para o ajudante escrever na planilha
       em até 1 minuto. Enquanto isso o cartão mostra "⏳ indo para a planilha";
     • se alguém mudou a mesma célula direto na planilha nesse meio tempo, a PLANILHA vence:
       o campo não é gravado e o cartão mostra o aviso amarelo (o que não foi gravado e por
       quê);
     • a linha é achada pelo nome (nunca só pelo número): a equipe insere e apaga linhas.
   O que o técnico preenche pelo sistema são as 12 colunas do sistema antigo
   (CRAS_CONDT.EDIT): data da reunião (+ hora), técnicos, status, observação, cad.
   atualizado, compareceu, acolhimento individual, data do acolhimento, recurso,
   acompanhamento, telefone e endereço. O resto vem do relatório e fica só para leitura.
   ===================================================================================== */
const Cond = (() => {
  const e = App.esc;
  const LN = '______________________________';

  // As colunas que dá para editar (sem acento e sem maiúscula, como o servidor compara).
  const EDIT = ['data da reuniao', 'tecnicos', 'status', 'observacao', 'cad atualizado',
    'compareceu', 'acolhimento individual', 'data acolhimento', 'recurso', 'acompanhamento',
    'telefone', 'endereco'];

  // ---------- estado ----------
  const C = {
    gid: 0, ini: null, d: null,        // cond_inicio / cond_listar
    q: '', st: '', cp: '', ac: false, ord: '',
    seq: 0,                            // para descartar resposta velha da busca
    t1: '', t2: '', br: 3,             // a lista de presença (técnicos e linhas em branco)
    hora: '14:00', lst: true           // a convocação (hora padrão e a lista em tabela)
  };
  let el = null, recopiando = false, ultRecopia = 0, presD = null;

  // =====================================================================================
  // Funções puras (testadas no Node — teste-9a.js)
  // =====================================================================================

  /** Texto sem acento, sem maiúscula e com um espaço só (para comparar títulos e valores). */
  function nrm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /** A posição (0 = primeira) de um título da linha 1; -1 = não tem. */
  function idx(cab, titulo) {
    const alvo = nrm(titulo);
    return (cab || []).findIndex(h => nrm(h) === alvo);
  }

  /** A posição da coluna do CPF: a primeira cujo título começa com "CPF". */
  function idxCpf(cab) {
    return (cab || []).findIndex(h => nrm(h).indexOf('cpf') === 0);
  }

  /** Só os números do CPF (7 a 11); o que não parece CPF volta vazio. */
  function cpf11(v) {
    const d = String(v == null ? '' : v).replace(/\D/g, '');
    return d.length >= 7 && d.length <= 11 ? d : '';
  }

  /** dd/mm/aaaa enquanto a pessoa digita (a mesma máscara do sistema antigo). */
  function maskData(v) {
    const d = String(v == null ? '' : v).replace(/\D/g, '').slice(0, 8);
    if (d.length <= 2) return d;
    if (d.length <= 4) return d.slice(0, 2) + '/' + d.slice(2);
    return d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4);
  }

  /** O peso do efeito (cd_efPeso_ do antigo): SUSP = 3, BLOQ = 2, outro preenchido = 1. */
  function efPeso(s) {
    const t = nrm(s);
    if (/^susp/.test(t)) return 3;
    if (/^bloq/.test(t)) return 2;
    return t ? 1 : 0;
  }

  /** Data e hora da reunião de uma família: a da planilha ou, se faltar, a da janela. */
  function convDH(f, hora, data) {
    const m = /^(\d{1,2}\/\d{1,2}\/\d{4})(?:\s+(\d{1,2}:\d{2}))?/.exec(String(f && f.data || '').trim()) || [];
    return [data || m[1] || '', m[2] || hora || ''];
  }

  /** O motivo escrito na convocação (frequência escolar ou o primeiro tipo + as crianças). */
  function motivoConv(f) {
    const escolar = (f.tipos || []).some(t => /frequ/i.test(nrm(t)));
    const pn = s => String(s || '').trim().split(/\s+/)[0] || '';
    const base = escolar ? 'Frequência escolar' : ((f.tipos || [])[0] || 'Acompanhamento');
    const cri = (f.criancas || []).map(pn).filter(Boolean);
    return base + (cri.length ? ' (' + cri.join(', ') + ')' : '');
  }

  /** O fim do texto: bloqueio/suspensão não libera; alerta pode bloquear. */
  function fimConv(f) {
    return /^(bloq|susp)/.test(nrm(f && f.efeito))
      ? 'Se não comparecer, o benefício <b>NÃO será liberado</b>.'
      : 'Se não comparecer, o benefício pode ser <b>BLOQUEADO</b>.';
  }

  /** O texto de UMA convocação (um recorte para imprimir), igual ao do sistema antigo. */
  function convTexto(f, hora, data, logo) {
    const U = s => String(s || '').toUpperCase();
    const dh = convDH(f, hora, data);
    const d = dh[0], h = dh[1];
    const escolar = (f.tipos || []).some(t => /frequ/i.test(nrm(t)));
    return '<div class="cv">' + (logo || '') +
      '<p class="t">📢 CONVOCAÇÃO OBRIGATÓRIA - BOLSA FAMÍLIA</p>' +
      '<p>👤 <b>' + e(U(f.nome)) + '</b><br>🏠 ' + e(U(f.end) || LN) +
        '<br>📋 Motivo: Condicionalidade - ' + e(motivoConv(f)) + '</p>' +
      '<p>Prezado(a) <b>' + e(U(f.nome)) + '</b>,<br>Seu comparecimento ao CRAS Jardim Brasília ' +
        '(Rua Globo, 515, Jardim Brasília) é <b>OBRIGATÓRIO</b> para o acompanhamento das ' +
        'condicionalidades do Bolsa Família (' + e(f.periodo || '') + ').</p>' +
      '<p>📅 <b>' + e(d || '____/____/______') + ' às ' + e(h || '____') + '</b>' +
        (f.tecnicos ? ' - procurar por <b>' + e(f.tecnicos) + '</b>' : '') + '<br>' +
        (escolar ? 'Traga documento com foto e o relatório de frequência escolar da criança ' +
          '(peça na escola).' : 'Traga documento com foto.') + '</p>' +
      '<p>' + fimConv(f) + '</p><p>☎ Dúvidas: (34) 3255-6066</p></div>';
  }

  /**
   * As famílias da lista (o que está na tela, com os filtros), juntadas pelo CPF do
   * responsável — as crianças entre parênteses. Sem CPF, junta pelo nome.
   */
  function familiasPres(itens, cab) {
    const iInt = idx(cab, 'Nome do Integrante');
    const iTel = idx(cab, 'TELEFONE');
    const iEnd = idx(cab, 'ENDEREÇO');
    const iCpf = idxCpf(cab);
    const iNome = idx(cab, 'Nome do Responsável Familiar');
    const iData = (cab || []).findIndex(h => /^data da reuniao/.test(nrm(h)));
    const v = (x, j) => (j >= 0 && x.dados) ? String(x.dados[cab[j]] == null ? '' : x.dados[cab[j]]).trim() : '';
    const fam = {}, ord = [];
    (itens || []).forEach(x => {
      const nome = v(x, iNome);
      if (!nome) return;
      const cpf = cpf11(v(x, iCpf));
      const k = cpf.length === 11 ? cpf : nrm(nome);
      let f = fam[k];
      if (!f) {
        f = fam[k] = { chave: k, nome: nome, cri: [], end: v(x, iEnd).replace(/\s+/g, ' '), tel: v(x, iTel), dh: '' };
        ord.push(k);
      }
      const c = v(x, iInt);
      if (c && f.cri.indexOf(c) < 0) f.cri.push(c);
      if (!f.dh && iData >= 0) f.dh = v(x, iData);
    });
    return ord.map(k => fam[k]);
  }

  /** O valor de uma data para ordenar (aaaa*10000 + mm*100 + dd); sem data vai para o fim. */
  function dn(d) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(d || ''));
    if (!m) return 9e12;
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return a * 1e4 + Number(m[2]) * 100 + Number(m[1]);
  }

  /** As famílias separadas por dia de reunião (uma página de lista de presença por dia). */
  function diasDe(fams) {
    const dias = {}, ordem = [];
    (fams || []).forEach(f => {
      const m = /^(\d{1,2}\/\d{1,2}\/\d{4})(?:\s+(\d{1,2}:\d{2}))?/.exec(String(f.dh || '').trim()) || [];
      f.hora = m[2] || '';
      const k = m[1] || 'SEM DATA';
      if (!dias[k]) { dias[k] = []; ordem.push(k); }
      dias[k].push(f);
    });
    return ordem.sort((a, b) => dn(a) - dn(b)).map(k => ({
      dia: k,
      horas: Object.keys(dias[k].reduce((o, f) => { if (f.hora) o[f.hora] = 1; return o; }, {})).sort(),
      fams: dias[k].slice().sort((a, b) => (a.hora || '').localeCompare(b.hora || '') || a.nome.localeCompare(b.nome, 'pt-BR'))
    }));
  }

  /**
   * O pedido da lista de presença para o ajudante (uma cópia do modelo por dia).
   * As colunas são Nº (automático), NOME (CRIANÇAS), ENDEREÇO / TELEFONE e ASSINATURA.
   */
  function pedidoPresenca(dias, aba, t1, t2, branco) {
    const U = s => String(s || '').toUpperCase();
    const tec = 'TÉCNICO 1: ' + (t1 || LN) + '    TÉCNICO 2: ' + (t2 || LN);
    return {
      titulo: 'LISTA DE PRESENÇA',
      tipo: 'CONDICIONALIDADE BOLSA FAMÍLIA',
      branco: Math.max(0, Math.min(40, Number(branco) || 0)),
      ass: 2,
      cols: ['Nº', 'NOME (CRIANÇAS)', 'ENDEREÇO / TELEFONE', 'ASSINATURA'],
      larg: [21.25, 180, 140, 140],
      dias: (dias || []).map(d => ({
        linhas: [
          'REUNIÃO: ' + d.dia + (d.horas.length ? ' às ' + d.horas.join(', ') + 'h' : '') +
            '    PERÍODO: ' + U(aba) + '    FAMÍLIAS: ' + d.fams.length,
          tec
        ],
        pessoas: d.fams.map(f => ({
          nb: U(f.nome).length,
          c: [
            U(f.nome) + (f.cri.length ? ' (' + U(f.cri.join(', ')) + ')' : ''),
            U(f.end) + (f.tel ? (f.end ? ' - ' : '') + 'Tel.: ' + f.tel : ''),
            ''
          ]
        }))
      }))
    };
  }

  // =====================================================================================
  // Abrir e carregar
  // =====================================================================================

  function abrir(elemento) {
    el = elemento;
    el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando a Condicionalidade…</div>';
    inicio(true);
  }

  /** As abas de período + a lista da aba escolhida. */
  async function inicio(pedirCopia) {
    const r = await App.tarefa(() => BD.rpc('cond_inicio'));
    if (!el || !el.isConnected) return;
    if (r === undefined) {
      // O erro já apareceu no aviso do canto; a tela ganha um botão para tentar de novo.
      el.innerHTML = '<div class="card"><p class="sub">Não consegui abrir a Condicionalidade.</p>' +
        '<div class="acs" style="justify-content:flex-start"><button type="button" data-re>↻ Tentar de novo</button></div></div>';
      el.querySelector('[data-re]').onclick = () => abrir(el);
      return;
    }
    C.ini = r;
    const abas = r.abas || [];
    if (!abas.some(a => Number(a.gid) === C.gid)) C.gid = abas.length ? Number(abas[0].gid) : 0;
    if (pedirCopia) copiaEmSegundoPlano();
    await lista();
  }

  /**
   * Pede ao ajudante uma leitura nova da planilha, no máximo 1 vez por minuto (o botão ↻
   * força). Silencioso quando é só ao abrir: a cópia velha aparece na hora e é trocada
   * quando a nova chega.
   */
  async function copiaEmSegundoPlano(btn) {
    const mudo = !btn;
    if (recopiando) return;
    if (mudo && Date.now() - ultRecopia < 60000) return;
    recopiando = true;
    ultRecopia = Date.now();
    const txt = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Lendo a planilha…'; }
    try {
      const r = await BD.ajudante('alertasRecopiar', { qual: 'COND' });
      if (!mudo && r && r.aviso) App.aviso(r.aviso, 'ok');
      if (el && el.isConnected) {
        const ri = await App.tarefa(() => BD.rpc('cond_inicio'));
        if (ri) {
          C.ini = ri;
          const abas = ri.abas || [];
          if (!abas.some(a => Number(a.gid) === C.gid)) C.gid = abas.length ? Number(abas[0].gid) : 0;
        }
        await lista();
      }
    } catch (err) {
      if (!mudo) App.aviso((err && err.message) || String(err), 'err');
    } finally {
      recopiando = false;
      if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  /** A lista da aba escolhida (no banco), com os filtros da tela. */
  async function lista() {
    if (!C.gid) { desenha(); return; }
    const meu = ++C.seq;
    const p = {
      gid: C.gid, q: C.q, status: C.st, compareceu: C.cp,
      acolh: C.ac ? 'true' : '', ordem: C.ord, limite: 300
    };
    let r;
    try {
      r = await App.tarefa(() => BD.rpc('cond_listar', { p: p }));
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
      return;
    }
    if (meu !== C.seq || !el || !el.isConnected) return;
    if (r === undefined) { C.d = null; desenha(); return; }
    // O link do WhatsApp vem da planilha da equipe: só vira link se for http(s) (revisão do
    // Claude; um "javascript:" colado na célula não pode virar um clique perigoso).
    (r.itens || []).forEach(i => { if (!/^https?:\/\//i.test(String(i.wa || ''))) i.wa = ''; });
    C.d = r;
    desenha();
  }

  // =====================================================================================
  // A tela
  // =====================================================================================

  function desenha() {
    if (!el) return;
    const ini = C.ini || { abas: [] };
    const abas = ini.abas || [];
    const D = C.d;
    const semAbas = !abas.length;

    el.innerHTML =
      '<div class="card"><div class="row"><h2 style="margin:0;flex:1">Condicionalidade</h2>' +
        (C.gid ? '<button type="button" class="sec sm" id="cdImp" title="Convocação (recortes para quem não recebeu pelo WhatsApp) ou lista de presença (das famílias da tela)">🖨 Convocação / presença</button>' : '') +
        '<button type="button" class="sec sm" id="cdRe" title="Ler a planilha da Condicionalidade de novo">↻ Ler a planilha de novo</button>' +
      '</div>' +
      '<p class="sub">Acompanhamento das famílias em descumprimento. O relatório novo continua sendo ' +
        'tratado na planilha (menu Condicionalidade → Abrir tratamento); a aba do período aparece ' +
        'aqui sozinha.' +
        (ini.copia_em ? ' Cópia da planilha: ' + e(ini.copia_em) + '.' : ' A cópia ainda não chegou.') +
      '</p>' +
      (semAbas
        ? '<p class="sub">Nenhuma aba de período na cópia ainda. Confira o ID da planilha em ' +
          'Configurações → Planilhas e modelos e use o botão ↻.</p>'
        : '<div class="chips-f">' + abas.map(a =>
            '<button type="button" class="' + (Number(a.gid) === C.gid ? '' : 'sec') + ' sm" data-gid="' + e(a.gid) + '">' +
            e(a.nome) + ' <small>(' + e(a.n) + ')</small></button>').join('') + '</div>') +
      '</div>' +
      '<div class="card" id="cdCorpo"></div>';

    const q = s => el.querySelector(s);
    if (q('#cdRe')) q('#cdRe').onclick = function () { copiaEmSegundoPlano(this); };
    if (q('#cdImp')) q('#cdImp').onclick = () => imprimir();
    el.querySelectorAll('[data-gid]').forEach(b => b.addEventListener('click', () => {
      C.gid = Number(b.dataset.gid);
      C.st = ''; C.cp = ''; C.ac = false;
      lista();
    }));

    corpo();
  }

  /** O corpo: busca, ordem, filtros e a lista. */
  function corpo() {
    const box = el.querySelector('#cdCorpo');
    if (!box) return;
    const D = C.d;
    if (!C.gid) { box.innerHTML = ''; return; }
    if (!D) {
      box.innerHTML = '<p class="sub"><span class="spin"></span>Carregando…</p>' +
        '<div class="acs" style="justify-content:flex-start"><button type="button" class="sec sm" data-re>↻ Tentar de novo</button></div>';
      box.querySelector('[data-re]').onclick = () => lista();
      return;
    }

    const cont = D.contagens || {};
    box.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">' + e(D.aba || '') +
        ' <small>(' + e(D.total) + ' famílias' + (D.total > (D.itens || []).length ? ' · mostrando ' + (D.itens || []).length : '') + ')</small></h2></div>' +
      '<div class="row filtroL"><input id="cdQ" placeholder="Filtrar por nome, CPF, integrante." value="' + e(C.q) + '">' +
        '<span class="sub">Ordenar por</span><select id="cdOrd">' +
          [['', 'Ordem da planilha'], ['nome', 'Nome (A-Z)'], ['st', 'Status'], ['comp', 'Compareceu'], ['ef', 'Efeito']]
            .map(o => '<option value="' + o[0] + '"' + (C.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select></div>' +
      '<div class="chips-f" id="cdSt"></div><div class="chips-f" id="cdCp"></div>' +
      '<div id="cdL"></div>';

    const st = box.querySelector('#cdSt');
    const cp = box.querySelector('#cdCp');

    // STATUS e COMPARECEU: "TODOS" + cada valor da aba inteira (contado no banco).
    chips(st, 'STATUS', cont.status, C.st, v => { C.st = v; lista(); });
    chips(cp, 'COMPARECEU', cont.compareceu, C.cp, v => { C.cp = v; lista(); });

    // O acolhimento individual é um botão só, no fim da linha do STATUS (como no antigo).
    if (cont.acolh !== undefined) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = (C.ac ? '' : 'sec') + ' sm';
      b.title = 'Só as famílias com SIM em ACOLHIMENTO INDIVIDUAL';
      b.innerHTML = 'ACOLHIMENTO INDIVIDUAL <small>(' + e(cont.acolh) + ')</small>';
      b.onclick = () => { C.ac = !C.ac; lista(); };
      st.appendChild(b);
    }

    const qi = box.querySelector('#cdQ');
    let tq = 0;
    qi.addEventListener('input', () => {
      C.q = qi.value;
      clearTimeout(tq);
      tq = setTimeout(lista, 350);
    });
    qi.addEventListener('keydown', ev => { if (ev.key === 'Enter') { clearTimeout(tq); lista(); } });
    const so = box.querySelector('#cdOrd');
    so.onchange = () => { C.ord = so.value; lista(); };

    const L = box.querySelector('#cdL');
    const itens = D.itens || [];
    L.innerHTML = itens.length
      ? itens.map(itemHtml).join('')
      : '<p class="sub">Nada encontrado.</p>';
    L.querySelectorAll('[data-ed]').forEach(c => c.addEventListener('click', ev => {
      if (ev.target.closest('a,button')) return;
      editar(Number(c.dataset.ed));
    }));
    L.querySelectorAll('[data-wa]').forEach(a => a.addEventListener('click', ev => ev.stopPropagation()));
  }

  /** Os chips de um filtro: TODOS + os valores (o vazio aparece como EM BRANCO). */
  function chips(box, rotulo, mapa, atual, aoEscolher) {
    if (!box || !mapa) return;
    const ks = Object.keys(mapa).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const total = ks.reduce((n, k) => n + Number(mapa[k] || 0), 0);
    let h = '<small class="sub" style="align-self:center">' + e(rotulo) + ':</small>' +
      '<button type="button" class="' + (atual === '' ? '' : 'sec') + ' sm" data-v="">TODOS <small>(' + total + ')</small></button>';
    ks.forEach(k => {
      h += '<button type="button" class="' + (atual === k ? '' : 'sec') + ' sm" data-v="' + e(k) + '">' +
        e(k || 'EM BRANCO') + ' <small>(' + e(mapa[k]) + ')</small></button>';
    });
    box.innerHTML = h;
    box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => aoEscolher(b.dataset.v)));
  }

  /** Um cartão da lista (o que vira o cd do sistema antigo). */
  function itemHtml(x) {
    const D = C.d, cab = D.cab || [];
    const v = t => { const j = idx(cab, t); return j >= 0 ? String((x.dados || {})[cab[j]] || '').trim() : ''; };
    const nome = v('Nome do Responsável Familiar') || '(sem nome)';
    const jCpf = idxCpf(cab);
    const cpf = jCpf >= 0 ? String((x.dados || {})[cab[jCpf]] || '').trim() : '';
    const integ = v('Nome do Integrante');
    const ef = v('EFEITO');
    const st = v('STATUS');
    const cp = v('COMPARECEU');
    const pend = x.pend === 'esperando';
    return '<div class="cdIt" data-ed="' + e(x.linha) + '" title="Abrir para editar">' +
      '<div class="row"><div style="flex:1;min-width:0"><b>' + e(nome) + '</b><br>' +
        '<small>' + (cpf ? e(cpf) + ' · ' : '') + (integ ? 'integrante: ' + e(integ) + ' · ' : '') + e(ef || '') + '</small></div>' +
        (st ? '<span class="tg cond">' + e(st) + '</span>' : '') +
        (cp ? '<span class="tg' + (/^sim/i.test(cp) ? ' pf' : '') + '">compareceu: ' + e(cp) + '</span>' : '') +
        (pend ? '<span class="tg">⏳ indo para a planilha</span>' : '') +
        (x.wa ? '<a class="abrir wa" href="' + e(x.wa) + '" target="_blank" rel="noopener" data-wa="1">WhatsApp</a>' : '') +
      '</div>' +
      (x.pend === 'esperando' && x.pend_erro
        ? '<div class="cdCf">O ajudante não conseguiu gravar: ' + e(x.pend_erro) + '. Dá para corrigir na planilha e salvar de novo aqui.</div>'
        : '') +
      (x.conflito ? '<div class="cdCf">⚠ Não foi gravado na planilha: ' + e(x.conflito) + '</div>' : '') +
      '</div>';
  }

  // =====================================================================================
  // Editar uma família (o cdEd/cdSalva do antigo)
  // =====================================================================================

  function editar(linha) {
    const D = C.d;
    if (!D) return;
    const x = (D.itens || []).find(i => Number(i.linha) === linha);
    if (!x) return App.aviso('A lista mudou. Busque de novo.', 'err');
    const cab = D.cab || [];
    const dd = x.dados || {};
    const jMsg = idx(cab, 'MENSAGEM');
    const jNome = idx(cab, 'Nome do Responsável Familiar');

    const fixos = cab.map((h, j) => {
      if (!h || j === jMsg || ehEdit(h)) return '';
      const v = String(dd[h] || '').trim();
      if (!v) return '';
      return '<span><small>' + e(h) + '</small>' + e(v) + '</span>';
    }).join('');

    const campos = cab.map((h, j) => {
      if (!h || j === jMsg || !ehEdit(h)) return '';
      const v = String(dd[h] || '');
      const lista = (D.listas && D.listas[h]) || [];
      if (/^data da reuniao/.test(nrm(h))) {
        const m = /^(\d{1,2}\/\d{1,2}\/\d{4})(?:\s+(\d{1,2}:\d{2}))?/.exec(v.trim()) || [];
        return '<div><label>' + e(h) + '</label><div class="cdDH">' +
          '<input id="cdF' + j + '" value="' + e(m[1] || v) + '" placeholder="dd/mm/aaaa" maxlength="10" inputmode="numeric">' +
          '<input id="cdH' + j + '" type="time" value="' + e(m[2] || '') + '" title="Horário da reunião (opcional): fica guardado junto com a data">' +
        '</div></div>';
      }
      if (lista.length) {
        const tem = lista.some(o => nrm(o) === nrm(v));
        return '<div><label>' + e(h) + '</label><select id="cdF' + j + '"><option value=""></option>' +
          lista.map(o => '<option' + (nrm(o) === nrm(v) ? ' selected' : '') + '>' + e(o) + '</option>').join('') +
          (!tem && v ? '<option selected>' + e(v) + '</option>' : '') + '</select></div>';
      }
      if (/observ|acompanhamento|endere/i.test(h)) {
        return '<div><label>' + e(h) + '</label><textarea id="cdF' + j + '" rows="2">' + e(v) + '</textarea></div>';
      }
      const mascara = /^data/i.test(nrm(h));
      return '<div><label>' + e(h) + '</label><input id="cdF' + j + '" value="' + e(v) + '"' +
        (mascara ? ' placeholder="dd/mm/aaaa" maxlength="10" inputmode="numeric"' : '') + '></div>';
    }).join('');

    const j = App.janela('', true, true);
    j.el.innerHTML = '<h2>' + e(jNome >= 0 ? String(dd[cab[jNome]] || 'Família') : 'Família') +
        ' <small>(' + e(D.aba) + ' · linha ' + e(x.linha) + ')</small></h2>' +
      (x.conflito ? '<p class="sub" style="color:#8a6100">⚠ Na última gravação: ' + e(x.conflito) + '</p>' : '') +
      '<div class="cdFixo">' + (fixos || '<span class="sub">Sem dados de leitura.</span>') + '</div>' +
      '<div class="g2">' + campos + '</div>' +
      '<div class="acs">' +
        (x.wa ? '<a class="abrir wa" href="' + e(x.wa) + '" target="_blank" rel="noopener">Abrir WhatsApp</a>' : '') +
        '<button type="button" class="ok" data-salvar>Salvar</button>' +
        '<button type="button" class="sec" data-fechar>Cancelar</button>' +
      '</div>';

    // A máscara das datas (só quando a pessoa digita).
    j.el.querySelectorAll('input[id^="cdF"]').forEach(i => {
      if (/dd\/mm\/aaaa/.test(i.placeholder)) {
        i.addEventListener('input', () => { const v = maskData(i.value); if (v !== i.value) i.value = v; });
      }
    });
    j.el.querySelector('[data-fechar]').onclick = () => j.fechar();
    j.el.querySelector('[data-salvar]').onclick = function () { salvar(this, x, cab, j); };
  }

  function ehEdit(h) { return EDIT.indexOf(nrm(h)) >= 0; }

  /** O que está na janela agora (os campos editáveis, pelo título da planilha). */
  function lerCampos(raiz, cab) {
    const o = {};
    (cab || []).forEach((h, j) => {
      if (!h || !ehEdit(h)) return;
      const i = raiz.querySelector('#cdF' + j);
      if (!i) return;
      let v = i.value;
      const hr = raiz.querySelector('#cdH' + j);
      if (hr && hr.value && String(v).trim()) v = String(v).trim() + ' ' + hr.value;
      o[h] = v;
    });
    return o;
  }

  async function salvar(btn, x, cab, j) {
    const D = C.d;
    const campos = lerCampos(j.el, cab);
    const antes = {};
    Object.keys(campos).forEach(h => { antes[h] = String((x.dados || {})[h] == null ? '' : (x.dados || {})[h]); });
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      const r = await BD.rpc('cond_salvar', { p: {
        gid: C.gid, linha: x.linha,
        // O nome que a tela viu (pelo TÍTULO da coluna: "dados" é {título: valor}). O banco
        // confere e não grava se a linha virou outra pessoa na planilha.
        nome_atual: idxNome(cab) >= 0 ? String((x.dados || {})[cab[idxNome(cab)]] || '') : '',
        antes: antes, campos: campos
      } });
      App.aviso((r && r.mensagem) || 'Salvo.', 'ok');
      j.fechar();
      await lista();
      const no = (C.d && (C.d.itens || [])).find(i => Number(i.linha) === Number(x.linha));
      if (no && no.conflito) App.aviso('A planilha não aceitou: ' + no.conflito, 'err');
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  function idxNome(cab) { const j = idx(cab, 'Nome do Responsável Familiar'); return j; }

  // =====================================================================================
  // Imprimir: convocação e lista de presença (um botão só, como no antigo)
  // =====================================================================================

  async function imprimir() {
    if (!C.d) return;
    if (!presD) {
      const r = await App.tarefa(() => BD.rpc('presenca_dados'));
      if (r === undefined) return;
      presD = r || { tecnicos: [], modelo: false };
      if (!C.t1) C.t1 = String(((App.ctx() || {}).usuario || {}).nome || '').toUpperCase();
    }
    const n = (C.d.itens || []).length;
    const tec = presD.tecnicos || [];
    const j = App.janela('', true);
    j.el.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">Imprimir</h2><button type="button" class="ghost" data-x>✕</button></div>' +
      '<div class="slot"><b>📢 Convocação</b>' +
        '<p class="sub" style="margin:4px 0 8px">Recortes para quem não recebeu pelo WhatsApp ' +
        '(STATUS preenchido e diferente de ENVIADO / OUTRA ABRANGENCIA). Ao gerar, o STATUS vira ' +
        'CONVOCAÇÃO.</p>' +
        '<div class="acs" style="justify-content:flex-start;margin:0">' +
          '<button type="button" class="sm" data-conv="0">Convocação geral</button>' +
          '<button type="button" class="sec sm" data-conv="1">Acolhimento individual</button>' +
        '</div></div>' +
      '<div class="slot"><b>📋 Lista de presença</b>' +
        '<p class="sub" style="margin:4px 0 8px">As ' + e(n) + ' família' + (n === 1 ? '' : 's') +
        ' que estão na tela (respeita os filtros). Sai pelo mesmo modelo do Google Docs da lista das ' +
        'reuniões, uma lista por dia de reunião, com duas assinaturas no fim.' +
        (presD.modelo ? '' : ' <b>O modelo da lista está vazio:</b> a lista sai em HTML, para ' +
          'imprimir pelo navegador (preencha o modelo em Configurações → Planilhas e modelos).') + '</p>' +
        '<datalist id="cdTl">' + tec.map(t => '<option value="' + e(t.nome) + '">').join('') + '</datalist>' +
        '<div class="g2"><div><label>Técnico 1</label><input id="cdT1" list="cdTl" value="' + e(C.t1 || '') + '" placeholder="Escolha ou digite"></div>' +
        '<div><label>Técnico 2 <small style="font-weight:400">(opcional)</small></label><input id="cdT2" list="cdTl" value="' + e(C.t2 || '') + '" placeholder="Escolha ou digite"></div></div>' +
        '<p class="sub" style="margin:2px 0 6px">Vazio = linha para escrever à mão.</p>' +
        '<label>Linhas em branco no fim de cada dia</label>' +
        '<input id="cdBr" type="number" min="0" max="40" value="' + e(C.br) + '" style="max-width:120px">' +
        '<div class="acs" style="justify-content:flex-start;margin:6px 0 0">' +
          '<button type="button" class="sm" data-pres>Gerar lista de presença</button>' +
        '</div></div>';

    j.el.querySelector('[data-x]').onclick = () => j.fechar();
    j.el.querySelectorAll('[data-conv]').forEach(b => b.addEventListener('click', () => {
      C.t1 = String((j.el.querySelector('#cdT1') || {}).value || '').trim().toUpperCase();
      C.t2 = String((j.el.querySelector('#cdT2') || {}).value || '').trim().toUpperCase();
      C.br = Math.max(0, Math.min(40, parseInt((j.el.querySelector('#cdBr') || {}).value, 10) || 0));
      convoca(j, b.dataset.conv === '1');
    }));
    j.el.querySelector('[data-pres]').onclick = function () { presencaOk(this, j); };
  }

  // ---------- A convocação ----------

  async function convoca(j, acolh) {
    const r = await App.tarefa(() => BD.rpc('cond_convocacao', { p: { gid: C.gid, acolh: acolh ? 'true' : '' } }));
    if (r === undefined) return;
    const d = r || { familias: [] };
    d.acolh = !!acolh;
    const fams = d.familias || [];
    const box = j.el.querySelector('#cdCv') || (function () {
      const x = document.createElement('div');
      x.id = 'cdCv';
      j.el.appendChild(x);
      return x;
    })();

    box.innerHTML =
      '<div class="slot"><div class="chips-f" style="margin:4px 0 6px">' +
        '<button type="button" class="' + (acolh ? 'sec' : '') + ' sm" data-ac="0">Convocação geral</button>' +
        '<button type="button" class="' + (acolh ? '' : 'sec') + ' sm" data-ac="1">Acolhimento individual (separado)</button>' +
      '</div>' +
      '<p class="sub">' + (acolh
        ? 'Só as famílias com <b>SIM</b> em ACOLHIMENTO INDIVIDUAL'
        : 'Famílias sem SIM em ACOLHIMENTO INDIVIDUAL (essas têm a convocação separada, no botão acima)') +
        ', com STATUS preenchido e diferente de ENVIADO / OUTRA ABRANGENCIA. Ao gerar, o STATUS das ' +
        'marcadas vira <b>CONVOCAÇÃO</b>.</p>' +
      (d.total && d.total > fams.length
        ? '<p class="sub" style="color:#b00020">Esta aba tem <b>' + e(d.total) + '</b> famílias para convocar; ' +
          'a janela mostra as primeiras <b>' + e(fams.length) + '</b>. Imprima estas e marque as outras ' +
          'na planilha (ou fale com o Adm).</p>'
        : '') +
      (fams.length
        ? '<div class="g2"><div><label>Horário <small style="font-weight:400">(só para quem não tem horário na coluna J)</small></label>' +
            '<input id="cvH" value="' + e(C.hora) + '" maxlength="5" inputmode="numeric"></div>' +
          '<div><label>Data (vazio = a da coluna J de cada família)</label>' +
            '<input id="cvD" placeholder="dd/mm/aaaa" maxlength="10" inputmode="numeric"></div></div>' +
          '<label class="ck"><input type="checkbox" id="cvLst"' + (C.lst ? ' checked' : '') + '>Incluir no final a lista em tabela (nome, crianças, endereço e espaço para anotar à mão)</label>' +
          '<label class="ck"><input type="checkbox" checked data-marcar>Marcar todas (' + fams.length + ')</label>' +
          '<div class="cdCvL">' +
            fams.map((f, k) => '<label class="ck"><input type="checkbox" class="cvF" value="' + k + '" checked>' +
              '<span><b>' + e(f.nome) + '</b> <small class="sub">· ' + e(f.status) + ' · ' + e(f.efeito || 'sem efeito') +
              ' · ' + e((f.criancas || []).join(', ')) + (f.end ? '' : ' · <b style="color:#b00020">sem endereço</b>') +
              '</small></span></label>').join('') +
          '</div>' +
          '<div class="acs"><button type="button" class="ok" data-gerar>🖨 Gerar convocações</button>' +
            '<button type="button" class="sec" data-fechar>Cancelar</button></div>'
        : '<p>Nenhuma família para convocar nesta aba.</p><div class="acs">' +
            '<button type="button" class="sec" data-fechar>Fechar</button></div>') +
      '</div>';

    box.querySelectorAll('[data-ac]').forEach(b => b.addEventListener('click', () => convoca(j, b.dataset.ac === '1')));
    box.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => j.fechar()));
    const dm = box.querySelector('[data-marcar]');
    if (dm) dm.onchange = () => box.querySelectorAll('.cvF').forEach(c => { c.checked = dm.checked; });
    const dv = box.querySelector('#cvD');
    if (dv) dv.addEventListener('input', () => { const v = maskData(dv.value); if (v !== dv.value) dv.value = v; });
    const bg = box.querySelector('[data-gerar]');
    if (bg) bg.onclick = function () { convGerar(this, box, d); };
  }

  async function convGerar(btn, box, d) {
    const sel = Array.from(box.querySelectorAll('.cvF:checked')).map(c => d.familias[Number(c.value)]).filter(Boolean);
    if (!sel.length) return App.aviso('Marque pelo menos uma família.', 'err');
    const hora = String((box.querySelector('#cvH') || {}).value || '').trim();
    const data = String((box.querySelector('#cvD') || {}).value || '').trim();
    const lst = !!(box.querySelector('#cvLst') || {}).checked;
    C.hora = hora || '14:00';
    C.lst = lst;

    // A lista em tabela (opcional, no fim): nome com as crianças, endereço, reunião e anotações.
    const tab = lst ? '<div class="lst"><h3>Lista de convocação - ' + e(d.aba) +
        (d.acolh ? ' - acolhimento individual' : '') + '</h3>' +
      '<table><tr><th style="width:4%">Nº</th><th style="width:30%">Nome (crianças)</th>' +
        '<th style="width:28%">Endereço</th><th style="width:11%">Reunião</th><th>Anotações</th></tr>' +
      sel.map((f, k) => {
        const dh = convDH(f, hora, data);
        return '<tr><td>' + (k + 1) + '</td><td><b>' + e(String(f.nome).toUpperCase()) + '</b>' +
          ((f.criancas || []).length ? ' (' + e(f.criancas.join(', ')) + ')' : '') + '</td>' +
          '<td>' + e(f.end || '') + '</td><td>' + e(dh.filter(Boolean).join(' ')) + '</td><td></td></tr>';
      }).join('') + '</table></div>' : '';

    const html = pagina('<style>' +
      '@page{size:A4;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;margin:0;color:#000}' +
      '.cv{border:1.5px dashed #555;padding:8px 12px;margin:0 0 8mm;page-break-inside:avoid;break-inside:avoid}' +
      '.cv p{margin:4px 0;line-height:1.3}.cv .t{font-weight:bold;font-size:11.5pt}' +
      '.cab{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #ccc;padding-bottom:4px;margin-bottom:6px}' +
      '.cab img{height:22px;width:auto}.lst{page-break-before:always;break-before:page}' +
      '.lst h3{margin:6px 0 8px;font-size:12pt}.lst table{width:100%;border-collapse:collapse;font-size:9.5pt}' +
      '.lst th,.lst td{border:1px solid #444;padding:5px 6px;text-align:left;vertical-align:top}' +
      '.lst td{height:42px}.lst tr{page-break-inside:avoid;break-inside:avoid}' +
      '</style>', sel.map(f => convTexto(f, hora, data, cabecalho())).join('') + tab);

    imprimirHtml(html);

    // Ao gerar, as linhas impressas viram CONVOCAÇÃO (dá para trocar depois na planilha).
    const linhas = [], nomes = {};
    sel.forEach(f => (f.linhas || []).forEach(l => {
      linhas.push(l);
      nomes[l] = String((C.d.itens || []).filter(i => Number(i.linha) === Number(l))
        .map(i => { const j = idxNome(C.d.cab || []); return j >= 0 ? ((i.dados || {})[C.d.cab[j]] || '') : ''; })[0] || f.nome);
    }));
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Marcando…';
    try {
      const r = await BD.rpc('cond_conv_marcar', { p: { gid: C.gid, linhas: linhas, nomes: nomes } });
      App.aviso((r && r.mensagem) || 'Convocação marcada.', 'ok');
      ((r && r.avisos) || []).forEach(t => App.aviso(t, 'err'));
      await lista();
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  /** O cabeçalho pequeno de cada convocação: o símbolo do CRAS (o mesmo da tela). */
  function cabecalho() {
    return '<div class="cab"><span class="cras">' +
      (typeof Marca !== 'undefined' ? Marca.html(false) : '') +
      '<span><b>CRAS</b><br><small>JARDIM BRASÍLIA</small></span></span></div>';
  }

  // ---------- A lista de presença ----------

  function presencaOk(btn, j) {
    C.t1 = String((j.el.querySelector('#cdT1') || {}).value || '').trim().toUpperCase();
    C.t2 = String((j.el.querySelector('#cdT2') || {}).value || '').trim().toUpperCase();
    C.br = Math.max(0, Math.min(40, parseInt((j.el.querySelector('#cdBr') || {}).value, 10) || 0));
    presenca(btn);
  }

  async function presenca(btn) {
    if (!C.d) return;
    const fams = familiasPres(C.d.itens || [], C.d.cab || []);
    if (!fams.length) return App.aviso('Nenhuma família na tela para a lista.', 'err');
    const dias = diasDe(fams);
    const modelo = !!(presD && presD.modelo);
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Gerando…';
    try {
      if (modelo) {
        const pedido = pedidoPresenca(dias, C.d.aba, C.t1, C.t2, C.br);
        const r = await BD.ajudante('presencaGerar', pedido);
        if (r && Array.isArray(r.pdf64s) && r.pdf64s.length > 1) mostraPdfs(r, dias);
        else if (r) Form.mostrarPdf(r, 'Lista de presença - Condicionalidade');
      } else {
        imprimirHtml(htmlLista(dias, C.d.aba, C.t1, C.t2));
      }
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  /** Uma lista por dia: uma janela com um botão para cada PDF (o Chrome mostra um por vez). */
  function mostraPdfs(r, dias) {
    const j = App.janela('', true);
    j.el.innerHTML = '<h2>Lista de presença</h2>' +
      '<p class="sub">Saiu uma lista por dia de reunião. Abra e imprima uma de cada vez.</p>' +
      '<div class="cdPdfs">' +
        r.pdf64s.map((p, k) => '<button type="button" class="sec" data-pdf="' + k + '">🖨 ' +
          e(dias[k] ? dias[k].dia + ' (' + dias[k].fams.length + ' famílias)' : 'Dia ' + (k + 1)) + '</button>').join('') +
      '</div>' +
      '<div class="acs"><button type="button" class="sec" data-fechar>Fechar</button></div>';
    j.el.querySelector('[data-fechar]').onclick = () => j.fechar();
    j.el.querySelectorAll('[data-pdf]').forEach(b => b.addEventListener('click', () => {
      const k = Number(b.dataset.pdf);
      Form.mostrarPdf({ pdf64: r.pdf64s[k], nomeArq: r.nomeArq }, 'Lista de presença - ' +
        (dias[k] ? dias[k].dia : 'dia ' + (k + 1)));
    }));
  }

  /** A lista em HTML (quando o modelo do Docs não está preenchido) — a do sistema antigo. */
  function htmlLista(dias, aba, t1, t2) {
    const U = s => String(s || '').toUpperCase();
    const cab = '<table class="cab"><tr><td style="width:58%">' +
      (typeof Marca !== 'undefined' ? Marca.html(false) : '') +
      '</td><td class="end">DIRETORIA DE<br>PROTEÇÃO SOCIAL À FAMÍLIA<br>CRAS Jardim Brasília<br>' +
      'Rua Globo, 515 - B. Jardim Brasília<br>CEP: 38401-416 &nbsp; Fone: (34) 3255-6066</td></tr></table>';
    const pag = dias.map(d =>
      '<div class="dia">' + cab +
        '<h2>LISTA DE PRESENÇA - CONDICIONALIDADE BOLSA FAMÍLIA</h2>' +
        '<p class="sub2">Reunião: <b>' + e(d.dia) + '</b>' + (d.horas.length ? ' às ' + e(d.horas.join(', ')) : '') +
          ' · Período: ' + e(aba) + ' · ' + d.fams.length + ' família' + (d.fams.length === 1 ? '' : 's') + '</p>' +
        '<p class="tec">Técnico 1: <b>' + e(t1 || LN) + '</b> &nbsp; &nbsp; Técnico 2: <b>' + e(t2 || LN) + '</b></p>' +
        '<table class="pres"><tr><th style="width:4%">Nº</th><th style="width:33%">Nome (crianças)</th>' +
          '<th style="width:33%">Endereço / Telefone</th><th>Assinatura</th></tr>' +
          d.fams.map((f, i) => '<tr><td>' + (i + 1) + '</td><td><b>' + e(U(f.nome)) + '</b>' +
            (f.cri.length ? ' (' + e(U(f.cri.join(', '))) + ')' : '') +
            (f.hora && d.horas.length > 1 ? '<br><small>' + e(f.hora) + '</small>' : '') + '</td>' +
            '<td>' + e(U(f.end)) + (f.tel ? '<br>Tel.: ' + e(f.tel) : '') + '</td><td></td></tr>').join('') +
        '</table>' +
        '<div class="ass"><div>______________________________________<br>Técnico(a) responsável</div>' +
          '<div>______________________________________<br>Técnico(a) responsável</div></div>' +
        '<p class="dt">Data: ____/____/________</p></div>').join('');
    return pagina('<style>' +
      '@page{size:A4;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;margin:0;color:#000}' +
      '.dia{page-break-before:always;break-before:page}.dia:first-child{page-break-before:auto;break-before:auto}' +
      '.cab{width:100%;border-collapse:collapse;margin-bottom:8px}.cab td{vertical-align:middle;padding:0}' +
      '.cab svg{width:120px;height:auto}.cab .end{text-align:center;font-family:"Times New Roman",serif;font-size:10pt;line-height:1.25}' +
      'h2{font-size:12.5pt;text-align:center;margin:8px 0 2px}.sub2{text-align:center;margin:0 0 8px;font-size:9.5pt}' +
      '.pres{width:100%;border-collapse:collapse;font-size:9.5pt}' +
      '.pres th,.pres td{border:1px solid #333;padding:5px 6px;text-align:left;vertical-align:top}' +
      '.pres th{background:#e8e8e8}.pres td{height:34px}.pres tr{page-break-inside:avoid;break-inside:avoid}' +
      '.tec{text-align:center;margin:0 0 8px;font-size:10pt}' +
      '.ass{display:flex;justify-content:space-around;gap:20px;align-items:flex-end;margin-top:38px;font-size:10pt}' +
      '.ass div{text-align:center}.dt{text-align:right;margin:14px 0 0;font-size:10pt}' +
      '</style>', pag);
  }

  /** Uma página HTML pronta para imprimir (abre a janela de impressão do navegador). */
  function pagina(css, corpo) {
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Condicionalidade</title>' +
      css + '</head><body>' + corpo + '</body></html>';
  }

  /** Abre a janela de impressão. Se o navegador bloquear, avisa (o mesmo recurso da reunião). */
  function imprimirHtml(html) {
    let w = null;
    try { w = window.open('', '_blank'); } catch (err) { w = null; }
    if (!w) return App.aviso('O navegador bloqueou a janela da impressão. Libere a janela e tente de novo.', 'err');
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch (err) { } }, 400);
  }

  // =====================================================================================
  // Registro na aba Acompanhamento
  // =====================================================================================
  Acomp.registrar({
    id: 'cond',
    titulo: 'Condicionalidade',
    pode: u => ((u && u.funcoes) || []).indexOf('COND') >= 0,
    abrir: abrir
  });

  return {
    nrm: nrm, idx: idx, idxCpf: idxCpf, cpf11: cpf11, maskData: maskData, efPeso: efPeso,
    convDH: convDH, motivoConv: motivoConv, fimConv: fimConv, convTexto: convTexto,
    familiasPres: familiasPres, diasDe: diasDe, dn: dn, pedidoPresenca: pedidoPresenca
  };
})();
