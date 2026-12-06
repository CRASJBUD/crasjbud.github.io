/* =====================================================================================
   comunicados.js — PARTE 8b: os COMUNICADOS.
      • o triângulo ⚠ do topo (#bAv), com o número de pendentes e a cor (amarela/vermelha),
        abre o painel com os comunicados (o avAbre/avDesenha do sistema antigo);
      • a janela de leitura (avLer) com "Li e estou ciente" (pede a SENHA, conferida pelo
        Supabase em Conta.pedirSenha) e "Adiar" no VERMELHO;
      • a página "Comunicados e orientações" (menu da conta → #bMenuCom): busca e consulta;
        o Adm publica, encerra, exclui, vê quem leu/quem falta e imprime a folha de
        assinaturas pelo navegador (como o comFolha).
   Regras (no banco, sql/23): OBRIGATÓRIO abre sozinho e bloqueia até confirmar; VERMELHO
   abre sozinho e pode ser adiado nas primeiras 48 h; AMARELO só acende o triângulo;
   ORIENTAÇÃO fica só para consulta. O que foi publicado antes da conta existir só aparece
   na página (não cobra leitura), salvo o que foi mandado para o login.
   Os manuais/guias do sistema antigo NÃO entraram (ficaram fora desta parte).
   ===================================================================================== */
