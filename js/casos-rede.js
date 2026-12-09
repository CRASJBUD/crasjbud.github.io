/* =====================================================================================
   casos-rede.js — PARTE 9b: a tela dos Casos de rede (Acompanhamento → Casos de rede),
   para quem tem a função CASOS.
   É o rCr/crAba/crLista/crNovo/crOrigem/crEd/crSalva/crLimpa/crSuas do sistema antigo
   (Index.html antigo ~2176–2210), com os mesmos nomes, filtros e ordem — mas lendo a CÓPIA
   da planilha no banco (rápido, não abre planilha nenhuma).
   Como funciona (o mesmo combinado da Unipessoal e da Condicionalidade):
     • o ajudante lê a planilha da equipe de 15 em 15 min (e no botão "↻ Ler a planilha de
       novo"): as abas de técnico, as colunas pelo título, a linha inteira e a nota da
       coluna do Nº do prontuário;
     • salvar grava na cópia na hora e deixa um aviso para o ajudante escrever na planilha
       em até 1 minuto; enquanto isso o cartão mostra "⏳ indo para a planilha";
     • se alguém mudou a mesma célula direto na planilha nesse meio tempo, a PLANILHA vence:
       o campo não é gravado e o cartão mostra o aviso amarelo;
     • GERAL e ATIVOS são visões montadas no banco a partir das abas de técnico: clicar num
       caso delas abre a edição na aba do técnico de origem;
     • depois de salvar, o ajudante confere o PRONTUÁRIO SUAS (que agora está no banco) e
       remonta GERAL, ATIVOS e ESTATÍSTICAS, como o script da planilha faria.
   ===================================================================================== */
