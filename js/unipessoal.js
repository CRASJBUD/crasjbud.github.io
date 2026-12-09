/* =====================================================================================
   unipessoal.js — PARTE 8c-2: a tela da Unipessoal (Acompanhamento → Unipessoal).
   É o rUni/uniBusca/uniEditar/uniSalva/uniNovo do sistema antigo (Index.html antigo
   ~837–861 e ~1093–1135), com os mesmos textos e o mesmo desenho da grade — mas agora
   lendo a CÓPIA da planilha no banco (rápido, não abre planilha nenhuma).
   Como as mudanças chegam na planilha (combinado com o Irving em 06/12/2026):
     • salvar grava na cópia na hora e deixa um aviso para o ajudante, que escreve na
       planilha em até 1 minuto. Enquanto isso o cartão mostra "⏳ indo para a planilha";
     • se alguém mudou a mesma célula direto na planilha nesse meio tempo, a PLANILHA vence
       e o cartão mostra o aviso amarelo (o que não foi gravado e por quê);
     • abrir esta tela pede ao ajudante uma cópia nova (no máximo 1 vez por minuto) e há o
       botão "↻ Ler a planilha de novo";
     • todos os perfis usam; nenhuma linha é apagada pela tela.
   O relatório (Geral/Revisão/Visitas obrigatórias) é a aba "📊 Relatório", feita em
   unipessoal-relatorio.js (parte 8c-3); ele usa Uni.editar e Uni.novoCom daqui.
   ===================================================================================== */
