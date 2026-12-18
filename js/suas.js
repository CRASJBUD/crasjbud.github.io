/* =====================================================================================
   suas.js — PARTE 8a: a tela SUAS (Acompanhamento → SUAS), só para técnicos.
   É o rSuas/suLista/suCheca/suEd/suSalva do sistema antigo (Index.html antigo ~2427–2494),
   com os mesmos textos e a mesma ordem — mas agora lendo e gravando no BANCO.
   Por quê: a tela ficou rápida (não abre planilha) e a planilha PRONTUÁRIOS SUAS vira
   cópia: o ajudante cria no fim do dia a linha dos prontuários NOVOS e preenche só as
   células VAZIAS dos que já estão lá. Alterar um prontuário que já está na planilha só vai
   pelo botão "📤 Enviar alteração para a planilha" (decisão do Irving, 05/12/2026).
   Quem vê: PSICOSSOCIAL ou GERAL (o banco confere de novo em toda função).
   O selo SUAS do atendimento continua vindo dos alertas (que leem a planilha), como antes.
   ===================================================================================== */
const Suas = (() => {
  const e = App.esc;

  // ---------- funções puras (testadas no Node) ----------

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

  /** O identificador da coluna C: "NIS: …" é NIS; sem prefixo é CPF (o suas_ident_ do antigo). */
  function ident(v) {
    const s = String(v == null ? '' : v).trim();
    return {
      tipo: /^NIS\b/i.test(s) ? 'NIS' : 'CPF',
      num: s.replace(/^(NIS|CPF)\s*:?\s*/i, '').replace(/\D/g, '')
    };
  }

  /** Os códigos marcados ("01, 08" → ['01','08']), como o suCods do antigo. */
  function codigos(v) {
    return String(v == null ? '' : v).split(/[^A-Z0-9]+/i).map(s => s.trim().toUpperCase()).filter(Boolean);
  }

  /** O próximo número livre, igual ao suas_proximoNum_ (o banco também sugere; isto é reserva). */
  function proximo(numeros, aa, usarEletronico) {
    let max = 0, ult = '';
    (numeros || []).forEach(v => {
      const m = /^\s*(\d+)/.exec(String(v == null ? '' : v));
      if (!m) return;
      const n = Number(m[1]);
      if (n >= max) { max = n; ult = String(v); }
    });
    const eletr = usarEletronico === undefined ? /ELETR/i.test(ult) : !!usarEletronico;
    return (max + 1) + '/' + String(aa == null ? '' : aa) + (eletr ? ' Eletrônico' : '');
  }

  /** O ano de dois dígitos de hoje (Brasília não muda nada aqui: o ano é o mesmo). */
  function aaAtual() { return String(new Date().getFullYear()).slice(-2); }

  /** 'dd/mm/aaaa' de hoje (para o novo prontuário já vir com a data de entrada). */
  function hojeBr() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mm + '/' + d.getFullYear();
  }

  /** Data completa dd/mm/aaaa (e que existe no calendário)? O mesmo dataOk do unipessoal.js. */
  function dataOk(v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return false;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return d.getFullYear() === Number(m[3]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]);
  }

  /**
   * Junta a data 2 (b) no que já está na abertura (a), sem repetir — a mesma ideia do
   * junta() da visita do Unipessoal: b vazio = fica a; a vazio = b; b já está lá = fica a;
   * senão "a // b". As datas antigas da planilha às vezes usam " e " ou ",": também contam
   * como separador na hora de ver se a data já está lá. (O banco faz a mesma conta no
   * suas_junta_datas_, para a reabertura automática.)
   */
  function juntaDatas(a, b) {
    a = String(a == null ? '' : a).trim(); b = String(b == null ? '' : b).trim();
    if (!b) return a;
    if (!a) return b;
    if (a.split(/\s*(?:\/\/|\n|,|\s+[eE]\s+)\s*/).some(p => p.trim() === b)) return a;
    return a + ' // ' + b;
  }

  /** Um status marcado como checado? (a coluna Q é "SIM" ou vazio, como no antigo). */
  function checado(v) { return /^S/i.test(String(v == null ? '' : v).trim()); }

  // ---------- estado ----------
  const S = { q: '', fs: '', fc: '', tec: '', ord: 'novo', d: null };
  let el = null;
  let seq = 0;        // para a resposta de uma busca antiga não passar por cima da nova
  let focarQ = false; // depois de buscar, o cursor volta para a caixa de busca

  const ROT = {
    num: 'Nº do prontuário',
    nome: 'Nome do responsável familiar',
    cpf: 'CPF',
    status: 'Status',
    entrada: 'Data de entrada no CRAS',
    abertura: 'Data de abertura / reabertura',
    encerramento: 'Encerramento',
    tecnico: 'Técnico de referência',
    obs: 'Observações',
    orgao: 'Órgão',
    oficio: 'Envio de ofício',
    acesso: 'Forma de acesso da família ao CRAS',
    paif: 'Códigos de inclusão no PAIF e encaminhamentos',
    perfil: 'Perfil da família (RMA B.1 a B.6)'
  };
  const DATAS = { entrada: 1, abertura: 1, encerramento: 1 };

  // ---------- a tela ----------

  function abrir(elemento) {
    el = elemento;
    S.q = ''; S.fs = ''; S.fc = ''; S.tec = ''; S.ord = 'novo'; S.d = null;
    carrega();
  }

  async function carrega() {
    if (!el) return;
    const meu = ++seq;
    if (!S.d) el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando os prontuários…</div>';
    const r = await App.tarefa(() => BD.rpc('suas_listar', {
      p_q: S.q, p_status: S.fs, p_tecnico: S.tec, p_checados: S.fc, p_limite: 300, p_ordem: S.ord
    }), '');
    if (meu !== seq) return;            // chegou uma resposta velha: a nova manda
    if (r === undefined) {
      if (!S.d) el.innerHTML = '<div class="card"><p class="sub">Não deu para carregar os prontuários SUAS.</p></div>';
      return;
    }
    if (!el.isConnected) return;
    S.d = r;
    desenha();
  }

  function desenha() {
    const D = S.d, L = D.listas || {};
    const tecs = (L.tecnico || []).slice();
    const u = (App.ctx() || {}).usuario || {};
    const podeCmp = !!u.adm || ((u.funcoes || []).indexOf('CASOS') >= 0);

    el.innerHTML =
      '<div class="card">' +
        '<div class="row">' +
          '<h2 style="margin:0;flex:1">Prontuários SUAS <small>(' + D.geral + ')</small></h2>' +
          '<button type="button" class="ok sm" id="suNovo">＋ Novo prontuário</button>' +
          (podeCmp
            ? '<button type="button" class="sec sm" id="suCmp" title="Escreve uma aba provisória na planilha dos Casos de rede comparando os nomes (pode apagar depois)">Comparar com a Casos de rede</button>'
            : '') +
        '</div>' +
        (D.geral === 0
          ? '<p class="sub" style="color:#b00020">Os prontuários ainda não foram importados. ' +
            'O Adm roda <b>ajSuasImportar</b> no editor do ajudante.</p>'
          : '<p class="sub">A tela grava no sistema. A planilha recebe cópia no fim do dia ' +
            '(só prontuários novos e células vazias); alterar um prontuário que já está lá só ' +
            'pelo botão “📤 Enviar alteração para a planilha”.</p>') +
        '<div class="row filtroL">' +
          '<input id="suQ" placeholder="Filtrar por nome, CPF, NIS, nº, observação ou órgão." value="' + e(S.q) + '">' +
          '<select id="suTec"><option value="">Todos os técnicos</option>' +
            tecs.map(t => '<option' + (S.tec === t ? ' selected' : '') + '>' + e(t) + '</option>').join('') +
          '</select>' +
          '<select id="suOrd">' +
            [['novo', 'Mais novos primeiro'], ['planilha', 'Ordem da planilha'], ['nome', 'Nome (A-Z)']]
              .map(o => '<option value="' + o[0] + '"' + (S.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="chips-f" id="suSt"></div>' +
        '<div id="suCmpOut"></div>' +
        '<div id="suL"></div>' +
      '</div>';

    desenhaChips(L);
    desenhaLista();

    const q = s => el.querySelector(s);
    q('#suNovo').onclick = () => editar(null);
    if (q('#suCmp')) q('#suCmp').onclick = function () { comparar(this); };
    const inp = q('#suQ');
    const pegaQ = () => (inp && inp.isConnected ? inp.value : S.q);
    let t = null;
    inp.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { S.q = inp.value; focarQ = true; carrega(); }, 350);
    });
    q('#suTec').onchange = () => { S.q = pegaQ(); S.tec = q('#suTec').value; carrega(); };
    q('#suOrd').onchange = () => { S.q = pegaQ(); S.ord = q('#suOrd').value; carrega(); };
    // O cursor volta para a busca (o cartão inteiro é redesenhado a cada busca).
    if (focarQ) {
      focarQ = false;
      const i = el.querySelector('#suQ');
      if (i) { i.focus(); if (i.setSelectionRange) i.setSelectionRange(i.value.length, i.value.length); }
    }
  }

  /** Compara o SUAS com a Casos de rede (aba provisória na planilha dos casos; Adm ou CASOS). */
  async function comparar(btn) {
    const ok = await App.confirmar('Comparar o SUAS com a Casos de rede? O sistema escreve uma aba provisória na planilha dos casos (pode apagar depois).', 'Comparar');
    if (!ok) return;
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Comparando…';
    try {
      const r = await BD.ajudante('suasComparar', {});
      const out = el.querySelector('#suCmpOut');
      if (r && out) {
        out.innerHTML = '<div class="pr" style="margin:8px 0">Comparação pronta: <b>' + e(r.ambos) +
          '</b> em ambos (' + e(r.diferentes) + ' com status diferente) · <b>' + e(r.soSuas) +
          '</b> ativos só no SUAS · <b>' + e(r.soCr) + '</b> só na Casos de rede. ' +
          '<a class="abrir" href="' + e(r.url) + '" target="_blank" rel="noopener">↗ Abrir a aba provisória</a></div>';
        App.aviso('Comparação pronta.', 'ok');
      }
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  function desenhaChips(L) {
    const D = S.d, caixa = el.querySelector('#suSt');
    if (!caixa) return;
    // Os contadores são de TODOS os prontuários (como no antigo, que contava a lista inteira).
    const status = [['', 'Todos', D.geral]].concat((D.conta || []).map(x => [x.nome, x.nome, x.n]));
    caixa.innerHTML =
      status.map(o => '<button type="button" class="' + (S.fs === o[0] ? '' : 'sec') + ' sm" data-fs="' +
        e(o[0]) + '">' + e(o[1]) + ' <small>(' + o[2] + ')</small></button>').join('') +
      '<span style="display:inline-block;width:10px"></span>' +
      [['', 'Todos'], ['S', '✔ Checados (' + D.checados + ')'],
       ['N', 'Não checados (' + (D.geral - D.checados) + ')']]
        .map(o => '<button type="button" class="' + (S.fc === o[0] ? '' : 'sec') + ' sm" data-fc="' +
          e(o[0]) + '">' + o[1] + '</button>').join('');
    caixa.querySelectorAll('[data-fs]').forEach(b => {
      b.onclick = () => {
        const i = el.querySelector('#suQ');
        if (i) S.q = i.value;
        S.fs = b.dataset.fs;
        carrega();
      };
    });
    caixa.querySelectorAll('[data-fc]').forEach(b => {
      b.onclick = () => {
        const i = el.querySelector('#suQ');
        if (i) S.q = i.value;
        S.fc = b.dataset.fc;
        carrega();
      };
    });
  }

  function desenhaLista() {
    const D = S.d, caixa = el.querySelector('#suL');
    if (!caixa) return;
    if (!D.itens.length) {
      caixa.innerHTML = '<p class="sub">' +
        (D.geral === 0 ? 'Nenhum prontuário ainda.' : 'Nada encontrado com esses filtros.') + '</p>';
      return;
    }
    caixa.innerHTML = D.itens.map(x => itemHtml(x)).join('') +
      (D.truncado
        ? '<p class="sub">Mostrando ' + D.mostrando + ' de ' + D.total + '. Use a busca para achar os outros.</p>'
        : '');
    caixa.querySelectorAll('[data-ver]').forEach(c => {
      c.onclick = ev => {
        if (ev.target.closest('[data-checar],[data-enviar]')) return;   // os botões têm o seu clique
        const it = itemDe(c.dataset.ver);
        if (it) editar(it);
      };
    });
    caixa.querySelectorAll('[data-checar]').forEach(b => {
      b.onclick = ev => { ev.stopPropagation(); checar(b.dataset.checar, b); };
    });
    caixa.querySelectorAll('[data-enviar]').forEach(b => {
      b.onclick = ev => { ev.stopPropagation(); enviar(b.dataset.enviar, b); };
    });
  }

  function itemDe(id) { return (S.d.itens || []).find(x => String(x.id) === String(id)); }

  function itemHtml(x) {
    const ck = checado(x.checado);
    return '<div class="cd" data-ver="' + e(x.id) + '" style="cursor:pointer">' +
      '<div class="row">' +
        '<div style="flex:1;min-width:220px">' +
          '<b>' + e(x.nome || '(sem nome)') + '</b>' +
          // Sem o nº oficial (os ~300 antigos): o selo avisa; o técnico preenche na ficha.
          (x.numero ? '' : ' <span class="tg am">sem nº</span>') + '<br>' +
          '<small>' + (x.numero ? 'nº ' + e(x.numero) : e(x.codigo)) +
            (x.ident ? ' · ' + e(x.ident) : '') +
            (x.tecnico ? ' · ' + e(x.tecnico) : '') +
            (x.abertura ? ' · abertura ' + e(x.abertura) : '') + '</small>' +
          (x.pendente ? '<div style="margin-top:4px"><span class="tg am">alteração não enviada</span></div>' : '') +
          (!x.naPlanilha ? '<div style="margin-top:4px"><span class="tg az">entra na planilha no fim do dia</span></div>' : '') +
        '</div>' +
        // Os botões levam o CÓDIGO do sistema (S0001…): é ele que acha o prontuário (o nº
        // oficial pode estar vazio).
        '<button type="button" class="' + (ck ? 'ok' : 'ghost') + ' sm" data-checar="' + e(x.codigo) +
          '" title="' + (ck ? 'Checado (clique para desmarcar)' : 'Marcar como checado') + '">' +
          (ck ? '✔ checado' : 'checar') + '</button>' +
        (x.pendente
          ? '<button type="button" class="sec sm" data-enviar="' + e(x.codigo) + '">📤 Enviar alteração para a planilha</button>'
          : '') +
        (x.status ? '<span class="tg ' + (/^ATIVO/i.test(x.status) ? 'vd' : '') + '">' + e(x.status) + '</span>' : '') +
      '</div>' +
    '</div>';
  }

  // ---------- checar (coluna Q) sem abrir a ficha ----------

  async function checar(codigo, b) {
    const x = (S.d.itens || []).find(y => String(y.codigo) === String(codigo));
    if (!x) return;
    const marcar = checado(x.checado) ? '' : 'SIM';
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await BD.rpc('suas_checar', { p_codigo: x.codigo, p_valor: marcar });
      App.aviso(r.mensagem || 'Salvo.', 'ok');
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // ---------- "📤 Enviar alteração para a planilha" ----------

  async function enviar(codigo, b) {
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Enviando…';
    try {
      const r = await BD.rpc('suas_enviar', { p_codigo: codigo });
      App.aviso(r.mensagem || 'A alteração vai para a planilha.', 'ok');
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // ---------- a ficha (novo / editar) ----------

  /** (pura) O resumo das caixinhas para o "details": "01, 08" ou "nenhum marcado". */
  function resumoMx(v) {
    const t = codigos(v);
    return t.length ? t.join(', ') : 'nenhum marcado';
  }

  function marcas(k, lista, v) {
    const tem = codigos(v);
    return '<details class="suMx" data-mx="' + e(k) + '"><summary>' + e(resumoMx(v)) + '</summary>' +
      '<div class="suMxL">' +
      (lista || []).map(o => '<label><input type="checkbox" data-su="' + e(k) + '" value="' + e(o[0]) + '"' +
        (tem.indexOf(String(o[0]).toUpperCase()) >= 0 ? ' checked' : '') + '> <b>' + e(o[0]) + '</b> ' + e(o[1]) + '</label>').join('') +
      '</div></details>';
  }

  function valorMarcas(raiz, k) {
    const lista = [];
    raiz.querySelectorAll('input[data-su="' + k + '"]:checked').forEach(i => lista.push(i.value));
    return lista.join(', ');
  }

  function editar(item) {
    if (!S.d) return;
    const D = S.d, L = D.listas || {};
    const novo = !item;
    const x = item || {
      numero: D.proximo || proximo((D.itens || []).map(y => y.numero), aaAtual()),
      nome: '', ident: '', status: '', entrada: hojeBr(), abertura: hojeBr(), encerramento: '',
      tecnico: '', obs: '', orgao: '', oficio: '', acesso: '', paif: '', perfil: '', checado: '',
      ativado: '', desligado: ''
    };
    const idt = ident(x.ident);

    // Um campo com lista: <select> com a lista da planilha; sem lista, <input>.
    const comLista = (k, rotulo) => {
      const op = L[k] || [], v = String(x[k] || '').trim();
      if (!op.length) {
        return '<div><label>' + e(rotulo) + '</label><input id="suF_' + k + '" value="' + e(v) + '"></div>';
      }
      return '<div><label>' + e(rotulo) + '</label><select id="suF_' + k + '"><option value=""></option>' +
        op.map(o => '<option' + (String(o) === v ? ' selected' : '') + '>' + e(o) + '</option>').join('') +
        (v && op.indexOf(v) < 0 ? '<option selected>' + e(v) + '</option>' : '') +
        '</select></div>';
    };

    const data = k => '<div><label>' + e(ROT[k]) + '</label><input id="suF_' + k + '" value="' + e(x[k] || '') +
      '" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa"></div>';

    // A forma de acesso: a lista fixa do Formulário 2 (código + texto); guarda só o código.
    const acessoSel = () => {
      const op = L.acesso || [];
      const cod = String(x.acesso || '').trim().slice(0, 2);
      if (!op.length) return '<div><label>' + e(ROT.acesso) + '</label><input id="suF_acesso" value="' + e(x.acesso || '') + '"></div>';
      return '<div><label>' + e(ROT.acesso) + '</label><select id="suF_acesso"><option value=""></option>' +
        op.map(o => '<option value="' + e(o[0]) + '"' + (String(o[0]) === cod ? ' selected' : '') + '>' +
          e(o[0]) + ' - ' + e(o[1]) + '</option>').join('') +
        '</select></div>';
    };

    // O nº oficial só se digita no novo ou quando está VAZIO (os antigos sem número); depois
    // de preenchido fica travado, como antes.
    const numLivre = novo || !x.numero;
    const j = App.janela(
      '<h2>' + (novo ? 'Novo prontuário' : e(x.nome || 'Prontuário') +
        ' <small>(' + (x.numero ? 'nº ' + e(x.numero) : 'sem nº · ' + e(x.codigo)) + ')</small>') + '</h2>' +
      (novo ? '<p class="sub">O número já vem com o próximo da sequência (dá para mudar).</p>' : '') +
      (!novo && !x.numero
        ? '<p class="sub">Este prontuário está sem o nº oficial. Se souber o número, digite e salve: ' +
          'depois de salvo ele fica travado.</p>'
        : '') +
      '<div id="suJ">' +
        '<div class="g2">' +
          '<div><label>Nº do prontuário</label><input id="suF_num" value="' + e(x.numero || '') + '"' +
            (numLivre ? '' : ' readonly') + '></div>' +
          comLista('status', ROT.status) +
        '</div>' +
        '<div class="g2">' +
          '<div><label>' + e(ROT.nome) + '</label><input id="suF_nome" value="' + e(x.nome || '') + '"></div>' +
          '<div><label>' + e(ROT.cpf) + '</label><div class="row" style="gap:6px;flex-wrap:nowrap">' +
            '<select id="suF_idt" style="width:auto"><option' + (idt.tipo === 'CPF' ? ' selected' : '') + '>CPF</option>' +
            '<option' + (idt.tipo === 'NIS' ? ' selected' : '') + '>NIS</option></select>' +
            '<input id="suF_cpf" value="' + e(idt.num) + '" inputmode="numeric" maxlength="14">' +
          '</div></div>' +
        '</div>' +
        // Abertura / reabertura com 2 datas, como a visita do Unipessoal (17/12/2026): a
        // "Data 1" é o que já está gravado (texto livre, pode ter mais de uma data) e a
        // "Data 2" é a reabertura nova, que entra junto ("data 1 // data 2"), nunca por cima.
        '<div class="g2">' + data('entrada') + data('encerramento') + '</div>' +
        '<div class="g2">' +
          '<div><label for="suF_abertura">Abertura / reabertura <small>(data 1, já gravada)</small></label>' +
            '<input id="suF_abertura" value="' + e(x.abertura || '') + '"' + (novo ? ' inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa"' : '') + '></div>' +
          '<div><label for="suF_abertura2">Reabertura <small>(data 2)</small></label>' +
            '<input id="suF_abertura2" value="" inputmode="numeric" maxlength="10" placeholder="dd/mm/aaaa"></div>' +
        '</div>' +
        '<p class="sub" id="suReab" style="margin:0 0 6px;display:none">Voltou de DESLIGADO para ATIVO: a data de hoje foi sugerida como reabertura (dá para trocar). A abertura antiga fica.</p>' +
        '<div class="g2">' + comLista('tecnico', ROT.tecnico) + comLista('orgao', ROT.orgao) + '</div>' +
        '<div><label>' + e(ROT.oficio) + '</label><input id="suF_oficio" value="' + e(x.oficio || '') + '"></div>' +
        '<div class="ftit">Formulário 2 - CRAS (RMA)</div>' +
        (!novo && (x.ativado || x.desligado)
          ? '<p class="sub" style="margin:0 0 6px">Pelo sistema: ' +
            (x.ativado ? 'ativado em <b>' + e(x.ativado) + '</b>' : '') +
            (x.ativado && x.desligado ? ' · ' : '') +
            (x.desligado ? 'desligado em <b>' + e(x.desligado) + '</b>' : '') +
            ' (colunas O e P; ao mudar o status, a data de hoje vai para lá).</p>'
          : '') +
        acessoSel() +
        '<div class="g2">' +
          '<div><label>' + e(ROT.paif) + '</label>' + marcas('paif', L.paif, x.paif) + '</div>' +
          '<div><label>' + e(ROT.perfil) + '</label>' + marcas('perfil', L.perfil, x.perfil) + '</div>' +
        '</div>' +
        '<div><label>' + e(ROT.obs) + '</label><textarea id="suF_obs" rows="3">' + e(x.obs || '') + '</textarea></div>' +
      '</div>' +
      '<div class="acs"><button type="button" class="ok" id="suSalvar">' +
        (novo ? 'Criar prontuário' : 'Salvar') + '</button>' +
      '<button type="button" class="sec" id="suCancelar">Cancelar</button></div>',
      true);

    const q = s => j.el.querySelector(s);
    q('#suCancelar').onclick = j.fechar;

    // CPF com a máscara, NIS só números (como o antigo).
    const cpf = q('#suF_cpf'), tipo = q('#suF_idt');
    const arruma = () => {
      const v = tipo.value === 'CPF' ? maskCpf(cpf.value) : soDigitos(cpf.value).slice(0, 11);
      if (cpf.value !== v) cpf.value = v;
    };
    tipo.onchange = () => { cpf.value = ''; cpf.focus(); };
    cpf.addEventListener('input', arruma);

    // As datas: a máscara dd/mm/aaaa.
    ['entrada', 'encerramento', 'abertura2'].concat(novo ? ['abertura'] : []).forEach(k => {
      const i = q('#suF_' + k);
      if (!i) return;
      i.addEventListener('input', () => { const v = maskData(i.value); if (i.value !== v) i.value = v; });
    });

    // O "details" das caixinhas: o resumo acompanha o que está marcado (suMxSum do antigo).
    j.el.querySelectorAll('details[data-mx]').forEach(d => {
      d.addEventListener('change', () => {
        const k = d.dataset.mx;
        const vals = [];
        d.querySelectorAll('input:checked').forEach(i => vals.push(i.value));
        const s = d.querySelector('summary');
        if (s) s.textContent = vals.length ? vals.join(', ') : 'nenhum marcado';
      });
    });

    // DESLIGADO → ATIVO: sugere a data de hoje como reabertura (data 2). O banco faz o mesmo
    // se ninguém escrever nada, mas aqui o técnico vê e pode trocar pela data certa.
    const st = q('#suF_status');
    const antes = String(x.status || '').trim().toUpperCase();
    if (st && !novo && /^DESLIG/.test(antes)) {
      st.addEventListener('change', () => {
        const ativo = String(st.value || '').trim().toUpperCase() === 'ATIVO';
        const d2 = q('#suF_abertura2');
        if (ativo && !d2.value) d2.value = hojeBr();
        if (!ativo && d2.value === hojeBr()) d2.value = '';
        q('#suReab').style.display = ativo ? '' : 'none';
      });
    }

    q('#suSalvar').onclick = () => salvar(j, q('#suSalvar'), item);
  }

  async function salvar(j, b, item) {
    const q = s => j.el.querySelector(s);
    const vals = {
      id: item ? item.id : '',
      // O banco só aceita trocar o nº quando ele estava vazio (no novo, sempre).
      numero: item && item.numero ? item.numero : String(q('#suF_num').value || '').trim(),
      nome: q('#suF_nome').value,
      ident_tipo: q('#suF_idt').value,
      cpf: q('#suF_cpf').value,
      status: q('#suF_status').value,
      entrada: q('#suF_entrada').value,
      abertura: juntaDatas(q('#suF_abertura').value, q('#suF_abertura2').value),
      encerramento: q('#suF_encerramento').value,
      tecnico: q('#suF_tecnico').value,
      orgao: q('#suF_orgao').value,
      oficio: q('#suF_oficio').value,
      acesso: q('#suF_acesso') ? q('#suF_acesso').value : '',
      paif: valorMarcas(j.el, 'paif'),
      perfil: valorMarcas(j.el, 'perfil'),
      obs: q('#suF_obs').value
    };
    if (!String(vals.nome || '').trim()) return App.aviso('Preencha o nome do responsável familiar.', 'err');
    const d2 = String(q('#suF_abertura2').value || '').trim();
    if (d2 && !dataOk(d2)) return App.aviso('Data 2 da reabertura inválida (use dd/mm/aaaa).', 'err');

    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      let r = await BD.rpc('suas_salvar', { p: vals });
      if (r && r.conflito) {
        const mesmo = await App.confirmar(r.mensagem || 'Este CPF já tem prontuário. Criar outro mesmo assim?', 'Criar mesmo assim');
        if (!mesmo) return;
        vals.confirmar = true;
        r = await BD.rpc('suas_salvar', { p: vals });
      }
      App.aviso((r && r.mensagem) || 'Prontuário salvo.', 'ok');
      j.fechar();
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // Só técnico (no antigo: S.ctx.tec). O banco confere de novo em cada função.
  Acomp.registrar({ id: 'suas', titulo: 'SUAS', pode: u => !!(u && u.tec), abrir: abrir });

  return { ident, maskCpf, maskData, codigos, proximo, hojeBr, checado, resumoMx, dataOk, juntaDatas };
})();