const Casos = (() => {
  const e = App.esc;

  // Os 10 campos de uma linha (o CR_MAPA do sistema antigo). A ORDEM é a das colunas.
  const MAPA = ['DATA RECEBIDA', 'PRAZO', 'INSTITUICAO', 'RESPONSAVEL FAMILIAR',
    'TECNICO RESPONSAVEL', 'NUMERO PRONTUARIO', 'SITUACAO', 'ABERTURA PRONTUARIO',
    'RESPOSTA', 'DATA DE DESLIGAMENTO'];

  // O rótulo bonito de cada campo (a planilha tem os títulos sem acento).
  const ROT = {
    'DATA RECEBIDA': 'Data recebida',
    'PRAZO': 'Prazo',
    'INSTITUICAO': 'Instituição',
    'RESPONSAVEL FAMILIAR': 'Responsável familiar',
    'TECNICO RESPONSAVEL': 'Técnico responsável',
    'NUMERO PRONTUARIO': 'Número do prontuário',
    'SITUACAO': 'Situação',
    'ABERTURA PRONTUARIO': 'Abertura do prontuário',
    'RESPOSTA': 'Resposta',
    'DATA DE DESLIGAMENTO': 'Data de desligamento'
  };

  const VIS = ['GERAL', 'ATIVOS'];

  // ---------- estado ----------
  const C = {
    ini: null, d: null, seq: 0,
    gid: 0, visao: '',            // visao = '' (aba de técnico) | 'GERAL' | 'ATIVOS'
    q: '', fs: '', ord: '',
    novoGid: 0,
    est: 0                        // posição da aba escolhida nas estatísticas (só para o título)
  };
  let el = null, recopiando = false, ultRecopia = 0, timer = 0;

  // =====================================================================================
  // Funções puras (testadas no Node — teste-9b.js)
  // =====================================================================================

  /** Texto sem acento, sem maiúscula e com um espaço só (a mesma regra do servidor). */
  function nrm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/\s+/g, ' ').trim();
  }

  /** dd/mm/aaaa enquanto a pessoa digita. */
  function maskData(v) {
    const d = String(v == null ? '' : v).replace(/\D/g, '').slice(0, 8);
    if (d.length <= 2) return d;
    if (d.length <= 4) return d.slice(0, 2) + '/' + d.slice(2);
    return d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4);
  }

  /** Data em dd/mm/aaaa só para comparar ("4/12/2026" = "04/12/2026"). */
  function dataTxt(v) {
    const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    return m ? ('0' + m[1]).slice(-2) + '/' + ('0' + m[2]).slice(-2) + '/' + m[3] : s;
  }

  /** O campo é de data? */
  function ehData(k) {
    const n = nrm(k);
    return /^DATA/.test(n) || /^PRAZO/.test(n) || /^ABERTURA/.test(n);
  }

  /** A data da linha para o cartão (dd/mm/aaaa ou vazio). */
  function dtCard(v) {
    return ehData('DATA RECEBIDA') ? dataTxt(v) : String(v || '');
  }

  /** O nome do técnico de uma estatística (com o total no fim). */
  function somaEst(est) {
    const t = { tecnico: 'TOTAL', ativo: 0, desligado: 0, nao_abriu: 0, nao_encontrado: 0, sem_situacao: 0, total: 0 };
    (est || []).forEach(x => {
      t.ativo += Number(x.ativo) || 0;
      t.desligado += Number(x.desligado) || 0;
      t.nao_abriu += Number(x.nao_abriu) || 0;
      t.nao_encontrado += Number(x.nao_encontrado) || 0;
      t.sem_situacao += Number(x.sem_situacao) || 0;
      t.total += Number(x.total) || 0;
    });
    return t;
  }

  // =====================================================================================
  // Abrir e carregar
  // =====================================================================================

  function abrir(elemento) {
    el = elemento;
    el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando os Casos de rede…</div>';
    inicio(true);
  }

  async function inicio(pedirCopia) {
    const r = await App.tarefa(() => BD.rpc('cr_inicio'));
    if (!el || !el.isConnected) return;
    if (r === undefined) {
      el.innerHTML = '<div class="card"><p class="sub">Não consegui abrir os Casos de rede.</p>' +
        '<div class="acs" style="justify-content:flex-start"><button type="button" data-re>↻ Tentar de novo</button></div></div>';
      el.querySelector('[data-re]').onclick = () => abrir(el);
      return;
    }
    C.ini = r;
    const abas = r.abas || [];
    if (C.visao && VIS.indexOf(C.visao) >= 0) {
      // A visão GERAL/ATIVOS continua.
    } else if (!abas.some(a => Number(a.gid) === C.gid)) {
      C.visao = abas.length ? '' : 'GERAL';
      C.gid = abas.length ? Number(abas[0].gid) : 0;
    }
    if (!C.novoGid) C.novoGid = C.gid || (abas[0] ? Number(abas[0].gid) : 0);
    if (pedirCopia) copiaEmSegundoPlano();
    await lista();
  }

  /** Pede ao ajudante uma leitura nova da planilha, no máximo 1 vez por minuto (o botão força). */
  async function copiaEmSegundoPlano(btn) {
    const mudo = !btn;
    if (recopiando) return;
    if (mudo && Date.now() - ultRecopia < 60000) return;
    recopiando = true;
    ultRecopia = Date.now();
    const txt = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Lendo a planilha…'; }
    try {
      const r = await BD.ajudante('alertasRecopiar', { qual: 'CASOS' });
      if (!mudo && r && r.aviso) App.aviso(r.aviso, 'ok');
      if (el && el.isConnected) {
        const ri = await App.tarefa(() => BD.rpc('cr_inicio'));
        if (ri) C.ini = ri;
        await lista();
      }
    } catch (err) {
      if (!mudo) App.aviso((err && err.message) || String(err), 'err');
    } finally {
      recopiando = false;
      if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  async function lista() {
    if (!C.visao && !C.gid) { desenha(); return; }
    const meu = ++C.seq;
    let r;
    try {
      r = await App.tarefa(() => BD.rpc('cr_listar', { p: {
        visao: C.visao, gid: C.gid, q: C.q, situacao: C.fs, ordem: C.ord, limite: 300
      } }));
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
      return;
    }
    if (meu !== C.seq || !el || !el.isConnected) return;
    if (r === undefined) { C.d = null; desenha(); return; }
    C.d = r;
    desenha();
  }

  // =====================================================================================
  // A tela
  // =====================================================================================

  function desenha() {
    if (!el) return;
    const ini = C.ini || { abas: [], est: [] };
    const abas = ini.abas || [];
    const est = ini.est || [];
    const tot = somaEst(est);

    el.innerHTML =
      '<div class="card"><div class="row"><h2 style="margin:0;flex:1">Casos de rede</h2>' +
        '<button type="button" id="crNovo">＋ Novo caso</button>' +
        '<button type="button" class="sec sm" id="crSuas" title="Confere o PRONTUÁRIO SUAS em todas as abas (pode levar um minuto)">Consultar SUAS em todas</button>' +
        '<button type="button" class="sec sm" id="crRe" title="Ler a planilha dos Casos de rede de novo">↻ Ler a planilha de novo</button>' +
      '</div>' +
      '<p class="sub">Preenchido pela gestão. O que for salvo aqui já confere o PRONTUÁRIO SUAS (Nº e situação) e atualiza GERAL, ATIVOS e ESTATÍSTICAS. O relatório novo é tratado pelo script da planilha; o sistema lê a cópia.' +
        (ini.copia_em ? ' Cópia da planilha: ' + e(ini.copia_em) + '.' : ' A cópia ainda não chegou.') +
      '</p>' +
      (est.length
        ? '<div class="etabw"><table class="etab crEst"><tr><th class="fix">TÉCNICO</th>' +
            '<th>ATIVOS</th><th>DESLIGADOS</th><th>NÃO ABRIU</th><th>NÃO ENCONTRADO</th><th>SEM SITUAÇÃO</th><th>TOTAL</th></tr>' +
            est.map(x => '<tr><th class="fix">' + e(x.tecnico) + '</th>' +
              '<td>' + e(x.ativo) + '</td><td>' + e(x.desligado) + '</td><td>' + e(x.nao_abriu) + '</td>' +
              '<td>' + e(x.nao_encontrado) + '</td><td>' + e(x.sem_situacao) + '</td><td><b>' + e(x.total) + '</b></td></tr>').join('') +
            '<tr><th class="fix">' + e(tot.tecnico) + '</th><td><b>' + e(tot.ativo) + '</b></td>' +
              '<td><b>' + e(tot.desligado) + '</b></td><td><b>' + e(tot.nao_abriu) + '</b></td>' +
              '<td><b>' + e(tot.nao_encontrado) + '</b></td><td><b>' + e(tot.sem_situacao) + '</b></td>' +
              '<td><b>' + e(tot.total) + '</b></td></tr>' +
          '</table></div>'
        : '') +
      '<div class="chips-f" style="margin-top:12px">' +
        abas.map(a => '<button type="button" class="' + (C.visao === '' && Number(a.gid) === C.gid ? '' : 'sec') + ' sm" data-gid="' + e(a.gid) + '">' +
          e(a.nome) + ' <small>(' + e(a.casos) + ')</small></button>').join('') +
        VIS.map(v => '<button type="button" class="' + (C.visao === v ? '' : 'sec') + ' sm" data-vis="' + v + '">📊 ' + v + '</button>').join('') +
      '</div></div>' +
      '<div class="card" id="crCorpo"></div>';

    const q = s => el.querySelector(s);
    q('#crNovo').onclick = () => novo();
    q('#crSuas').onclick = function () { consultarTudo(this); };
    q('#crRe').onclick = function () { copiaEmSegundoPlano(this); };
    el.querySelectorAll('[data-gid]').forEach(b => b.addEventListener('click', () => {
      C.visao = ''; C.gid = Number(b.dataset.gid); C.fs = '';
      lista();
    }));
    el.querySelectorAll('[data-vis]').forEach(b => b.addEventListener('click', () => {
      C.visao = b.dataset.vis; C.gid = 0; C.fs = '';
      lista();
    }));

    corpo();
  }

  function corpo() {
    const box = el.querySelector('#crCorpo');
    if (!box) return;
    const D = C.d;
    if (!C.visao && !C.gid) { box.innerHTML = ''; return; }
    if (!D) {
      box.innerHTML = '<p class="sub"><span class="spin"></span>Carregando…</p>' +
        '<div class="acs" style="justify-content:flex-start"><button type="button" class="sec sm" data-re>↻ Tentar de novo</button></div>';
      box.querySelector('[data-re]').onclick = () => lista();
      return;
    }

    const cont = D.contagens || {};
    const ks = Object.keys(cont);
    const totalCont = ks.reduce((n, k) => n + Number(cont[k] || 0), 0);
    const semNome = D.visao !== 'ABAS';

    box.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">' + e(D.aba || '') +
        ' <small>(' + e(D.total) + ' caso' + (D.total === 1 ? '' : 's') +
        (D.total > (D.itens || []).length ? ' · mostrando ' + (D.itens || []).length : '') + ')</small></h2>' +
        (semNome ? '<small class="sub">montada sozinha — clique num caso para editar na aba do técnico</small>' : '') +
      '</div>' +
      '<div class="row filtroL"><input id="crQ" placeholder="Filtrar por nome, nº, instituição." value="' + e(C.q) + '">' +
        '<span class="sub">Ordenar por</span><select id="crOrd">' +
          [['', 'Ordem da planilha'], ['dr', 'Recebido: mais antigo'], ['dr-', 'Recebido: mais novo'],
           ['nome', 'Nome (A-Z)'], ['sit', 'Situação']]
            .map(o => '<option value="' + o[0] + '"' + (C.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select></div>' +
      (ks.length > 1
        ? '<div class="chips-f" id="crSit"><small class="sub" style="align-self:center">SITUAÇÃO:</small>' +
            '<button type="button" class="' + (C.fs === '' ? '' : 'sec') + ' sm" data-v="">Todas <small>(' + totalCont + ')</small></button>' +
            ks.sort((a, b) => a.localeCompare(b, 'pt-BR')).map(k =>
              '<button type="button" class="' + (C.fs === k ? '' : 'sec') + ' sm" data-v="' + e(k) + '">' +
                e(k) + ' <small>(' + e(cont[k]) + ')</small></button>').join('') +
          '</div>'
        : '<div class="chips-f" id="crSit"></div>') +
      '<div id="crL"></div>';

    const qi = box.querySelector('#crQ');
    let tq = 0;
    qi.addEventListener('input', () => {
      C.q = qi.value;
      clearTimeout(tq);
      tq = setTimeout(lista, 350);
    });
    qi.addEventListener('keydown', ev => { if (ev.key === 'Enter') { clearTimeout(tq); lista(); } });
    box.querySelector('#crOrd').onchange = function () { C.ord = this.value; lista(); };
    box.querySelectorAll('#crSit [data-v]').forEach(b => b.addEventListener('click', () => {
      C.fs = b.dataset.v; lista();
    }));

    const L = box.querySelector('#crL');
    const itens = D.itens || [];
    L.innerHTML = itens.length ? itens.map(itemHtml).join('') : '<p class="sub">Nenhum caso.</p>';
    L.querySelectorAll('[data-g]').forEach(c => c.addEventListener('click', () => {
      const g = Number(c.dataset.g), l = Number(c.dataset.l);
      const x = itens.find(i => Number(i.gid) === g && Number(i.linha) === l);
      if (!x) return;
      if (x.novo) return App.aviso('Este caso ainda está indo para a planilha. Espere o ⏳ sumir.', 'ok');
      editar(x);
    }));
  }

  /** Um cartão da lista (o .cd do crLista antigo). */
  function itemHtml(x) {
    const d = x.dados || {};
    const nome = String(d['RESPONSAVEL FAMILIAR'] || '').trim() || '(sem responsável)';
    const dr = String(d['DATA RECEBIDA'] || '').trim();
    const inst = String(d['INSTITUICAO'] || '').trim();
    const num = String(d['NUMERO PRONTUARIO'] || '').trim();
    const st = String(x.situacao || '').trim();
    return '<div class="cdIt" data-g="' + e(x.gid) + '" data-l="' + e(x.linha) + '" title="' +
        (x.novo ? 'Ainda indo para a planilha' : 'Abrir para editar') + '">' +
      '<div class="row"><div style="flex:1;min-width:0"><b>' + e(nome) + '</b><br>' +
        '<small>' + (dr ? 'recebido ' + e(dtCard(dr)) + ' · ' : '') +
          (inst ? e(inst) + ' · ' : '') +
          (num ? 'nº ' + e(num) : 'sem nº') + ' · linha ' + (x.linha || '—') +
          (x.novo ? ' · <b>caso novo</b>' : '') + '</small></div>' +
        (st ? '<span class="tg' + (/^ATIVO/i.test(nrm(st)) ? ' pf' : '') + '">' + e(st) + '</span>' : '') +
        (x.pend === 'esperando' ? '<span class="tg">⏳ indo para a planilha</span>' : '') +
      '</div>' +
      (x.conflito ? '<div class="cdCf">⚠ Não foi gravado na planilha: ' + e(x.conflito) + '</div>' : '') +
      '</div>';
  }

  // =====================================================================================
  // Editar / novo caso
  // =====================================================================================

  function novo() {
    const abas = (C.ini && C.ini.abas) || [];
    if (!abas.length) return App.aviso('Não há aba de técnico na cópia ainda. Use o botão ↻.', 'err');
    C.novoGid = C.gid || (abas[0] ? Number(abas[0].gid) : 0);
    editar({ gid: C.novoGid, linha: 0, dados: {}, nota: '' });
  }

  /**
   * A janela do caso. x = {gid, aba, linha, dados, nota, conflito}; linha 0 = caso novo.
   * No caso novo aparece a escolha do técnico (a aba onde ele vai ficar), como no antigo.
   */
  function editar(x) {
    const novoCaso = !Number(x.linha);
    const ini = C.ini || { abas: [], situacoes: [] };
    const abas = ini.abas || [];
    const sits = ini.situacoes || ['ATIVO', 'DESLIGADO', 'NÃO ABRIU', 'NÃO ENCONTRADO'];
    const dd = x.dados || {};
    const gid = novoCaso ? (C.novoGid || x.gid) : Number(x.gid);
    const abaNome = (abas.find(a => Number(a.gid) === Number(gid)) || {}).nome || x.aba || '';

    const campos = MAPA.map((k, j) => {
      const v = String(dd[k] == null ? '' : dd[k]);
      const rot = ROT[k] || k;
      if (k === 'SITUACAO') {
        const tem = sits.some(o => nrm(o) === nrm(v));
        return '<div><label>' + e(rot) + '</label><select id="crF' + j + '"><option value=""></option>' +
          sits.map(o => '<option' + (nrm(o) === nrm(v) ? ' selected' : '') + '>' + e(o) + '</option>').join('') +
          (!tem && v ? '<option selected>' + e(v) + '</option>' : '') + '</select></div>';
      }
      if (/^RESPOSTA/.test(k)) {
        return '<div class="s2"><label>' + e(rot) + '</label><textarea id="crF' + j + '" rows="4">' + e(v) + '</textarea></div>';
      }
      const data = ehData(k);
      return '<div><label>' + e(rot) + '</label><input id="crF' + j + '" value="' + e(v) + '"' +
        (data ? ' placeholder="dd/mm/aaaa" maxlength="10" inputmode="numeric"' : '') + '></div>';
    }).join('');

    const j = App.janela('', true, true);
    j.el.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">' +
        (novoCaso ? 'Novo caso' : 'Editar caso · linha ' + e(x.linha) + ' <small>(' + e(abaNome) + ')</small>') +
      '</h2><button type="button" class="ghost" data-x>✕</button></div>' +
      (novoCaso
        ? '<label>Técnico (aba onde o caso vai ficar)</label><div class="chips-f" id="crTec">' +
            abas.map(a => '<button type="button" class="' + (Number(a.gid) === Number(gid) ? '' : 'sec') + ' sm" data-g="' + e(a.gid) + '">' +
              e(a.nome) + '</button>').join('') + '</div>'
        : '') +
      (x.conflito ? '<p class="sub" style="color:#8a6100">⚠ Na última gravação: ' + e(x.conflito) + '</p>' : '') +
      '<div class="g2">' + campos + '</div>' +
      (x.nota ? '<div class="pr" style="white-space:pre-wrap"><small>' + e(x.nota) + '</small></div>' : '') +
      '<p class="sub">Ao salvar, o nome do RESPONSÁVEL é conferido no PRONTUÁRIO SUAS (Nº e situação) quando é novo ou mudou. Nomes separados por // contam como 2.</p>' +
      '<div class="acs">' +
        '<button type="button" class="ok" data-salvar>Salvar</button>' +
        (novoCaso ? '' : '<button type="button" class="sec" data-consultar>Salvar e consultar SUAS</button>' +
          '<button type="button" class="dang" data-limpar>Limpar linha</button>') +
        '<button type="button" class="sec" data-fechar>Cancelar</button>' +
      '</div>';

    // A máscara das datas (só quando a pessoa digita).
    j.el.querySelectorAll('input[id^="crF"]').forEach(i => {
      if (/dd\/mm\/aaaa/.test(i.placeholder)) {
        i.addEventListener('input', () => { const v = maskData(i.value); if (v !== i.value) i.value = v; });
      }
    });
    const tec = j.el.querySelector('#crTec');
    if (tec) {
      tec.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => {
        C.novoGid = Number(b.dataset.g);
        tec.querySelectorAll('[data-g]').forEach(x2 => x2.classList.add('sec'));
        b.classList.remove('sec');
      }));
    }
    j.el.querySelector('[data-x]').onclick = () => j.fechar();
    j.el.querySelector('[data-fechar]').onclick = () => j.fechar();
    j.el.querySelector('[data-salvar]').onclick = function () { salvar(this, x, j, false); };
    const bc = j.el.querySelector('[data-consultar]');
    if (bc) bc.onclick = function () { salvar(this, x, j, true); };
    const bl = j.el.querySelector('[data-limpar]');
    if (bl) bl.onclick = function () { limpar(this, x, j); };

    setTimeout(() => {
      const i = j.el.querySelector('#crF3');
      if (i) i.focus();
    }, 40);
  }

  /** O que está na janela agora, só os campos que mudaram (pelo título do CR_MAPA). */
  function lerCampos(raiz, dd) {
    const o = {};
    MAPA.forEach((k, j) => {
      const el2 = raiz.querySelector('#crF' + j);
      if (!el2) return;
      const v = String(el2.value == null ? '' : el2.value).trim();
      const a = String((dd || {})[k] == null ? '' : (dd || {})[k]).trim();
      if (v !== a) o[k] = v;
    });
    return o;
  }

  async function salvar(btn, x, j, consultar) {
    const novoCaso = !Number(x.linha);
    const campos = lerCampos(j.el, x.dados);
    if (!novoCaso && !Object.keys(campos).length && !consultar) { j.fechar(); return; }
    if (!String(j.el.querySelector('#crF3').value || '').trim()) {
      return App.aviso('Preencha o Responsável familiar.', 'err');
    }
    const gid = novoCaso ? (C.novoGid || x.gid) : Number(x.gid);
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      const r = await BD.rpc('cr_salvar', { p: {
        gid: gid, linha: Number(x.linha) || 0,
        nome_atual: novoCaso ? '' : String((x.dados || {})['RESPONSAVEL FAMILIAR'] || ''),
        antes: novoCaso ? {} : (x.dados || {}),
        campos: campos, consultar: !!consultar
      } });
      App.aviso((r && r.mensagem) || 'Salvo.', 'ok');
      j.fechar();
      if (novoCaso && C.visao) { C.visao = ''; C.gid = gid; }
      await inicio(false);
      agendaAtualizar();
      const no = (C.d && (C.d.itens || [])).find(i => Number(i.gid) === gid && Number(i.linha) === Number(x.linha));
      if (no && no.conflito) App.aviso('A planilha não aceitou: ' + no.conflito, 'err');
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  async function limpar(btn, x, j) {
    const nome = String((x.dados || {})['RESPONSAVEL FAMILIAR'] || '');
    const ok = await App.confirmar('Limpar a linha ' + x.linha + ' (' + nome + ')? O caso sai da aba e da GERAL.',
      'Limpar', true);
    if (!ok) return;
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Limpando…';
    try {
      const r = await BD.rpc('cr_limpar', { p: { gid: Number(x.gid), linha: Number(x.linha), nome: nome } });
      App.aviso((r && r.mensagem) || 'Linha limpa.', 'ok');
      j.fechar();
      await inicio(false);
      agendaAtualizar();
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  // ---------- Consultar SUAS em todas ----------

  async function consultarTudo(btn) {
    const ok = await App.confirmar('Consultar o PRONTUÁRIO SUAS para todos os casos de todas as abas? Pode levar um minuto.',
      'Consultar');
    if (!ok) return;
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Pedindo…';
    try {
      const r = await App.tarefa(() => BD.rpc('cr_consultar_tudo'));
      if (r !== undefined) App.aviso((r && r.mensagem) || 'Conferência pedida.', 'ok');
      agendaAtualizar();
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  /** Depois de salvar (ou de pedir a consulta), relê a tela uma vez quando o ajudante já agiu. */
  function agendaAtualizar() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (el && el.isConnected) inicio(false);
    }, 70000);
  }

  // =====================================================================================
  // Registro na aba Acompanhamento
  // =====================================================================================
  Acomp.registrar({
    id: 'casos',
    titulo: 'Casos de rede',
    pode: u => ((u && u.funcoes) || []).indexOf('CASOS') >= 0,
    abrir: abrir
  });

  return { nrm: nrm, maskData: maskData, dataTxt: dataTxt, ehData: ehData, somaEst: somaEst, MAPA: MAPA };
})();