const Uni = (() => {
  const e = App.esc;

  // ---------- funções puras (testadas no Node) ----------

  function T(v) { return String(v == null ? '' : v).trim(); }
  function soDigitos(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }

  function maskCpf(v) {
    const d = soDigitos(v).slice(0, 11);
    return d.length > 9 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4')
      : d.length > 6 ? d.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3')
      : d.length > 3 ? d.replace(/(\d{3})(\d{1,3})/, '$1.$2') : d;
  }

  function maskData(v) {
    const d = soDigitos(v).slice(0, 8);
    return d.length > 4 ? d.replace(/(\d{2})(\d{2})(\d{1,4})/, '$1/$2/$3')
      : d.length > 2 ? d.replace(/(\d{2})(\d{1,2})/, '$1/$2') : d;
  }

  /** Telefone: (34) 99999-9999 ou (34) 3333-3333. Mais de 11 números = deixa como veio. */
  function maskTel(v) {
    const s = String(v == null ? '' : v);
    const d = soDigitos(s);
    if (d.length > 11) return s;
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  /** 'dd/mm/aaaa' de hoje. */
  function hojeBr(d) {
    d = d || new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  /** Sem acento e em maiúsculas (para comparar valores de lista). */
  function chave(v) {
    return T(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ');
  }

  /**
   * Junta o que já está na célula (a) com o novo (b), como o uniJunta do antigo:
   * b vazio = fica a; a vazio = b; b já está entre as partes de a = fica a;
   * senão a + separador (quebra de linha se a célula já usa linhas, senão " // ") + b.
   */
  function junta(a, b) {
    a = T(a); b = T(b);
    if (!b) return a;
    if (!a) return b;
    const partes = a.split(/\s*\/\/\s*|\n/).map(s => s.trim()).filter(Boolean);
    if (partes.some(p => chave(p) === chave(b))) return a;
    return a + (a.indexOf('\n') >= 0 && a.indexOf('//') < 0 ? '\n' : ' // ') + b;
  }

  /** v em maiúsculas, a não ser que só difira de "antes" em maiúscula/minúscula (aí fica "antes"). */
  function maiusc(v, antes) {
    v = T(v); antes = T(antes);
    return v.toUpperCase() === antes.toUpperCase() ? antes : v.toUpperCase();
  }

  /** Data completa dd/mm/aaaa (e que existe no calendário)? */
  function dataOk(v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(T(v));
    if (!m) return false;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return d.getFullYear() === Number(m[3]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]);
  }

  /** Os 5 membros (moradores 2 a 6) sempre no mesmo formato {nome, nasc, cpf, par}. */
  function membros5(lista) {
    const ms = Array.isArray(lista) ? lista : [];
    const r = [];
    for (let i = 0; i < 5; i++) {
      const m = ms[i] || {};
      r.push({ nome: T(m.nome).toUpperCase(), nasc: T(m.nasc), cpf: T(m.cpf), par: T(m.par).toUpperCase() });
    }
    return r;
  }

  /** Os membros mudaram? (CPF comparado pelos números; nome/parentesco sem acento.) */
  function membrosIguais(a, b) {
    const A = membros5(a), B = membros5(b);
    return A.every((m, i) => chave(m.nome) === chave(B[i].nome) && m.nasc === B[i].nasc &&
      soDigitos(m.cpf) === soDigitos(B[i].cpf) && chave(m.par) === chave(B[i].par));
  }

  /** O endereço da linha a partir do formulário (rua, nº, complemento), como o uniSnap do antigo. */
  function enderecoDoForm(p) {
    p = p || {};
    return [T(p.rua).toUpperCase(), T(p.num) ? 'Nº ' + T(p.num) : '', T(p.comp).toUpperCase()].filter(Boolean).join(', ');
  }

  /**
   * O que a Consulta Unipessoal gerada devolve para a linha (o uniDoForm do antigo).
   * Decisão desta parte: o formulário SÓ COMPLETA célula vazia (nome, mãe, nascimento,
   * telefone, CPF, endereço, bairro). Para TROCAR um valor que já está na planilha, use
   * "Editar" — assim um dado antigo da base de pessoas nunca passa por cima da planilha.
   * Na AVERIGUAÇÃO, os moradores 2 a 6 vão se mudaram no formulário. A Observação vai para
   * a MOTIVAÇÃO (o banco/ajudante acrescentam com a data).
   * Devolve null quando não há nada para mandar.
   */
  function doForm(item, p, f) {
    p = p || {}; f = f || {};
    const ag = {
      nome: T(p.nome).toUpperCase(), mae: T(p.mae).toUpperCase(), nasc: T(p.nasc), tel: T(p.tel),
      cpf: soDigitos(p.cpf).length === 11 ? maskCpf(p.cpf) : '', endereco: enderecoDoForm(p),
      bairro: T(p.bairro).toUpperCase()
    };
    const campos = {};
    Object.keys(ag).forEach(k => { if (ag[k] && !T(item[k])) campos[k] = ag[k]; });
    let membros;
    if (item.aba === 'AVER') {
      const fm = [2, 3, 4, 5, 6].map(k => ({ nome: f['m' + k + 'nome'], nasc: f['m' + k + 'nasc'], cpf: f['m' + k + 'cpf'], par: f['m' + k + 'par'] }));
      if (!membrosIguais(fm, item.membros)) membros = membros5(fm);
    }
    const obs = T(f.obs);
    if (!Object.keys(campos).length && !membros && !obs) return null;
    const r = { aba: item.aba, linha: item.linha, nome_atual: item.nome, modo: 'FORM', campos: campos, obs: obs };
    if (membros) r.membros = membros;
    return r;
  }

  /**
   * Monta o pedido do uni_salvar (modo TELA): "antes" = o que a tela mostrou; "campos" =
   * o que está na tela agora. Só vão as chaves que mudaram (o banco confere de novo).
   */
  function pedidoTela(item, vals, membros) {
    const antes = {}, campos = {};
    Object.keys(vals).forEach(k => {
      const a = T(item[k]), v = T(vals[k]);
      const igual = k === 'cpf' ? soDigitos(a) === soDigitos(v) : a === v;
      if (!igual) { antes[k] = a; campos[k] = v; }
    });
    const p = { aba: item.aba, linha: item.linha, nome_atual: item.nome, modo: 'TELA', antes: antes, campos: campos };
    if (item.aba === 'AVER' && membros && !membrosIguais(membros, item.membros)) {
      p.membros = membros5(membros);
      p.membros_antes = membros5(item.membros);
    }
    return p;
  }

  /** O selo da REVISÃO (o mesmo dos alertas: "REV26 PUB1"). */
  function revTg(r) {
    if (!r) return '';
    return '<span class="tg rev" title="Revisão cadastral' + (r.ano ? ' 20' + e(r.ano) : '') +
      ' · Público ' + e(r.pub) + (r.bloq ? ' · bloqueio em ' + e(r.bloq) : '') +
      (r.status ? ' · ' + e(r.status) : '') + '">REV' + e(r.ano || '') + ' PUB' + e(r.pub) + '</span>';
  }

  // ---------- textos ----------

  const NOME_ABA = { UNI: 'UNIPESSOAL', AVER: 'AVERIGUAÇÃO' };
  const ROT = {
    status: 'Status', cpf: 'CPF', rev: 'Revisão?', nome: 'Nome', nasc: 'Nascimento', mae: 'Mãe',
    tel: 'Telefone', endereco: 'Endereço', bairro: 'Bairro', setor: 'Setor', situacao: 'Situação',
    atualizacao: 'Atualização', motivo: 'Motivo', motivacao: 'Motivação',
    vis_resp: 'Responsável pela visita', vis_data: 'Data da visita', vis_sit: 'Situação da visita',
    tipo_aver: 'Tipo (AB)'
  };
  // A grade de cima, na ordem do antigo (CIMA): [campo, quantas colunas ocupa].
  const CIMA = [['status', 1], ['cpf', 1], ['rev', 1], ['nome', 2], ['nasc', 1], ['mae', 2], ['tel', 1],
    ['endereco', 2], ['bairro', 1], ['setor', 1], ['situacao', 1], ['atualizacao', 1], ['motivo', 1], ['motivacao', 2]];
  // Campos que só aceitam o valor da lista da planilha (no ajudante: AJ_UNI_SO_LISTA).
  const SO_LISTA = { status: 1, bairro: 1, setor: 1, situacao: 1, atualizacao: 1, motivo: 1 };
  const PARENTESCO = ['CÔNJUGE OU COMPANHEIRO(A)', 'FILHO(A)', 'ENTEADO(A)', 'NETO(A) OU BISNETO(A)', 'PAI OU MÃE',
    'SOGRO(A)', 'IRMÃO OU IRMÃ', 'GENRO OU NORA', 'OUTRO PARENTE', 'NÃO PARENTE'];
  const ORDENS = [['', 'Linhas mais novas primeiro'], ['antigos', 'Mais tempo sem atualizar primeiro']];

  // ---------- estado ----------
  const S = { aba: 'UNI', q: '', st: '', ba: '', be: '', ord: '', d: null, listas: {}, cpf: '', cpfRes: null, buscou: false };
  let el = null, eu = null;
  let seq = 0;               // resposta de uma busca antiga não passa por cima da nova
  let ultRecopia = 0;        // o pedido de cópia nova sai no máximo 1 vez por minuto
  let recopiando = false;
  let reTimer = null;        // depois de salvar, busca de novo quando o ajudante já deve ter gravado

  // ---------- a tela ----------

  function abrir(elemento, ctx) {
    el = elemento;
    eu = (ctx && ctx.usuario) || null;
    S.d = null; S.cpfRes = null;
    desenha();
    if (S.aba !== 'REL') { carregaListas(); if (S.buscou) busca(); }
    recopiar(null, true);
  }

  async function carregaListas() {
    const aba = S.aba;
    if (aba === 'REL' || S.listas[aba]) return;
    try {
      S.listas[aba] = await BD.rpc('uni_listas', { p_aba: aba }) || {};
      if (el && el.isConnected && S.aba === aba) desenhaFiltros();
    } catch (err) { /* sem as listas os campos viram caixas de texto; a busca continua */ }
  }

  /**
   * Pede ao ajudante uma cópia nova das planilhas (a mesma do "Consultar de novo" dos alertas).
   * Silencioso ao abrir a tela; com aviso pelo botão ↻.
   */
  async function recopiar(b, mudo) {
    if (recopiando) return;
    if (mudo && Date.now() - ultRecopia < 60000) return;
    recopiando = true;
    ultRecopia = Date.now();
    const txt = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Lendo a planilha…'; }
    try {
      const r = await BD.ajudante('alertasRecopiar');
      if (!mudo && r && r.aviso) App.aviso(r.aviso, 'ok');
      delete S.listas.UNI; delete S.listas.AVER;
      if (el && el.isConnected) {
        if (S.aba === 'REL') { if (typeof UniRel !== 'undefined') UniRel.recarrega(); }
        else { carregaListas(); if (S.buscou) busca(); }
      }
    } catch (err) {
      if (!mudo) App.aviso((err && err.message) || String(err), 'err');
    } finally {
      recopiando = false;
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** As abas do topo (Unipessoal | Averiguação | 📊 Relatório) e o botão ↻. */
  function topoHtml() {
    return '<div class="row">' +
        '<h2 style="margin:0;flex:1">' + e(S.aba === 'REL' ? 'Unipessoal' : NOME_ABA[S.aba]) + '</h2>' +
        '<div class="uniAbas">' +
          [['UNI', 'Unipessoal'], ['AVER', 'Averiguação'], ['REL', '📊 Relatório']].map(a =>
            '<button type="button" class="' + (S.aba === a[0] ? '' : 'sec') + ' sm" data-aba="' + a[0] + '">' + a[1] + '</button>').join('') +
        '</div>' +
        '<button type="button" class="ghost sm" id="uniRe" title="Pede ao ajudante para ler a planilha agora">↻ Ler a planilha de novo</button>' +
      '</div>';
  }

  function ligaTopo() {
    el.querySelectorAll('[data-aba]').forEach(b => {
      b.onclick = () => {
        if (S.aba === b.dataset.aba) return;
        S.aba = b.dataset.aba; S.d = null; S.cpfRes = null; S.st = ''; S.be = '';
        desenha();
        if (S.aba === 'REL') return;
        carregaListas();
        if (S.buscou) busca();
      };
    });
    const re = el.querySelector('#uniRe');
    re.onclick = () => recopiar(re, false);
  }

  function desenha() {
    // O relatório (parte 8c-3) mora em unipessoal-relatorio.js; aqui só o lugar dele.
    if (S.aba === 'REL') {
      el.innerHTML = '<div class="card">' + topoHtml() + '</div><div id="uniRelC"></div>';
      ligaTopo();
      if (typeof UniRel !== 'undefined') UniRel.abrir(el.querySelector('#uniRelC'));
      return;
    }
    el.innerHTML =
      '<div class="card">' +
        topoHtml() +
        '<p class="sub" id="uniCop">A tela mostra uma cópia da planilha (atualizada a cada 15 minutos e ao abrir esta tela). ' +
          'O que você salva vai para a planilha em até 1 minuto.</p>' +
        '<div id="uniF"></div>' +
      '</div>' +
      '<div class="card">' +
        '<h3 style="margin-top:0">Novo cadastro</h3>' +
        '<p class="sub">Consulte o CPF antes: se ele já estiver na ' + e(NOME_ABA[S.aba]) + ', abra a linha que já existe.</p>' +
        '<div class="row">' +
          '<input id="uniNc" placeholder="CPF" inputmode="numeric" maxlength="14" style="max-width:200px" value="' + e(S.cpf) + '">' +
          '<button type="button" class="sec" id="uniNcB">Consultar CPF</button>' +
        '</div>' +
        '<div id="uniNcR"></div>' +
      '</div>' +
      '<div id="uniL"></div>';

    const q = s => el.querySelector(s);
    ligaTopo();
    const nc = q('#uniNc');
    nc.addEventListener('input', () => { const v = maskCpf(nc.value); if (nc.value !== v) nc.value = v; S.cpf = v; });
    nc.addEventListener('keydown', ev => { if (ev.key === 'Enter') consultaCpf(q('#uniNcB')); });
    q('#uniNcB').onclick = () => consultaCpf(q('#uniNcB'));
    desenhaFiltros();
    desenhaCpf();
    desenhaLista();
  }

  /** Um <select> com a lista da planilha (+ o valor atual, se não estiver nela). */
  function selLista(id, op, v, vazio) {
    v = T(v);
    return '<select id="' + id + '"><option value="">' + e(vazio || '') + '</option>' +
      (op || []).map(o => '<option' + (T(o) === v ? ' selected' : '') + '>' + e(o) + '</option>').join('') +
      (v && (op || []).map(T).indexOf(v) < 0 ? '<option selected>' + e(v) + '</option>' : '') +
      '</select>';
  }

  function desenhaFiltros() {
    const caixa = el && el.querySelector('#uniF');
    if (!caixa) return;
    const L = S.listas[S.aba] || {};
    caixa.innerHTML =
      '<div class="row filtroL">' +
        '<input id="uniQ" placeholder="Nome, nome da mãe ou CPF" value="' + e(S.q) + '" style="flex:2;min-width:220px">' +
        '<select id="uniSt"><option value="">Status: todos</option>' +
          (L.status || []).concat(['SEM STATUS']).map(o => '<option' + (S.st === o ? ' selected' : '') + '>' + e(o) + '</option>').join('') +
        '</select>' +
        selLista('uniBa', L.bairro, S.ba, 'Bairro: todos') +
        selLista('uniBe', L.motivo, S.be, 'Benefício: todos') +
        '<select id="uniOrd">' + ORDENS.map(o => '<option value="' + o[0] + '"' + (S.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
        '<button type="button" class="ok" id="uniB">Buscar</button>' +
      '</div>';
    const q = s => caixa.querySelector(s);
    q('#uniQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') { pegaFiltros(); busca(); } });
    q('#uniB').onclick = () => { pegaFiltros(); busca(); };
    ['#uniSt', '#uniBa', '#uniBe', '#uniOrd'].forEach(s => {
      q(s).onchange = () => { pegaFiltros(); if (S.buscou || S.st || S.ba || S.be) busca(); };
    });
  }

  function pegaFiltros() {
    const q = s => el.querySelector(s);
    S.q = q('#uniQ').value; S.st = q('#uniSt').value; S.ba = q('#uniBa').value;
    S.be = q('#uniBe').value; S.ord = q('#uniOrd').value;
  }

  async function busca() {
    if (!el || S.aba === 'REL') return;
    clearTimeout(reTimer);
    const meu = ++seq;
    S.buscou = true;
    const caixa = el.querySelector('#uniL');
    if (caixa && !S.d) caixa.innerHTML = '<div class="card sub"><span class="spin"></span>Buscando…</div>';
    let r;
    try {
      r = await BD.rpc('uni_listar', { p_aba: S.aba, p_q: S.q, p_status: S.st, p_bairro: S.ba, p_benef: S.be, p_ordem: S.ord });
    } catch (err) {
      if (meu !== seq) return;
      S.d = null;
      const c2 = el.isConnected && el.querySelector('#uniL');
      if (c2) c2.innerHTML = '<div class="card"><p class="sub">' + e((err && err.message) || String(err)) + '</p></div>';
      return;
    }
    if (meu !== seq || !el.isConnected) return;
    S.d = r || { itens: [], total: 0, novos: [] };
    desenhaLista();
    // Algo ainda indo para a planilha? Busca de novo daqui a 70 s para o ⏳ sumir sozinho.
    if ((S.d.itens || []).some(x => x.pend === 'esperando') || (S.d.novos || []).some(n => !n.erro)) {
      reTimer = setTimeout(() => { if (el && el.isConnected) busca(); }, 70000);
    }
  }

  function desenhaLista() {
    const caixa = el && el.querySelector('#uniL');
    if (!caixa) return;
    const cop = el.querySelector('#uniCop');
    if (cop && S.d && S.d.copia_em) {
      cop.innerHTML = 'Cópia da planilha de <b>' + e(S.d.copia_em) + '</b>. O que você salva vai para a planilha em até 1 minuto.';
    }
    if (!S.d) { caixa.innerHTML = ''; return; }
    const D = S.d;
    const novos = (D.novos || []).map(n =>
      '<div class="pr uniNovoP">' + (n.erro
        ? '⚠ O cadastro novo de <b>' + e(n.nome) + '</b> (' + e(n.cpf) + ') não entrou na planilha: ' + e(n.erro)
        : '⏳ Cadastro novo de <b>' + e(n.nome) + '</b> (' + e(n.cpf) + ') indo para a planilha (a linha aparece aqui depois).') +
      '</div>').join('');
    if (!(D.itens || []).length) {
      caixa.innerHTML = '<div class="card">' + novos + '<p class="sub">Nada encontrado com esses filtros.</p></div>';
      return;
    }
    caixa.innerHTML = '<div class="card">' + novos +
      D.itens.map((x, i) => itemHtml(x, i)).join('') +
      '<p class="sub">Mostrando ' + D.itens.length + ' de ' + D.total + (D.total > D.itens.length ? '. Use os filtros para achar os outros.' : '.') + '</p>' +
      '</div>';
    ligaItens(caixa, D.itens);
  }

  // ---------- Formulário de Campo e formulários já gerados (os botões do cartão antigo) ----------

  /** O nome bonito de um tipo do histórico (o Form.titulo cobre os formulários do motor). */
  const TIT_FORM = { UNIFORM: 'Formulário Unipessoal (antigo)', RELMES: 'Relatórios do mês' };
  const SO_HIST_FORM = { UNIFORM: 1, RELMES: 1 };
  function tituloForm(t) {
    if (typeof Form !== 'undefined' && Form.titulo && Form.titulo(t)) return Form.titulo(t);
    return TIT_FORM[t] || t;
  }

  /** 📝 Formulário de Campo a partir da linha (marca 2.1 Unipessoal / 2.2 Averiguação). */
  function campo(x) {
    if (!x) return;
    if (typeof Form === 'undefined' || !Form.abrir) return App.aviso('Os formulários não carregaram. Recarregue a página.', 'err');
    Form.abrir({
      form: 'CAMPO', demanda: null, atendimento_id: null,
      pessoa: { nome: x.nome, cpf: x.cpf }, desc: '', extra: {},
      uni: x.aba !== 'AVER', aver: x.aba === 'AVER',
      aoDescricao: () => { }
    });
  }

  /** 📂 Os formulários já gerados desta pessoa (pelo CPF ou pelo nome), com imprimir e editar. */
  async function listaFormularios(x) {
    if (!x) return;
    const cpf = soDigitos(x.cpf);
    const termo = cpf.length === 11 ? cpf : T(x.nome);
    if (termo.replace(/\W/g, '').length < 3) return App.aviso('Esta linha não tem CPF nem nome para buscar os formulários.', 'err');
    const j = App.janela('', true, true);
    j.el.innerHTML = '<p class="sub"><span class="spin"></span>Procurando os formulários…</p>';
    let r;
    try {
      r = await BD.rpc('formulario_listar', { p_termo: termo, p_area: '', p_tipo: '', p_de: null, p_ate: null, p_servidor: '' });
    } catch (err) {
      j.fechar();
      return App.aviso((err && err.message) || String(err), 'err');
    }
    const itens = (r && r.itens) || [];
    j.el.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">Formulários de ' + e(x.nome || termo) + '</h2>' +
        '<button type="button" class="ghost" data-x>✕</button></div>' +
      '<p class="sub">🖨 Imprimir de novo monta outra vez com os dados guardados; ✏️ Editar abre já preenchido para corrigir na visita (gerar de novo cria um formulário novo).</p>' +
      (itens.length ? itens.map((y, i2) => itemForm(y, i2)).join('') : '<p class="sub">Nenhum formulário gerado para esta pessoa.</p>');
    j.el.querySelector('[data-x]').onclick = () => j.fechar();
    j.el.querySelectorAll('[data-imp]').forEach(b => {
      b.onclick = () => { const y = itens[Number(b.dataset.imp)]; if (y) imprimirForm(b, y); };
    });
    j.el.querySelectorAll('[data-edit]').forEach(b => {
      b.onclick = () => { const y = itens[Number(b.dataset.edit)]; if (y) editarForm(b, y, j); };
    });
  }

  function itemForm(y, i2) {
    return '<div class="pr" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0">' +
      '<div style="flex:1;min-width:180px"><b>' + e(tituloForm(y.tipo)) + '</b><br>' +
        '<small>' + e(y.em) + (y.servidor_nome ? ' · ' + e(y.servidor_nome) : '') +
        ' · ' + e(y.cpf || 'sem CPF') + '</small></div>' +
      (y.tem_dados ? '<button type="button" class="sec sm" data-imp="' + i2 + '">🖨 Imprimir de novo</button>' : '') +
      (y.tem_dados && !SO_HIST_FORM[y.tipo] ? '<button type="button" class="sec sm" data-edit="' + i2 + '">✏️ Editar</button>' : '') +
      (/^https:\/\//i.test(y.pdf_antigo || '') ? '<a class="abrir" href="' + e(y.pdf_antigo) + '" target="_blank" rel="noopener">↗ PDF antigo</a>' : '') +
      '</div>';
  }

  async function imprimirForm(b, y) {
    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      // 07/12: segue o modo escolhido na Minha área (rápido ou normal).
      await Form.verDeNovo(y.id, tituloForm(y.tipo) + ' · ' + y.nome);
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function editarForm(b, y, j) {
    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await BD.rpc('formulario_carregar', { p_id: y.id });
      if (!r || !r.tipo) return App.aviso('Formulário não encontrado.', 'err');
      j.fechar();
      Form.abrir({
        form: r.tipo, demanda: r.demanda || tituloForm(r.tipo), atendimento_id: null,
        pessoa: { nome: r.nome, cpf: r.cpf }, desc: '', extra: {},
        editar: { f: r.f, p: r.p, comp: r.comp, em: y.em },
        aoGerar: () => { }, aoDescricao: () => { }
      });
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  function itemHtml(x, i) {
    const ms = membros5(x.membros).filter(m => m.nome);
    const tags = [x.bairro, x.situacao, x.atualizacao, x.motivo].filter(T).map(t => '<span class="tg">' + e(t) + '</span>').join(' ') +
      (x.ult_atual ? ' <span class="tg az">últ. atualização ' + e(x.ult_atual) + '</span>' : '') +
      (x.aba === 'AVER' && ms.length ? ' <span class="tg">👥 +' + ms.length + ' membro' + (ms.length > 1 ? 's' : '') + '</span>' : '');
    return '<div class="cd uniIt">' +
      '<div class="row" style="align-items:flex-start">' +
        '<div style="flex:1;min-width:220px">' +
          '<b>' + e(x.nome || '(sem nome)') + '</b> ' + revTg(x.rev) +
          ' <span class="stt"><i class="bol ' + e(x.cor || '') + '"></i>' + e(x.status || 'SEM STATUS') + '</span><br>' +
          '<small>' + [x.cpf, x.mae ? 'mãe ' + x.mae : '', x.tel].filter(T).map(e).join(' · ') + ' · linha ' + e(x.linha) + '</small>' +
          (tags ? '<div style="margin-top:4px">' + tags + '</div>' : '') +
          (x.pend === 'esperando' ? '<div style="margin-top:4px"><span class="tg am">⏳ indo para a planilha</span></div>' : '') +
          (x.pend === 'erro' ? '<div style="margin-top:4px"><span class="tg vm" title="' + e(x.pend_erro) + '">⚠ não foi para a planilha</span> <small>' + e(x.pend_erro) + '</small></div>' : '') +
          (x.conflito ? '<div class="pr uniConf">A planilha foi mudada por outra pessoa e ela vale: ' + e(x.conflito) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="acs uniAcs">' +
        '<button type="button" class="sec sm" data-ed="' + i + '">✏️ Editar</button>' +
        '<button type="button" class="sec sm" data-vis="' + i + '">🏠 Lançar visita</button>' +
        '<button type="button" class="ghost sm" data-frm="' + i + '">📄 Consulta + termos</button>' +
        '<button type="button" class="ghost sm" data-campo="' + i + '" title="Formulário de Campo da entrevista domiciliar, já preenchido com os dados desta pessoa">📝 Formulário de Campo</button>' +
        '<button type="button" class="ghost sm" data-forms="' + i + '" title="Formulários já gerados para esta pessoa (pelo CPF): imprimir de novo ou editar">📂 Formulários</button>' +
        // Documentos da pessoa (parte 8d), como o botão do cartão da Unipessoal antiga.
        (soDigitos(x.cpf).length === 11 ? '<button type="button" class="ghost sm" data-doc="' + i + '" title="Documentos guardados deste CPF (até 2 MB cada)">📎 Documentos</button>' : '') +
      '</div>' +
    '</div>';
  }

  function ligaItens(caixa, itens) {
    caixa.querySelectorAll('[data-ed]').forEach(b => { b.onclick = () => editar(itens[Number(b.dataset.ed)], 'tudo'); });
    caixa.querySelectorAll('[data-vis]').forEach(b => { b.onclick = () => editar(itens[Number(b.dataset.vis)], 'visita'); });
    caixa.querySelectorAll('[data-frm]').forEach(b => { b.onclick = () => consulta(itens[Number(b.dataset.frm)]); });
    caixa.querySelectorAll('[data-campo]').forEach(b => {
      b.onclick = () => { const x = itens[Number(b.dataset.campo)]; if (x) campo(x); };
    });
    caixa.querySelectorAll('[data-forms]').forEach(b => {
      b.onclick = () => { const x = itens[Number(b.dataset.forms)]; if (x) listaFormularios(x); };
    });
    caixa.querySelectorAll('[data-doc]').forEach(b => {
      b.onclick = () => { const x = itens[Number(b.dataset.doc)]; if (typeof Documentos !== 'undefined') Documentos.abre(x.cpf, x.nome); };
    });
  }

  // ---------- novo cadastro: consultar o CPF primeiro ----------

  async function consultaCpf(b) {
    const cpf = soDigitos(S.cpf);
    if (cpf.length !== 11) return App.aviso('Digite o CPF com 11 números.', 'err');
    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      S.cpfRes = await BD.rpc('uni_consultar_cpf', { p_aba: S.aba, p_cpf: cpf });
      desenhaCpf();
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  function desenhaCpf() {
    const caixa = el && el.querySelector('#uniNcR');
    if (!caixa) return;
    const R = S.cpfRes;
    if (!R) { caixa.innerHTML = ''; return; }
    const outra = (R.outra || []).map(o => NOME_ABA[o.aba] + ' (linha ' + o.linha + (o.status ? ', ' + o.status : '') + ')').join('; ');
    let h = '';
    if ((R.itens || []).length) {
      h += '<p class="sub">O CPF ' + e(R.cpf) + ' já está na ' + e(NOME_ABA[R.aba]) + ' (linha ' +
        R.itens.map(x => x.linha).join(', ') + '). Abra a linha que já existe:</p>' +
        R.itens.map((x, i) => itemHtml(x, i)).join('');
    } else if (R.enviado) {
      h += '<p class="sub">⏳ O cadastro novo deste CPF já foi enviado e está indo para a planilha.</p>';
    } else {
      h += '<p class="sub">O CPF ' + e(R.cpf) + ' não está na ' + e(NOME_ABA[R.aba]) + '.</p>' +
        '<button type="button" class="ok" id="uniIns">＋ Inserir novo com este CPF</button>';
    }
    if (outra) h += '<p class="sub">Na outra aba: ' + e(outra) + '.</p>';
    caixa.innerHTML = h;
    ligaItens(caixa, R.itens || []);
    const ins = caixa.querySelector('#uniIns');
    if (ins) ins.onclick = () => editar({ aba: S.aba, linha: 0, cpf: R.cpf, membros: [] }, 'novo');
  }

  // ---------- a janela de edição (Editar / Lançar visita / Novo) ----------

  /** Um campo da grade: [campo, colunas] → o HTML da célula. */
  function celula(k, cols, x, modo, L) {
    const v = T(x[k]);
    const cls = 'uc' + (cols === 2 ? ' s2' : cols === 3 ? ' s3' : '');
    if (k === 'rev') {
      return '<div class="' + cls + '"><label>' + ROT.rev + '</label><div class="ucT">' +
        (x.rev ? revTg(x.rev) + (x.rev.status ? ' <small>' + e(x.rev.status) + '</small>' : '') : 'não') + '</div></div>';
    }
    let campo;
    if (k === 'motivacao') {
      campo = '<textarea id="ue_' + k + '" rows="2">' + e(v) + '</textarea>';
    } else if (SO_LISTA[k] && (L[k] || []).length) {
      campo = selLista('ue_' + k, L[k], v, '');
    } else if (k === 'cpf') {
      // O CPF do cadastro novo vem da consulta e fica travado (o banco confere duplicado por ele).
      campo = '<input id="ue_cpf" value="' + e(v) + '" inputmode="numeric" maxlength="14"' + (modo === 'novo' ? ' readonly' : '') + '>';
    } else if (k === 'nasc') {
      campo = '<input id="ue_nasc" value="' + e(v) + '" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa">';
    } else if (k === 'tel') {
      campo = '<input id="ue_tel" value="' + e(v) + '" inputmode="tel">';
    } else {
      campo = '<input id="ue_' + k + '" value="' + e(v) + '">';
    }
    return '<div class="' + cls + '"><label>' + e(ROT[k]) + '</label>' + campo + '</div>';
  }

  /** A grade de cima como TEXTO (o modo visita compacto do antigo). */
  function cimaTexto(x) {
    return '<div class="uniG uniTx">' +
      CIMA.map(c => {
        const k = c[0];
        const cls = 'uc' + (c[1] === 2 ? ' s2' : '');
        const v = k === 'rev' ? (x.rev ? revTg(x.rev) : 'não') : e(T(x[k]) || '—');
        return '<div class="' + cls + '"><label>' + e(ROT[k]) + '</label><div class="ucT">' + v + '</div></div>';
      }).join('') +
      '<button type="button" class="ghost sm ucPen" id="ueTudo" title="Editar todos os campos">✏️</button>' +
    '</div>';
  }

  function visitaHtml(x, modo, L) {
    const visita = modo === 'visita';
    const resp = visita ? T((eu && eu.nome) || '').toUpperCase() || T(x.vis_resp) : T(x.vis_resp);
    return '<div class="uniG" style="margin-top:10px">' +
      '<div class="uc"><label>Responsável</label><input id="ue_vis_resp" list="ueDlResp" value="' + e(resp) + '">' +
        '<datalist id="ueDlResp">' + (L.vis_resp || []).map(o => '<option value="' + e(o) + '">').join('') + '</datalist></div>' +
      '<div class="uc"><label>Data 1 <small>(já na planilha)</small></label>' +
        (visita ? '<div class="ucT">' + e(T(x.vis_data) || '—') + '</div>' : '<input id="ue_vis_data1" value="' + e(x.vis_data || '') + '">') + '</div>' +
      '<div class="uc"><label>Data 2 <small>(esta visita)</small></label><input id="ue_vis_data2" value="' + (visita ? hojeBr() : '') +
        '" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa"></div>' +
      '<div class="uc s3"><label>Situação da visita' + (visita && T(x.vis_sit) ? ' <small>(antes: ' + e(x.vis_sit) + ')</small>' : '') + '</label>' +
        '<input id="ue_vis_sit" list="ueDlSit" value="' + (visita ? '' : e(x.vis_sit || '')) + '">' +
        '<datalist id="ueDlSit">' + (L.vis_sit || []).map(o => '<option value="' + e(o) + '">').join('') + '</datalist></div>' +
    '</div>';
  }

  function membrosHtml(x) {
    const ms = membros5(x.membros);
    return '<div class="ftit">Moradores 2 a 6</div>' +
      '<table class="uniMb"><thead><tr><th>#</th><th>Nome</th><th>Nascimento</th><th>CPF</th><th>Parentesco</th></tr></thead><tbody>' +
      ms.map((m, i) => '<tr><td>' + (i + 2) + '</td>' +
        '<td><input data-mb="' + i + '" data-k="nome" value="' + e(m.nome) + '"></td>' +
        '<td><input data-mb="' + i + '" data-k="nasc" value="' + e(m.nasc) + '" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa"></td>' +
        '<td><input data-mb="' + i + '" data-k="cpf" value="' + e(m.cpf) + '" inputmode="numeric" maxlength="14"></td>' +
        '<td><input data-mb="' + i + '" data-k="par" value="' + e(m.par) + '" list="ueDlPar"></td></tr>').join('') +
      '</tbody></table>' +
      '<datalist id="ueDlPar">' + PARENTESCO.map(o => '<option value="' + e(o) + '">').join('') + '</datalist>';
  }

  /**
   * modo: 'tudo' (Editar), 'visita' (Lançar visita: o topo vira texto, só a visita é editada)
   * ou 'novo' (cadastro novo: a visita fica recolhida num <details>).
   */
  function editar(x, modo, depois) {
    if (!x) return;
    const L = S.listas[x.aba] || {};
    const aver = x.aba === 'AVER';
    const novo = modo === 'novo';
    const compacto = modo === 'visita';

    const cima = compacto ? cimaTexto(x)
      : '<div class="uniG">' + CIMA.filter(c => !(novo && c[0] === 'rev')).map(c => celula(c[0], c[1], x, modo, L)).join('') + '</div>';
    const ab = aver
      ? '<div class="uniG" style="margin-top:10px"><div class="uc s2"><label>' + ROT.tipo_aver + '</label>' +
          selLista('ue_tipo_aver', L.tipo_aver, x.tipo_aver, '') + '</div></div>'
      : '';
    const vis = novo
      ? '<details class="uniVisD"><summary>Visita (se já foi feita)</summary>' + visitaHtml(x, modo, L) + '</details>'
      : visitaHtml(x, modo, L);

    const j = App.janela(
      '<h2>' + (novo ? 'Novo cadastro na ' + e(NOME_ABA[x.aba]) : e(x.nome || '(sem nome)') +
        ' <small>(' + e(NOME_ABA[x.aba]) + ', linha ' + e(x.linha) + ')</small>') + '</h2>' +
      (novo ? '<p class="sub">A linha nova é criada na planilha em até 1 minuto (as colunas A e C ficam com a data de hoje).</p>'
        : compacto ? '<p class="sub">Lançar visita: preencha a data e a situação desta visita. Para mudar outros campos, clique no ✏️.</p>'
        : '<p class="sub">Linha ' + e(x.linha) + '. A "última atualização" é preenchida quando o status passa a ATUALIZADO. Campo vazio apaga o valor.</p>') +
      (x.conflito ? '<div class="pr uniConf">A planilha foi mudada por outra pessoa e ela vale: ' + e(x.conflito) + '</div>' : '') +
      '<div id="ueJ">' + cima + ab + vis + (aver && !compacto ? membrosHtml(x) : '') + '</div>' +
      '<div class="acs"><button type="button" class="ok" id="ueSalvar">' + (novo ? 'Criar cadastro' : compacto ? 'Salvar visita' : 'Salvar') + '</button>' +
      '<button type="button" class="sec" id="ueCancelar">Cancelar</button></div>',
      true);

    const q = s => j.el.querySelector(s);
    q('#ueCancelar').onclick = j.fechar;
    const pen = q('#ueTudo');
    if (pen) pen.onclick = () => { j.fechar(); editar(x, 'tudo', depois); };

    // As máscaras (CPF, datas, telefone), como no antigo.
    const masc = (sel, f) => j.el.querySelectorAll(sel).forEach(i => {
      i.addEventListener('input', () => { const v = f(i.value); if (i.value !== v) i.value = v; });
    });
    masc('#ue_cpf, [data-k="cpf"]', maskCpf);
    masc('#ue_nasc, #ue_vis_data2, [data-k="nasc"]', maskData);
    masc('#ue_tel', maskTel);

    q('#ueSalvar').onclick = () => salvar(j, q('#ueSalvar'), x, modo, depois);
  }

  /**
   * Para outras telas (o relatório): garante as listas suspensas da aba antes de abrir a
   * edição. depois() roda quando salvar der certo (o relatório recarrega a lista dele).
   */
  async function editarDeFora(x, modo, depois) {
    if (!x) return;
    if (!S.listas[x.aba]) {
      try { S.listas[x.aba] = await BD.rpc('uni_listas', { p_aba: x.aba }) || {}; } catch (err) { /* sem listas: caixas de texto */ }
    }
    editar(x, modo, depois);
  }

  /** Cadastro novo já preenchido (a REVISÃO sem cadastro, no relatório). */
  function novoCom(d, depois) {
    d = d || {};
    return editarDeFora({ aba: d.aba || 'UNI', linha: 0, cpf: maskCpf(d.cpf), nome: T(d.nome).toUpperCase(), tel: maskTel(d.tel), membros: [] }, 'novo', depois);
  }

  /** Os valores da janela: só os campos que estão na tela (o resto não vai). */
  function valoresJanela(j, x, modo) {
    const q = s => j.el.querySelector(s);
    const vals = {};
    ['status', 'cpf', 'nome', 'nasc', 'mae', 'tel', 'endereco', 'bairro', 'setor', 'situacao', 'atualizacao',
      'motivo', 'motivacao', 'tipo_aver', 'vis_resp'].forEach(k => {
      const i = q('#ue_' + k);
      if (i) vals[k] = T(i.value);
    });
    // Maiúsculas no que foi digitado — mas um valor que só difere da planilha em maiúscula/
    // minúscula fica como está lá (senão salvar "mudaria" um campo que ninguém tocou).
    ['nome', 'mae', 'vis_resp'].forEach(k => { if (vals[k] !== undefined) vals[k] = maiusc(vals[k], x[k]); });

    // A visita: data 1 (o que já está na célula) + data 2 (esta visita), juntadas.
    const d2 = T(q('#ue_vis_data2') && q('#ue_vis_data2').value);
    const d1 = modo === 'visita' ? T(x.vis_data) : T(q('#ue_vis_data1') ? q('#ue_vis_data1').value : '');
    vals.vis_data = junta(d1, d2);
    const sit = T(q('#ue_vis_sit') && q('#ue_vis_sit').value);
    vals.vis_sit = modo === 'visita' ? junta(x.vis_sit, sit.toUpperCase()) : maiusc(sit, x.vis_sit);

    let membros;
    if (x.aba === 'AVER' && j.el.querySelector('[data-mb]')) {
      membros = membros5([]);
      j.el.querySelectorAll('[data-mb]').forEach(i => { membros[Number(i.dataset.mb)][i.dataset.k] = T(i.value).toUpperCase(); });
    }
    return { vals: vals, membros: membros, d2: d2 };
  }

  async function salvar(j, b, x, modo, depois) {
    const avisa = () => { if (typeof depois === 'function') { try { depois(); } catch (err) { } } };
    const r0 = valoresJanela(j, x, modo);
    const vals = r0.vals;
    if (r0.d2 && !dataOk(r0.d2)) return App.aviso('Data 2 da visita inválida (use dd/mm/aaaa).', 'err');
    if (modo === 'visita' && !r0.d2) return App.aviso('Preencha a data desta visita (Data 2).', 'err');
    if (vals.nasc && !dataOk(vals.nasc)) return App.aviso('Data de nascimento inválida (use dd/mm/aaaa).', 'err');
    if (vals.nome !== undefined && !vals.nome) return App.aviso('O nome não pode ficar vazio.', 'err');
    if (r0.membros && r0.membros.some(m => m.nasc && !dataOk(m.nasc))) return App.aviso('Data de nascimento de um morador inválida (use dd/mm/aaaa).', 'err');

    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      if (modo === 'novo') {
        const r = await BD.rpc('uni_novo', { p: { aba: x.aba, campos: vals, membros: r0.membros || [] } });
        if (r && r.duplicado) {
          App.aviso(r.mensagem, 'err');
          j.fechar();
          if (r.item) editar(r.item, 'tudo', depois);
          return;
        }
        App.aviso((r && r.mensagem) || 'Cadastro enviado para a planilha.', 'ok');
        j.fechar();
        avisa();
        S.cpfRes = null; S.cpf = '';
        const nc = el && el.querySelector('#uniNc');
        if (nc) nc.value = '';
        desenhaCpf();
        if (S.buscou) busca();
        return;
      }
      const p = pedidoTela(x, vals, r0.membros);
      if (!Object.keys(p.campos).length && !p.membros) {
        App.aviso('Nada para alterar.', 'ok');
        j.fechar();
        return;
      }
      const r = await BD.rpc('uni_salvar', { p: p });
      App.aviso((r && r.mensagem) || 'Salvo.', 'ok');
      j.fechar();
      atualizaItem(r && r.item);
      avisa();
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** Troca o cartão salvo pelo que o banco devolveu e busca de novo depois (para o ⏳ sumir). */
  function atualizaItem(it) {
    if (!it || !el || !el.isConnected) return;
    let achou = false;
    [S.d && S.d.itens, S.cpfRes && S.cpfRes.itens].forEach(lista => {
      (lista || []).forEach((y, i) => { if (y.aba === it.aba && y.linha === it.linha) { lista[i] = it; achou = true; } });
    });
    desenhaLista();
    desenhaCpf();
    if (achou || S.buscou) {
      clearTimeout(reTimer);
      reTimer = setTimeout(() => { if (el && el.isConnected && S.buscou) busca(); }, 70000);
    }
  }

  // ---------- Consulta + termos (Consulta Unipessoal, formulário UNICONS) ----------

  function consulta(x) {
    if (!x) return;
    if (typeof Form === 'undefined' || !Form.abrir) return App.aviso('Os formulários não carregaram. Recarregue a página.', 'err');
    Form.abrir({
      form: 'UNICONS',
      demanda: 'CONSULTA UNIPESSOAL',
      atendimento_id: null,
      pessoa: { nome: x.nome, cpf: x.cpf },
      desc: '',
      extra: {
        aba: x.aba, nome: x.nome, cpf: x.cpf, mae: x.mae, nasc: x.nasc, tel: x.tel,
        rua: x.endereco, bairro: x.bairro,
        // O formulário espera INCLUSAO/ATUALIZACAO sem acento (decide CNO/RDO).
        atualizacao: chave(x.atualizacao),
        membros: membros5(x.membros).filter(m => m.nome)
      },
      aoGerar: res => voltaDoForm(x, res),
      aoDescricao: () => { }
    });
  }

  /** Depois de gerar a Consulta: completa a linha com o que o formulário tinha (doForm). */
  async function voltaDoForm(x, res) {
    const p = doForm(x, res && res.p, res && res.f);
    if (!p) return;
    try {
      const r = await BD.rpc('uni_salvar', { p: p });
      if (r && r.mensagem && r.mensagem !== 'Nada para alterar.') App.aviso('Linha ' + x.linha + ': ' + r.mensagem, 'ok');
      atualizaItem(r && r.item);
    } catch (err) {
      App.aviso('O formulário foi gerado, mas a linha da planilha não foi ajustada: ' + ((err && err.message) || err), 'err');
    }
  }

  // Todos os perfis (decisão do Irving, 06/12/2026). O banco confere a sessão em toda função.
  Acomp.registrar({ id: 'uni', titulo: 'Unipessoal', pode: u => !!u, abrir: abrir });

  return { editar: editarDeFora, novoCom, maskCpf, maskData, maskTel, hojeBr, chave, junta, maiusc, dataOk, membros5, membrosIguais, enderecoDoForm, doForm, pedidoTela };
})();