const Comunicados = (() => {
  const e = App.esc;
  const TIPOS = [
    ['AMARELO', 'AMARELO - só confirmar a leitura'],
    ['VERMELHO', 'VERMELHO - abre sozinho, pode adiar até 2 dias'],
    ['OBRIGATÓRIO', 'OBRIGATÓRIO - bloqueia até ler'],
    ['ORIENTAÇÃO', 'ORIENTAÇÃO - só fica guardada para consulta (sem confirmação)']
  ];
  const AV_MAX = 10;   // quantos comunicados o painel mostra (o resto fica em "Ver todos")

  // ---------- estado ----------
  let itens = [];          // o com_meus da pessoa
  let pend = 0, cor = '', adm = false;
  let tmr = null, loginAtual = '', lendo = false, retry = null;
  const dispensados = {};  // ids que a pessoa fechou sem confirmar (não reabrem sozinhos)

  // ---------- funções puras (testadas no Node) ----------

  /** O tipo como o banco escreve (ou ''). */
  function tipoDe(v) {
    const k = String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    if (k === 'OBRIGATORIO') return 'OBRIGATÓRIO';
    if (k === 'VERMELHO') return 'VERMELHO';
    if (k === 'AMARELO') return 'AMARELO';
    if (k === 'ORIENTACAO') return 'ORIENTAÇÃO';
    return '';
  }

  /** O "público" a partir das caixinhas (nenhuma marcada = todos = []). */
  function publicoEscolhido(checks) {
    return (checks || []).map(x => String(x).toUpperCase())
      .filter(x => ['OFICIAL', 'PSICOSSOCIAL', 'GERAL', 'ADMIN'].indexOf(x) >= 0)
      .filter((x, i, a) => a.indexOf(x) === i);
  }

  /** A cor da bolinha do painel (a mesma do antigo: err = vermelho, warn = amarelo). */
  function corDoItem(x) {
    if (x.confirmado) return '';
    return (x.tipo === 'AMARELO') ? 'warn' : 'err';
  }

  /** A etiqueta do tipo (o antigo usava "pf" no amarelo e "cond" no resto). */
  function tagTipo(t) {
    if (t === 'AMARELO') return '<span class="tg am">' + e(t) + '</span>';
    if (t === 'ORIENTAÇÃO') return '<span class="tg">' + e(t) + '</span>';
    return '<span class="tg cond">' + e(t) + '</span>';
  }

  // ---------- carga ----------

  /** Chamado pelo topo depois do login: carrega agora e de minuto em minuto. */
  function iniciar() {
    const u = (App.ctx() || {}).usuario;
    if (!u) return;
    if (loginAtual === u.login && tmr) return;
    loginAtual = u.login;
    itens = []; pend = 0; cor = ''; adm = false;
    Object.keys(dispensados).forEach(k => { delete dispensados[k]; });
    carrega();
    if (tmr) clearInterval(tmr);
    tmr = setInterval(carrega, 60000);
  }

  async function carrega() {
    if (!(App.ctx() || {}).usuario) return;
    // Fora do sistema (tela de login) ou com a aba escondida não consulta: na volta, o
    // próximo minuto atualiza (não gasta pedido à toa).
    const app = document.getElementById('telaApp');
    if (!app || app.classList.contains('hide') || document.hidden) return;
    let r;
    try {
      r = await BD.rpc('com_meus');
    } catch (erro) {
      // É uma consulta de fundo: não enche a tela de aviso; fica no log.
      if (App.logErro) App.logErro('comunicados', erro.message || erro);
      return;
    }
    itens = (r && r.itens) || [];
    pend = (r && r.pendentes) || 0;
    cor = (r && r.cor) || '';
    adm = !!(r && r.adm);
    botao();
    const p = document.getElementById('avPanel');
    if (p && !p.classList.contains('hide')) desenhaPainel();
    espera();
  }

  /** O triângulo do topo: a bolinha com o número e a cor (o avBtn do antigo). */
  function botao() {
    const b = document.getElementById('bAv');
    if (!b) return;
    b.classList.toggle('r', cor === 'vm');
    b.classList.toggle('y', cor === 'am');
    let nb = b.querySelector('.nb');
    if (pend > 0) {
      if (!nb) { nb = document.createElement('span'); nb.className = 'nb'; b.appendChild(nb); }
      nb.textContent = pend;
    } else if (nb) {
      nb.remove();
    }
    b.title = pend ? pend + ' comunicado(s) para confirmar a leitura' : 'Comunicados (nenhum pendente)';
  }

  /** Abre sozinho o OBRIGATÓRIO (bloqueia) ou o VERMELHO que chegou a hora de mostrar.
   *  Se houver outra janela aberta, espera ela fechar (como no antigo). */
  function espera() {
    clearTimeout(retry);
    if (lendo) return;
    const b = itens.find(x => !x.confirmado && x.bloqueia)
      || itens.find(x => !x.confirmado && x.tipo === 'VERMELHO' && x.mostrar);
    if (!b || dispensados[b.id]) return;
    if (document.querySelector('.modal')) { retry = setTimeout(espera, 20000); return; }
    ler(b.id);
  }

  // ---------- o painel do triângulo ----------

  function fechaPainel() {
    const p = document.getElementById('avPanel');
    if (p) p.classList.add('hide');
  }

  function abre() {
    const p = document.getElementById('avPanel');
    if (!p) return;
    const estava = p.classList.contains('hide');
    fechaPainel();
    if (estava) { p.classList.remove('hide'); desenhaPainel(); }
  }

  function desenhaPainel() {
    const p = document.getElementById('avPanel');
    if (!p) return;
    const l = itens.filter(x => !x.orientacao);
    const naoLidos = l.filter(x => !x.confirmado);
    const lidos = l.filter(x => x.confirmado);
    // Os que faltam confirmar, e os lidos até completar AV_MAX (como no antigo).
    const mostra = naoLidos.concat(lidos.slice(0, Math.max(0, AV_MAX - naoLidos.length)));
    p.innerHTML =
      '<div class="row" style="padding:2px 6px 6px;gap:6px">' +
        '<b style="flex:1">Comunicados</b>' +
        (adm ? '<button type="button" class="sm" id="avNovo">＋ Novo</button>' : '') +
        '<button type="button" class="sec sm" id="avTodos">Ver todos / buscar</button>' +
      '</div>' +
      (mostra.length
        ? mostra.map(x => '<div class="avi' + (x.confirmado ? '' : ' nl') + '" data-av="' + e(x.id) + '">' +
            '<i class="' + corDoItem(x) + '"></i><div>Nº ' + x.numero + ' · ' + e(x.titulo) +
            '<small class="sub">' + e(x.tipo) + ' · ' + e(x.data) +
              (x.confirmado
                ? (x.confirmadoEm ? ' · lido em ' + e(x.confirmadoEm) : ' · lido')
                : ' · falta confirmar') +
            '</small></div></div>').join('')
        : '<p class="sub" style="padding:6px">Nenhum comunicado.</p>') +
      (l.length > mostra.length
        ? '<button type="button" class="lnk" style="width:100%" id="avAntigos">Ver os comunicados mais antigos</button>'
        : '') +
      manuaisHtml();

    p.querySelectorAll('[data-av]').forEach(d => {
      d.onclick = () => { fechaPainel(); ler(d.dataset.av); };
    });
    const q = s => p.querySelector(s);
    if (q('#avNovo')) q('#avNovo').onclick = () => { fechaPainel(); criar(); };
    q('#avTodos').onclick = () => { fechaPainel(); App.ir('com'); };
    if (q('#avAntigos')) q('#avAntigos').onclick = () => { fechaPainel(); App.ir('com'); };
  }

  // ---------- os manuais (06/12) ----------
  // Os guias rápidos ficam em tela/manual/ (gerados por manual/gerar-guias.js). Como no
  // sistema antigo, aparecem no fim do painel do triângulo: cada um vê o guia do próprio
  // perfil; o GERAL vê também o do Oficial e o do Psicossocial; o Adm vê todos, mais o do
  // Adm e o da coordenação (SUAS e RMA). Abrem numa aba nova (dá para imprimir dali).
  function manuaisDe(u) {
    if (!u) return [];
    if (u.adm) return ['GERAL', 'OFICIAL', 'PSICOSSOCIAL', 'ADM', 'SUAS_RMA'];
    if (u.perfil === 'GERAL') return ['GERAL', 'OFICIAL', 'PSICOSSOCIAL'];
    return [u.perfil];
  }
  const GUIAS = { OFICIAL: ['Guia-Oficial', 'Oficial administrativo'], PSICOSSOCIAL: ['Guia-Psicossocial', 'Psicossocial'],
    GERAL: ['Guia-Geral', 'Geral'], ADM: ['Guia-Adm', 'Administrador'], SUAS_RMA: ['Guia-SUAS-RMA', 'Coordenação: SUAS, Casos de rede e RMA'] };
  function manuaisHtml() {
    const ks = manuaisDe((App.ctx() || {}).usuario).filter(k => GUIAS[k]);
    if (!ks.length) return '';
    return '<div class="sub" style="padding:8px 6px 2px;border-top:1px solid var(--bd);margin-top:6px"><b>📘 Manuais</b></div>' +
      ks.map(k => '<a class="avi" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="manual/' +
        GUIAS[k][0] + '.html"><i></i><div>Guia rápido – ' + e(GUIAS[k][1]) + '</div></a>').join('');
  }

  // ---------- a janela de leitura ----------

  /** Abre um comunicado. Devolve a janela (ou nada se ele não está na lista). */
  function ler(id) {
    const x = itens.find(y => String(y.id) === String(id));
    if (!x) return;
    const bloq = !x.confirmado && !!x.bloqueia;
    lendo = true;

    const rodape = x.confirmado
      ? (x.orientacao ? ''
          : '<div class="pr">Leitura confirmada' + (x.confirmadoEm ? ' em ' + e(x.confirmadoEm) : '') + '.</div>') +
        '<div class="acs"><button type="button" class="sec" data-fechar>Fechar</button>' +
          (!x.orientacao && adm ? '<button type="button" class="sec" data-folha>🖨 Folha de assinaturas</button>' : '') +
        '</div>'
      : (bloq ? '<div class="pr">Para continuar usando o sistema, confirme a leitura deste comunicado.</div>' : '') +
        (x.tipo === 'VERMELHO' && x.podeAdiar
          ? '<p class="sub">Você pode adiar a leitura até ' + e(x.limite) +
            '. Depois disso o sistema só libera após a confirmação.</p>'
          : '') +
        // Revisão (Claude, 06/12): aqui havia um campo de senha que ninguém lia, e depois o
        // Conta.pedirSenha pedia a senha de novo. Ficou só o aviso; a senha é pedida uma vez.
        ((x.tipo === 'OBRIGATÓRIO' || x.tipo === 'VERMELHO')
          ? '<p class="sub">Ao clicar em "Li e estou ciente", o sistema pede a sua senha.</p>'
          : '') +
        '<div class="acs">' +
          '<button type="button" class="ok" data-confirma>' +
            (x.tipo === 'AMARELO' ? '✔ Visto' : '✔ Li e estou ciente') + '</button>' +
          (x.tipo === 'VERMELHO' && x.podeAdiar ? '<button type="button" class="sec" data-adia>Adiar</button>' : '') +
          (!bloq && x.tipo !== 'VERMELHO' ? '<button type="button" class="sec" data-fechar>Depois</button>' : '') +
        '</div>';

    const j = App.janela(
      '<div class="row"><h2 style="margin:0;flex:1">Comunicado nº ' + x.numero + '</h2>' +
        (bloq ? '' : '<button type="button" class="ghost" data-x title="Fechar">✕</button>') + '</div>' +
      '<p class="sub">' + tagTipo(x.tipo) + ' Publicado em ' + e(x.data) + ' por ' + e(x.autor) +
        (x.expira ? ' · fica até ' + e(x.expira) : '') + '</p>' +
      '<h3>' + e(x.titulo) + '</h3>' +
      '<div class="et" style="white-space:pre-wrap;font-size:16px">' + e(x.texto) + '</div>' +
      rodape,
      false, bloq);

    const q = s => j.el.querySelector(s);
    const fechar = () => {
      lendo = false;
      if (!x.confirmado) dispensados[x.id] = true;   // não reabre sozinho nesta sessão
      j.fechar();
    };
    j.el.querySelectorAll('[data-x],[data-fechar]').forEach(b => { b.onclick = fechar; });
    j.el.querySelectorAll('[data-confirma]').forEach(b => {
      b.onclick = () => confirmar(x, j, b);
    });
    j.el.querySelectorAll('[data-adia]').forEach(b => {
      b.onclick = () => adiar(x, j, b);
    });
    j.el.querySelectorAll('[data-folha]').forEach(b => {
      b.onclick = () => folha(x.id, b);
    });
    // Se a janela for fechada pelo Esc ou clicando fora, o "aberto" volta a false.
    const obs = setInterval(() => {
      if (!j.el.isConnected) { clearInterval(obs); lendo = false; if (!x.confirmado) dispensados[x.id] = true; }
    }, 500);
    const bConf = q('[data-confirma]');
    if (bConf) setTimeout(() => { try { bConf.focus(); } catch (erro) { } }, 80);
  }

  async function confirmar(x, j, b) {
    // OBRIGATÓRIO e VERMELHO pedem a senha (o Supabase confere). AMARELO é só "visto".
    if (x.tipo === 'OBRIGATÓRIO' || x.tipo === 'VERMELHO') {
      const ok = await Conta.pedirSenha('Confirmar a leitura',
        'Digite a sua senha para confirmar que leu o comunicado nº ' + x.numero + '.');
      if (!ok) return;
    }
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Confirmando…';
    try {
      const r = await BD.rpc('com_confirmar', { p_id: x.id });
      j.fechar();
      lendo = false;
      App.aviso(r.mensagem || 'Leitura confirmada.', 'ok');
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function adiar(x, j, b) {
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Adiando…';
    try {
      const r = await BD.rpc('com_adiar', { p_id: x.id });
      j.fechar();
      lendo = false;
      App.aviso(r.mensagem || 'Comunicado adiado.', 'ok');
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // ---------- a página "Comunicados e orientações" ----------

  let elPag = null, dAdm = false;

  function pagina(el) {
    elPag = el;
    dAdm = adm;
    el.innerHTML =
      '<div class="card">' +
        '<div class="row"><h2 style="margin:0;flex:1">Comunicados e orientações</h2>' +
          '<button type="button" id="comNovo" class="hide">＋ Novo comunicado</button></div>' +
        '<div class="row" style="margin-top:10px">' +
          '<input id="comQ" placeholder="Buscar por número, título ou texto." style="margin:0;flex:1">' +
          '<select id="comFt" style="width:auto;margin:0"><option value="">Todos os tipos</option>' +
            TIPOS.map(t => '<option value="' + e(t[0]) + '">' + e(t[0]) + '</option>').join('') +
          '</select>' +
          '<button type="button" class="sec" id="comBusca">Buscar</button>' +
        '</div>' +
      '</div>' +
      '<div id="comRes" class="card sub"><span class="spin"></span>Carregando.</div>';
    const q = s => el.querySelector(s);
    q('#comNovo').onclick = () => criar();
    q('#comBusca').onclick = () => busca();
    q('#comQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') busca(); });
    q('#comFt').onchange = () => busca();
    busca();
  }

  async function busca() {
    if (!elPag || !elPag.isConnected || !elPag.querySelector('#comRes')) return;
    const q = s => elPag.querySelector(s);
    const texto = String(q('#comQ').value || '').trim();
    const tipo = String(q('#comFt').value || '');
    const caixa = q('#comRes');
    caixa.className = 'card sub';
    caixa.innerHTML = '<span class="spin"></span>Carregando.';
    let r;
    try {
      r = await BD.rpc('com_listar', { p_q: texto });
    } catch (erro) {
      caixa.innerHTML = e(erro.message || String(erro));
      return;
    }
    if (!elPag.isConnected || !elPag.querySelector('#comRes')) return;
    dAdm = !!(r && r.adm);
    const bn = elPag.querySelector('#comNovo');
    if (bn) bn.classList.toggle('hide', !dAdm);
    let lista = (r && r.itens) || [];
    if (tipo) lista = lista.filter(x => x.tipo === tipo);
    caixa.className = '';
    caixa.innerHTML = lista.length
      ? lista.map(x => cardHtml(x)).join('')
      : '<div class="card sub">Nada encontrado.</div>';
    ligarCards(caixa);
  }

  function cardHtml(c) {
    const falta = c.paraMim && !c.confirmado && c.ativo && !c.orientacao && !c.anterior;
    return '<div class="card" style="padding:14px">' +
      '<div class="row"><b style="flex:1">Nº ' + c.numero + ' · ' + e(c.titulo) + '</b>' +
        tagTipo(c.tipo) +
        (c.ativo ? '' : '<span class="tg">encerrado</span>') +
        (c.expira ? '<span class="tg" title="Depois dessa data não aparece mais">sai da tela após ' + e(c.expira) + '</span>' : '') +
      '</div>' +
      '<small class="sub">' + e(c.data) + ' · ' + e(c.autor) +
        (dAdm ? ' · para ' + e(c.publico || 'todos') : '') +
        (c.tipo !== 'ORIENTAÇÃO' && c.paraMim
          ? (c.anterior ? ' · anterior à sua conta (só consulta)'
              : (c.confirmado ? (c.confirmadoEm ? ' · lido em ' + e(c.confirmadoEm) : ' · lido')
                  : ' · <b style="color:#b42318">falta confirmar</b>'))
          : '') +
      '</small>' +
      '<details' + ((c.texto || '').length < 400 ? ' open' : '') +
        '><summary class="sub" style="cursor:pointer">texto</summary>' +
        '<div class="et" style="white-space:pre-wrap">' + e(c.texto) + '</div></details>' +
      (dAdm
        ? '<p class="sub" style="margin:6px 0 0"><b>Leram (' + (c.leram || []).length + '):</b> ' +
            ((c.leram || []).map(e).join(', ') || '-') + '<br>' +
            '<b>Faltam (' + (c.faltam || []).length + '):</b> ' +
            ((c.faltam || []).map(e).join(', ') || '-') + '</p>'
        : '') +
      '<div class="acs">' +
        (falta ? '<button type="button" class="sm" data-ler="' + e(c.id) + '">Ler e confirmar</button>' : '') +
        (dAdm && c.tipo !== 'ORIENTAÇÃO' ? '<button type="button" class="sec sm" data-folha="' + e(c.id) + '">🖨 Folha de assinaturas</button>' : '') +
        (dAdm ? '<button type="button" class="ghost sm" data-ativo="' + e(c.id) + '" data-val="' + (c.ativo ? '0' : '1') + '">' +
          (c.ativo ? 'Encerrar' : 'Reativar') + '</button>' : '') +
        (dAdm ? '<button type="button" class="ghost sm" data-exc="' + e(c.id) + '">✕ Excluir</button>' : '') +
      '</div></div>';
  }

  function ligarCards(caixa) {
    caixa.querySelectorAll('[data-ler]').forEach(b => {
      b.onclick = async () => {
        const txt = b.innerHTML;
        b.disabled = true;
        b.innerHTML = '<span class="spin"></span>Abrindo…';
        await carrega();
        if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
        if (itens.some(x => String(x.id) === String(b.dataset.ler))) ler(b.dataset.ler);
      };
    });
    caixa.querySelectorAll('[data-folha]').forEach(b => {
      b.onclick = () => folha(b.dataset.folha, b);
    });
    caixa.querySelectorAll('[data-ativo]').forEach(b => {
      b.onclick = () => ativo(b.dataset.ativo, b.dataset.val === '1', b);
    });
    caixa.querySelectorAll('[data-exc]').forEach(b => {
      b.onclick = () => excluir(b.dataset.exc);
    });
  }

  function criar() {
    const j = App.janela(
      '<h2>Novo comunicado</h2>' +
      '<div class="g2">' +
        '<div><label for="cmT">Tipo</label><select id="cmT">' +
          TIPOS.map(t => '<option value="' + e(t[0]) + '">' + e(t[1]) + '</option>').join('') +
        '</select></div>' +
        '<div><label>Para</label><div>' +
          [['ADMIN', 'Adm (nível)'], ['OFICIAL', 'Oficial'], ['PSICOSSOCIAL', 'Psicossocial'], ['GERAL', 'Geral']]
            .map(p => '<label class="ck"><input type="checkbox" class="cmP" value="' + p[0] + '">' + p[1] + '</label>').join('') +
          '<div class="sub">Quem é GERAL também recebe o que vai para Oficial e Psicossocial.</div>' +
          '<div class="sub">Nenhum marcado = todos.</div>' +
        '</div></div>' +
      '</div>' +
      '<label for="cmTi">Título</label><input id="cmTi" maxlength="150">' +
      '<label for="cmTx">Texto</label><textarea id="cmTx" rows="8" maxlength="5000"></textarea>' +
      '<label for="cmEx">Tirar da tela depois de <small style="font-weight:400">(opcional)</small></label>' +
      '<input id="cmEx" placeholder="dd/mm/aaaa" inputmode="numeric" maxlength="10" style="max-width:160px">' +
      // Revisão (Claude, 06/12): o texto antigo dizia que as confirmações eram apagadas, mas
      // o sistema novo só tira o comunicado da tela (ele e as confirmações ficam no banco).
      '<div class="sub">No dia seguinte a essa data, o comunicado some da tela de todos (inclusive da lista do Adm). Ele e as confirmações ficam guardados no sistema. Se precisar da folha de assinaturas, imprima antes.</div>' +
      '<div class="acs"><button type="button" id="cmPub">Publicar comunicado</button>' +
      '<button type="button" class="sec" id="cmCan">Cancelar</button></div>');
    const q = s => j.el.querySelector(s);
    q('#cmCan').onclick = j.fechar;
    const ex = q('#cmEx');
    ex.addEventListener('input', () => {
      const d = String(ex.value || '').replace(/\D/g, '').slice(0, 8);
      const v = d.length > 4 ? d.replace(/(\d{2})(\d{2})(\d{1,4})/, '$1/$2/$3')
        : d.length > 2 ? d.replace(/(\d{2})(\d{1,2})/, '$1/$2') : d;
      if (ex.value !== v) ex.value = v;
    });
    setTimeout(() => { try { q('#cmTi').focus(); } catch (erro) { } }, 60);
    q('#cmPub').onclick = async () => {
      const tipo = q('#cmT').value;
      const titulo = String(q('#cmTi').value || '').trim();
      const texto = String(q('#cmTx').value || '').trim();
      const para = publicoEscolhido([].filter.call(j.el.querySelectorAll('.cmP'), c => c.checked).map(c => c.value));
      const expira = String(q('#cmEx').value || '').trim();
      if (!titulo || !texto) return App.aviso('Preencha o título e o texto.', 'err');
      if (!(await App.confirmar('Publicar este comunicado (' + tipo + ') para ' +
        (para.length ? para.join(', ') : 'todos') + '?' +
        (expira ? ' Ele sai da tela depois de ' + expira + '.' : ''), 'Publicar'))) return;
      const b = q('#cmPub');
      const txt = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<span class="spin"></span>Publicando…';
      try {
        const r = await BD.rpc('com_criar', { p: { tipo: tipo, titulo: titulo, texto: texto, publico: para, expira: expira } });
        App.aviso(r.mensagem || 'Comunicado publicado.', 'ok');
        j.fechar();
        busca();
        carrega();
      } catch (erro) {
        App.aviso(erro.message || String(erro), 'err');
        if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
      }
    };
  }

  async function ativo(id, val, b) {
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await BD.rpc('com_ativo', { p_id: id, p_ativo: !!val });
      App.aviso(r.mensagem || 'Salvo.', 'ok');
      busca();
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function excluir(id) {
    if (!(await App.confirmar('Excluir este comunicado de vez? Ele some da página e as confirmações de leitura dele são apagadas. Encerrar só esconde.', 'Excluir', true))) return;
    const r = await App.tarefa(() => BD.rpc('com_excluir', { p_id: id }));
    if (r === undefined) return;
    App.aviso(r.mensagem || 'Comunicado excluído.', 'ok');
    busca();
    carrega();
  }

  // ---------- a folha de assinaturas (impressa pelo navegador, como o comFolha) ----------

  let folhaTrava = 0;

  async function folha(id, b) {
    // Dois cliques seguidos não abrem duas janelas.
    if (Date.now() - folhaTrava < 2000) return;
    folhaTrava = Date.now();
    const w = window.open('', '_blank');
    if (w) { try { w.document.write('<p style="font-family:Arial">Preparando a folha.</p>'); } catch (erro) { } }
    let d;
    try {
      d = await BD.rpc('com_folha', { p_id: id });
    } catch (erro) {
      if (w) w.close();
      return App.aviso(erro.message || String(erro), 'err');
    }
    if (!w) return App.aviso('Libere as janelas (pop-up) do navegador para abrir a folha.', 'err');
    try {
      w.document.open();
      w.document.write(folhaHtml(d));
      w.document.close();
    } catch (erro) {
      App.aviso('Não deu para abrir a folha.', 'err');
    }
  }

  function folhaHtml(d) {
    const c = d.com || {};
    const fila = (d.pessoas || []).map((p, i) =>
      '<tr><td class="n">' + (i + 1) + '</td><td>' + e(p.nome) + '</td><td>' + e(p.perfil) +
      (p.funcao ? ' · ' + e(p.funcao) : '') + '</td><td>' +
      (p.em ? '<span class="ok">' + e(p.em) + '</span>' : '-') + '</td><td class="a"></td></tr>').join('');
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Comunicado nº ' + e(c.numero) +
      ' - folha de assinaturas</title><style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px 34px;font-size:12.5px}' +
      'h1{font-size:17px;margin:0 0 2px}h2{font-size:15px;margin:16px 0 6px}' +
      '.sub{color:#555;font-size:11.5px}' +
      '.tx{white-space:pre-wrap;border:1px solid #999;padding:10px 12px;margin:8px 0 14px;font-size:12.5px;line-height:1.45}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:6px 7px;text-align:left;vertical-align:middle}' +
      'th{background:#e8eef9;font-size:11.5px}td.a{height:30px;width:30%}td.n{width:28px;text-align:center}' +
      '.ok{font-size:10.5px;color:#1c4587}' +
      '@media print{body{margin:12mm}button{display:none}tr{page-break-inside:avoid}}' +
      '</style></head><body>' +
      '<button onclick="print()" style="float:right;padding:6px 14px">🖨 Imprimir</button>' +
      '<h1>CRAS JARDIM BRASÍLIA - COMUNICADO Nº ' + e(c.numero) + '</h1>' +
      '<div class="sub">' + e(c.tipo) + ' · publicado em ' + e(c.data) + ' por ' + e(c.autor) +
      ' · para ' + e(c.publico || 'todos') + '</div>' +
      '<h2>' + e(c.titulo) + '</h2><div class="tx">' + e(c.texto) + '</div>' +
      '<p>Declaramos que tomamos ciência do comunicado acima.</p>' +
      '<table><tr><th>#</th><th>Nome</th><th>Perfil / função</th><th>Confirmou no sistema</th><th>Assinatura</th></tr>' +
      fila + '</table>' +
      '<p class="sub" style="margin-top:14px">Folha emitida em ' + e(d.emitido) + ' por ' + e(d.por) +
      '. A coluna "Confirmou no sistema" traz a data/hora da confirmação feita com senha.</p>' +
      '<p style="margin-top:34px">_____________________________________________<br>Coordenação - CRAS Jardim Brasília</p>' +
      '<script>setTimeout(function(){print()},400)<\/script></body></html>';
  }

  // A página não fica na barra de abas: abre pelo menu da conta → "Comunicados e orientações".
  App.registrar({ id: 'com', titulo: 'Comunicados e orientações', menu: false, pode: u => !!u, abrir: pagina });

  return { iniciar, abre, carrega, fechaPainel, tipoDe, publicoEscolhido, corDoItem };
})();
