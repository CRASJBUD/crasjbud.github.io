/* =====================================================================================
   certidoes.js — PARTE 5c: a tela "Certidões" (gaveta → Histórico → Certidões).
   É o rCert/cBusca/certNova/entrega do sistema antigo (Index.html antigo, ~1317–1350),
   com as mesmas três abas e os mesmos textos:
     • Completar dados — os pedidos sem "de quem", telefone ou cidade;
     • Aguardando chegada — os que têm "de quem" e ainda não chegaram;
     • Recebidas / entrega — busca pelo nome de quem a certidão é, e a entrega.
   O que mudou e por quê (decisão do Irving, registrada no GUIA-PARA-IA):
     • a aba CERTIDÕES é preenchida NA PLANILHA pela equipe; o banco guarda só o índice para
       a busca. Até 17/12/2026 a tela só MOSTRAVA o que faltava;
     • desde 17/12/2026 (sql/45, pedido do Irving: "o cartório entregou um lote e não deu
       para preencher"): em "Completar dados" o botão ✏️ preenche de quem, telefone e
       cidade; em "Aguardando chegada" dá para marcar várias de uma vez e lançar a data em
       que chegaram (coluna G). O ajudante só escreve em célula vazia (ou que ainda tem o
       valor de antes): se a equipe já escreveu outra coisa na planilha, a planilha vence;
     • 17/12/2026, 2ª leva (sql/46): duas abas novas.
         "Chegou do cartório" — busca pelo nome (quem pediu ou de quem), ＋ junta numa lista
         (a lista fica entre uma busca e outra) e um clique marca todas como chegou;
         "Contatar" — todas as não entregues, as nunca contatadas primeiro: marca uma ou
         várias como contatadas (colunas H "nome do contato" e I "contato em");
     • o que o sistema escreve é o PEDIDO NOVO ("＋ Nova certidão", sem passar pelo
       atendimento) e a ENTREGA — os dois pelo mesmo aviso do copias_pendentes que o
       ajudante já copia (aj_copCertidao_/aj_copCertEntrega_). A planilha recebe em até
       1 minuto, no horário de expediente.
   A lista nunca abre a aba inteira: a função do banco devolve no máximo 100 (aqui, 60).
   ===================================================================================== */
const Certidoes = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);
  const soDigitos = v => String(v || '').replace(/\D/g, '');
  const p2 = n => ('0' + n).slice(-2);

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function hojeBR() {
    const d = new Date();
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  function telMascara(v) {
    const d = soDigitos(v).slice(0, 11);
    if (d.length > 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length > 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    if (d.length > 2) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return d;
  }

  let el = null;
  let modo = 'faltando';    // 'faltando' | 'aguardando' | 'chegada' | 'contato' | 'entrega'
  let cesta = [];           // "Chegou do cartório": as certidões juntadas para marcar de uma vez
  let itens = [];           // o resultado da última busca (para os botões)
  let trava = 0;            // 90 s, para o clique duplo não lançar duas vezes

  // ---------- abrir a tela ----------
  function abrir(elemento) {
    el = elemento;
    itens = [];
    cesta = [];
    modo = 'faltando';
    el.innerHTML =
      '<div class="card">' +
        '<div class="row" style="align-items:center">' +
          '<h2 style="margin:0;flex:1">Certidões</h2>' +
          '<button type="button" class="ok sm" id="ceNova" title="Lançar um pedido de certidão direto na aba CERTIDÕES, sem passar por um atendimento">＋ Nova certidão</button>' +
        '</div>' +
        '<div class="chips-f" id="ceAbas"></div>' +
        '<div class="row">' +
          '<input id="ceq" style="margin:0;flex:1" placeholder="Buscar" ' +
            'onkeydown="if(event.key===\'Enter\')document.getElementById(\'ceBusca\').click()">' +
          '<button type="button" id="ceBusca">Buscar</button>' +
        '</div>' +
        '<p class="sub" id="ceDica" style="margin:8px 0 0"></p>' +
      '</div>' +
      '<div id="cer"></div>';

    $('ceNova').onclick = () => nova();
    $('ceBusca').onclick = () => busca($('ceBusca'));
    desenhaAbas();
    busca();
  }

  function desenhaAbas() {
    const box = $('ceAbas');
    if (!box) return;
    box.innerHTML = [['faltando', 'Completar dados'], ['aguardando', 'Aguardando chegada'], ['chegada', 'Chegou do cartório'],
      ['contato', 'Contatar'], ['entrega', 'Recebidas / entrega']]
      .map(x => '<button type="button" class="sec' + (modo === x[0] ? ' on' : '') + '" data-modo="' + x[0] + '">' + x[1] + '</button>').join('');
    box.querySelectorAll('[data-modo]').forEach(b => {
      b.onclick = () => {
        modo = b.dataset.modo;
        const q = $('ceq');
        if (q) q.value = '';
        desenhaAbas();
        busca();
      };
    });
    const dica = $('ceDica');
    if (dica) {
      dica.textContent = modo === 'faltando'
        ? 'Pedidos sem "de quem", telefone ou cidade. Clique em ✏️ Completar para preencher (a planilha recebe em até 1 minuto).'
        : modo === 'chegada'
          ? 'Digite o nome (de quem pediu ou de quem é a certidão), clique em ＋ para pôr na lista e busque o próximo. No fim, confira a data e clique em "Marcar como chegou".'
        : modo === 'contato'
          ? 'Todas as certidões ainda não entregues: as nunca contatadas aparecem primeiro. Ligou ou mandou mensagem? Marque e clique em "Marcar como contatadas" (colunas H e I da aba CERTIDÕES).'
        : modo === 'aguardando'
          ? 'Chegou um lote do cartório? Marque as certidões e clique em "Marcar como chegou": a data vai para a coluna G da aba CERTIDÕES. O contato continua na planilha.'
          : 'Busque pelo nome de quem a certidão é (mínimo 3 letras) e registre a entrega. O sistema grava as colunas J e K da aba CERTIDÕES.';
    }
    const q = $('ceq');
    if (q) {
      q.placeholder = modo === 'faltando' ? 'Buscar por nome (vazio = todos os pendentes)'
        : modo === 'aguardando' ? 'Buscar por “de quem” (vazio = todos aguardando)'
        : modo === 'chegada' ? 'Nome de quem pediu ou de quem é a certidão'
        : modo === 'contato' ? 'Buscar por nome (vazio = todas as não entregues)'
          : 'Buscar por “de quem” (nome, mín. 3 letras)';
    }
  }

  // ---------- buscar ----------
  async function busca(b) {
    if (!el || !$('cer')) return;
    const q = String((($('ceq') || {}).value) || '').trim();
    if (modo === 'entrega' && q.replace(/\D/g, '').length < 3 && q.length < 3) {
      $('cer').innerHTML = '';
      return App.aviso('Digite pelo menos 3 letras do nome.', 'err');
    }
    const r = await App.tarefa(() => BD.rpc('certidoes_listar', {
      p_modo: modo, p_termo: q, p_limite: modo === 'contato' ? 100 : 60
    }), '');
    if (r === undefined) return;
    itens = r.itens || [];
    desenhaLista(r);
  }

  function desenhaLista(r) {
    const caixa = $('cer');
    if (!caixa) return;
    caixa.innerHTML = (modo === 'chegada' ? cestaHtml() : '') + '<div class="card">' +
      (modo === 'aguardando' ? loteHtml() : '') +
      (modo === 'contato' ? contatoBarra() : '') +
      (itens.length ? itens.map(itemHtml).join('') : '<p class="sub">Nada encontrado.</p>') +
      (r.truncado ? '<p class="sub">Mostrando os ' + itens.length + ' primeiros. Use a busca para achar o resto.</p>' : '') +
      '</div>';
    caixa.querySelectorAll('[data-ent]').forEach(x => { x.onclick = () => entregar(Number(x.dataset.ent), x); });
    caixa.querySelectorAll('[data-comp]').forEach(x => { x.onclick = () => completar(Number(x.dataset.comp)); });
    if (modo === 'aguardando') ligaLote(caixa);
    if (modo === 'chegada') ligaCesta(caixa);
    if (modo === 'contato') ligaContato(caixa);
  }

  // ---------- "Chegou do cartório": busca pelo nome e junta numa lista ----------
  function cestaHtml() {
    if (!cesta.length) return '<div class="card"><p class="sub" style="margin:0">A lista está vazia: busque um nome e clique em ＋.</p></div>';
    return '<div class="card"><h3 style="margin:0 0 6px">Para marcar como chegou (' + cesta.length + ')</h3>' +
      cesta.map((x, k) => '<div class="row" style="align-items:center;gap:6px">' +
        '<span style="flex:1"><b>' + e(x.de_quem || x.quem_pediu) + '</b> <small class="sub">· pedida em ' + e(diaBr(x.dia)) +
          (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') + '</small></span>' +
        '<button type="button" class="lnk sm" data-tira="' + k + '" title="Tirar da lista">✕</button></div>').join('') +
      '<div class="row" style="align-items:center;gap:8px;margin-top:8px">' +
        '<label for="ceDiaCh" style="margin:0">Chegaram em</label>' +
        '<input id="ceDiaCh" type="date" value="' + hojeISO() + '" max="' + hojeISO() + '" style="margin:0;width:auto">' +
        '<span style="flex:1"></span>' +
        '<button type="button" class="sec sm" id="ceLimpa">Limpar a lista</button>' +
        '<button type="button" class="ok sm" id="ceMarcaCesta">Marcar ' + cesta.length + ' como chegou</button>' +
      '</div></div>';
  }

  function ligaCesta(caixa) {
    caixa.querySelectorAll('[data-junta]').forEach(b => {
      b.onclick = () => {
        const x = itens[Number(b.dataset.junta)];
        if (x && !cesta.some(y => y.id === x.id)) cesta.push(x);
        desenhaLista({ itens: itens, truncado: false });
        // Volta para a busca: o próximo nome já pode ser digitado.
        const q = $('ceq');
        if (q) { q.value = ''; q.focus(); }
      };
    });
    caixa.querySelectorAll('[data-tira]').forEach(b => {
      b.onclick = () => { cesta.splice(Number(b.dataset.tira), 1); desenhaLista({ itens: itens, truncado: false }); };
    });
    const limpa = caixa.querySelector('#ceLimpa');
    if (limpa) limpa.onclick = () => { cesta = []; desenhaLista({ itens: itens, truncado: false }); };
    const marca = caixa.querySelector('#ceMarcaCesta');
    if (marca) {
      marca.onclick = async () => {
        const dia = String(((caixa.querySelector('#ceDiaCh') || {}).value) || '') || hojeISO();
        const ok = await App.confirmar('Marcar ' + cesta.length + ' certidão(ões) como chegou em ' + diaBr(dia) + '?\n' +
          'A data vai para a coluna G da aba CERTIDÕES (só onde ela estiver vazia).', 'Marcar como chegou');
        if (!ok) return;
        const txt = marca.innerHTML;
        marca.disabled = true; marca.innerHTML = '<span class="spin"></span>Salvando…';
        try {
          const r = await BD.rpc('certidao_recebida', { p_ids: cesta.map(x => x.id), p_dia: dia });
          App.aviso(r.mensagem || 'Certidões marcadas.', r.marcadas ? 'ok' : 'err');
          cesta = [];
          busca();
        } catch (erro) {
          App.aviso(erro.message || String(erro), 'err');
          if (marca.isConnected) { marca.disabled = false; marca.innerHTML = txt; }
        }
      };
    }
  }

  // ---------- "Contatar": as não entregues, para tentar falar de novo ----------
  function contatoBarra() {
    if (!itens.length) return '';
    return '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '<label style="margin:0"><input type="checkbox" id="ceTodasC"> marcar todas</label>' +
      '<span style="flex:1"></span>' +
      '<label for="ceDiaCo" style="margin:0">Contato em</label>' +
      '<input id="ceDiaCo" type="date" value="' + hojeISO() + '" max="' + hojeISO() + '" style="margin:0;width:auto">' +
      '<button type="button" class="ok sm" id="ceMarcaCo" disabled>Marcar como contatadas (0)</button>' +
    '</div>';
  }

  function ligaContato(caixa) {
    const caixas = () => Array.from(caixa.querySelectorAll('[data-co]'));
    const bot = caixa.querySelector('#ceMarcaCo');
    if (!bot) return;
    const conta = () => {
      const n = caixas().filter(c => c.checked).length;
      bot.disabled = !n;
      bot.textContent = 'Marcar como contatadas (' + n + ')';
    };
    caixas().forEach(c => { c.onchange = conta; });
    // Escrever o nome de com quem falou já marca a caixinha (menos um clique).
    caixa.querySelectorAll('[data-conome]').forEach(i => {
      i.addEventListener('input', () => {
        const c = caixa.querySelector('[data-co="' + i.dataset.conome + '"]');
        if (c && i.value.trim()) { c.checked = true; conta(); }
      });
    });
    const todas = caixa.querySelector('#ceTodasC');
    if (todas) todas.onchange = () => { caixas().forEach(c => { c.checked = todas.checked; }); conta(); };
    bot.onclick = async () => {
      const marc = caixas().filter(c => c.checked).map(c => Number(c.dataset.co));
      if (!marc.length) return;
      const dia = String(((caixa.querySelector('#ceDiaCo') || {}).value) || '') || hojeISO();
      const lista = marc.map(i => {
        const inp = caixa.querySelector('[data-conome="' + i + '"]');
        return { id: itens[i].id, nome: String((inp || {}).value || '').trim() };
      });
      const ok = await App.confirmar('Marcar ' + lista.length + ' certidão(ões) como contatada(s) em ' + diaBr(dia) + '?\n' +
        'Sem nome escrito, o contato fica com o nome de quem pediu. Vai para as colunas H e I da aba CERTIDÕES.', 'Marcar contato');
      if (!ok) return;
      const txt = bot.innerHTML;
      bot.disabled = true; bot.innerHTML = '<span class="spin"></span>Salvando…';
      try {
        const r = await BD.rpc('certidao_contato', { p_itens: lista, p_dia: dia });
        App.aviso(r.mensagem || 'Contatos marcados.', r.marcadas ? 'ok' : 'err');
        busca();
      } catch (erro) {
        App.aviso(erro.message || String(erro), 'err');
        if (bot.isConnected) { bot.disabled = false; bot.innerHTML = txt; }
      }
    };
  }

  // O selo de "já mandei, a planilha ainda não recebeu" (para ninguém lançar de novo).
  const selEnv = x => x.enviando ? '<span class="tg" title="O ajudante escreve na planilha em até 1 minuto (no horário de expediente)">⏳ indo para a planilha</span>' : '';

  /** Pode marcar como "chegou"? Uberlândia retira no cartório; entregue já passou disso. */
  const marcavel = x => !(x.uberlandia || x.entrega || x.entregue_para || x.recebimento);

  /** A barra do lote ("Aguardando chegada"): marcar várias e lançar a data em que chegaram. */
  function loteHtml() {
    if (!itens.some(marcavel)) return '';
    return '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '<label style="margin:0"><input type="checkbox" id="ceTodas"> marcar todas</label>' +
      '<span style="flex:1"></span>' +
      '<label for="ceDiaRec" style="margin:0">Chegaram em</label>' +
      '<input id="ceDiaRec" type="date" value="' + hojeISO() + '" max="' + hojeISO() + '" style="margin:0;width:auto">' +
      '<button type="button" class="ok sm" id="ceMarcar" disabled>Marcar como chegou (0)</button>' +
    '</div>';
  }

  function ligaLote(caixa) {
    const caixas = () => Array.from(caixa.querySelectorAll('[data-lote]'));
    const bot = caixa.querySelector('#ceMarcar');
    const todas = caixa.querySelector('#ceTodas');
    if (!bot) return;
    const conta = () => {
      const n = caixas().filter(c => c.checked).length;
      bot.disabled = !n;
      bot.textContent = 'Marcar como chegou (' + n + ')';
    };
    caixas().forEach(c => { c.onchange = conta; });
    if (todas) todas.onchange = () => { caixas().forEach(c => { c.checked = todas.checked; }); conta(); };
    bot.onclick = () => marcarLote(caixas().filter(c => c.checked).map(c => itens[Number(c.dataset.lote)]).filter(Boolean), bot);
  }

  async function marcarLote(lista, b) {
    if (!lista.length) return;
    const dia = String((($('ceDiaRec') || {}).value) || '') || hojeISO();
    const ok = await App.confirmar('Marcar ' + lista.length + ' certidão(ões) como chegou em ' + diaBr(dia) + '?\n' +
      'A data vai para a coluna G da aba CERTIDÕES (só onde ela estiver vazia).', 'Marcar como chegou');
    if (!ok) return;
    const txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      const r = await BD.rpc('certidao_recebida', { p_ids: lista.map(x => x.id), p_dia: dia });
      App.aviso(r.mensagem || 'Certidões marcadas.', r.marcadas ? 'ok' : 'err');
      busca();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** ✏️ Completar dados: de quem, telefone e cidade. Campo vazio = fica como está. */
  function completar(i) {
    const x = itens[i];
    if (!x) return;
    const j = App.janela(
      '<h2>Completar dados</h2>' +
      '<p class="sub">Pedida em ' + e(diaBr(x.dia)) + ' por <b>' + e(x.quem_pediu || '') + '</b>. ' +
        'Campo vazio fica como está. A planilha recebe em até 1 minuto (se alguém já escreveu outra coisa lá, vale o da planilha).</p>' +
      '<div class="g2">' +
        '<div><label for="ccDe">De quem é a certidão</label><input id="ccDe" value="' + e(x.de_quem || '') + '"></div>' +
        '<div><label for="ccTel">Telefone</label><input id="ccTel" inputmode="tel" maxlength="40" value="' + e(x.telefone || '') + '" placeholder="(00) 00000-0000"></div>' +
        '<div><label for="ccCid">Cidade</label><input id="ccCid" value="' + e(x.cidade || '') + '"></div>' +
      '</div>' +
      '<div class="acs"><button type="button" class="ok" data-ok>Salvar</button>' +
        '<button type="button" class="sec" data-n>Cancelar</button></div>');
    const q = s => j.el.querySelector(s);
    const tel = q('#ccTel');
    // Só põe a máscara num número só; telefone antigo com "/" (dois números) fica como está.
    tel.addEventListener('input', () => { if (tel.value.indexOf('/') < 0) tel.value = telMascara(tel.value); });
    q('[data-n]').onclick = j.fechar;
    q('[data-ok]').onclick = async () => {
      const b = q('[data-ok]');
      b.disabled = true;
      try {
        const r = await BD.rpc('certidao_completar', {
          p_certidao_id: x.id, p_de_quem: q('#ccDe').value, p_telefone: tel.value, p_cidade: q('#ccCid').value
        });
        App.aviso(r.mensagem || 'Dados salvos.', 'ok');
        j.fechar();
        busca();
      } catch (erro) {
        App.aviso(erro.message || String(erro), 'err');
        if (b.isConnected) b.disabled = false;
      }
    };
    setTimeout(() => { try { q(x.de_quem ? (x.telefone ? '#ccCid' : '#ccTel') : '#ccDe').focus(); } catch (erro) { } }, 60);
  }

  function faltando(x) {
    const f = [];
    if (!String(x.quem_pediu || '').trim()) f.push('sem o nome de quem pediu');
    if (!String(x.de_quem || '').trim()) f.push('sem de quem');
    if (!String(x.telefone || '').trim()) f.push('sem telefone');
    if (!String(x.cidade || '').trim()) f.push('sem cidade');
    return f;
  }

  function estado(x) {
    // Uberlândia: a pessoa leva o papel e retira no cartório (G..K = "Não se aplica.").
    if (x.uberlandia || /n[aã]o se aplica/i.test(String(x.recebimento || ''))) return 'Uberlândia: retira no cartório';
    if (x.entrega && !/n[aã]o se aplica/i.test(x.entrega)) return 'entregue em ' + diaBr(x.entrega) + (x.entregue_para ? ' para ' + x.entregue_para : '');
    if (x.entrega) return 'entregue (Não se aplica)';
    if (x.recebimento) return 'chegou em ' + diaBr(x.recebimento);
    return 'ainda não chegou';
  }

  function itemHtml(x, i) {
    if (modo === 'faltando') {
      return '<div class="cd" style="padding:12px 14px">' +
        '<b>' + e(x.quem_pediu || '(sem o nome de quem pediu)') + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + '</small>' +
        '<div class="chips">' + faltando(x).map(f => '<span class="tg am">' + e(f) + '</span>').join('') + selEnv(x) + '</div>' +
        '<div class="sub">' + [
          x.de_quem ? 'De quem: ' + e(x.de_quem) : '',
          x.telefone ? 'Telefone: ' + e(x.telefone) : '',
          x.cidade ? 'Cidade: ' + e(x.cidade) : ''
        ].filter(Boolean).join(' · ') + '</div>' +
        '<div class="acs"><button type="button" class="sec sm" data-comp="' + i + '">✏️ Completar</button></div>' +
        '</div>';
    }
    if (modo === 'chegada') {
      const na = cesta.some(y => y.id === x.id);
      return '<div class="cd" style="padding:12px 14px">' +
        '<b>' + e(x.de_quem || x.quem_pediu) + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
          (x.cidade ? ' · ' + e(x.cidade) : '') + '</small>' +
        '<div class="chips">' + selEnv(x) + '</div>' +
        '<div class="acs">' + (na ? '<span class="tg vd">✓ na lista</span>'
          : '<button type="button" class="ok sm" data-junta="' + i + '">＋ Pôr na lista</button>') + '</div>' +
        '</div>';
    }
    if (modo === 'contato') {
      const w = waLink(x);
      const ult = x.contato_em ? 'último contato: ' + diaBr(x.contato_em) + (x.contato ? ' com ' + x.contato : '') : 'nunca contatada';
      return '<div class="cd" style="padding:12px 14px">' +
        '<input type="checkbox" data-co="' + i + '" style="width:auto;margin:0 8px 0 0" title="Marcar como contatada">' +
        '<b>' + e(x.de_quem || x.quem_pediu) + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
          (x.telefone ? ' · ' + e(x.telefone) : '') + '</small>' +
        '<div class="chips"><span class="tg ' + (x.recebimento ? 'vd' : 'am') + '">' + e(estado(x)) + '</span>' +
          '<span class="tg' + (x.contato_em ? '' : ' am') + '">' + e(ult) + '</span>' + selEnv(x) + '</div>' +
        '<div class="row" style="margin-top:6px;align-items:center">' +
          '<input data-conome="' + i + '" placeholder="Contato com (vazio = ' + e(x.quem_pediu || 'quem pediu') + ')" style="margin:0;flex:1">' +
          (w ? '<a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
        '</div></div>';
    }
    if (modo === 'aguardando') {
      const w = waLink(x);
      return '<div class="cd" style="padding:12px 14px">' +
        (marcavel(x) ? '<input type="checkbox" data-lote="' + i + '" style="width:auto;margin:0 8px 0 0" title="Marcar para lançar a chegada">' : '') +
        '<b>' + e(x.de_quem || x.quem_pediu) + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
          (x.cidade ? ' · ' + e(x.cidade) : '') + (x.telefone ? ' · ' + e(x.telefone) : '') + '</small>' +
        '<div class="chips"><span class="tg am">' + e(estado(x)) + '</span>' + selEnv(x) + '</div>' +
        (w ? '<div class="acs"><a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a></div>' : '') +
        '</div>';
    }
    // Recebidas / entrega
    const w = waLink(x);
    return '<div class="cd" style="padding:12px 14px">' +
      '<b>' + e(x.de_quem || x.quem_pediu) + '</b>' +
      '<p class="sub" style="margin:2px 0">Pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
        (x.cidade ? ' · ' + e(x.cidade) : '') + ' · ' + e(estado(x)) + '</p>' +
      (x.entrega || x.entregue_para
        ? '<div class="chips"><span class="tg vd">Já entregue: ' + e(diaBr(x.entrega) || '—') + ' — ' + e(x.entregue_para || '—') + '</span></div>'
        : '<div class="row" style="margin-top:6px"><input data-para="' + i + '" placeholder="Entregue para" style="margin:0;flex:1">' +
          '<button type="button" class="ok sm" data-ent="' + i + '">Confirmar entrega</button></div>') +
      (w ? '<div class="acs"><a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a></div>' : '') +
      '</div>';
  }

  /**
   * O link do WhatsApp: a mesma mensagem da fórmula da planilha (1º telefone, separador "/").
   * Só monta com o número; o nome que aparece é o primeiro nome de quem pediu e de quem é.
   */
  function waLink(x) {
    const t = String(x.telefone || '').replace('//', '/');
    const n = (t.split('/')[0] || '').replace(/\D/g, '');
    if (!n || n.length < 10) return '';
    const prim = v => String(v || '').trim().split(/\s+/)[0] || '';
    const a = prim(x.quem_pediu), c = prim(x.de_quem);
    const msg = 'Olá, Sr.(a) ' + a + '! Tudo bem?\n\n' +
      (a === c ? 'Informamos que sua certidão chegou e já está disponível.'
        : 'Informamos que a certidão de ' + c + ' chegou e já está disponível.') +
      '\n\nPor favor, entre em contato com o CRAS ou compareça para retirá-la:\n\n' +
      '📍 CRAS Jardim Brasília\nRua Globo, 515 - Jardim Brasília\n\n' +
      '🕒 Atendimento: segunda a sexta, das 12h às 18h.\n' +
      '⚠️ Para este e outros processos, recomendamos chegar até 10 para as 5 (16h50), pois alguns procedimentos podem exigir mais tempo de atendimento.\n\n' +
      'Para contato, nos chame no (34) 3255-6066.';
    return 'https://web.whatsapp.com/send?phone=55' + n + '&text=' + encodeURIComponent(msg);
  }

  // ---------- ＋ Nova certidão (sem atendimento) ----------
  function nova() {
    const j = App.janela(
      '<h2>＋ Nova certidão</h2>' +
      '<p class="sub">O servidor é você. Cidade Uberlândia: recebimento, contato e entrega ficam "Não se aplica." (a pessoa retira no cartório). A planilha recebe em até 1 minuto.</p>' +
      '<div class="g2">' +
        '<div><label for="cnData">Data do pedido</label><input id="cnData" type="date" value="' + hojeISO() + '"></div>' +
        '<div><label for="cnNome">Nome (quem pediu)</label><input id="cnNome"></div>' +
        '<div><label for="cnDe">De quem é a certidão</label><input id="cnDe"></div>' +
        '<div><label for="cnTel">Telefone</label><input id="cnTel" inputmode="tel" maxlength="16" placeholder="(00) 00000-0000"></div>' +
        '<div><label for="cnCid">Cidade</label><input id="cnCid"></div>' +
      '</div>' +
      '<div class="acs"><button type="button" class="ok" data-ok>Salvar</button>' +
        '<button type="button" class="sec" data-n>Cancelar</button></div>');
    const tel = j.el.querySelector('#cnTel');
    tel.addEventListener('input', () => { tel.value = telMascara(tel.value); });
    j.el.querySelector('[data-n]').onclick = j.fechar;
    j.el.querySelector('[data-ok]').onclick = () => {
      const nome = j.el.querySelector('#cnNome').value.trim();
      if (!nome) return App.aviso('Digite o nome de quem pediu.', 'err');
      if (trava && Date.now() - trava < 90000) return App.aviso('Aguarde: ainda salvando a anterior.', 'err');
      trava = Date.now();
      const r = App.tarefa(() => BD.rpc('certidao_nova', {
        p_nome: nome,
        p_de_quem: j.el.querySelector('#cnDe').value,
        p_telefone: j.el.querySelector('#cnTel').value,
        p_cidade: j.el.querySelector('#cnCid').value,
        p_dia: j.el.querySelector('#cnData').value || null
      }));
      Promise.resolve(r).then(res => {
        trava = 0;
        if (!res) return;
        j.fechar();
        App.aviso(res.mensagem || 'Certidão lançada.', 'ok');
      }, () => { trava = 0; });
    };
    setTimeout(() => { try { j.el.querySelector('#cnNome').focus(); } catch (erro) { } }, 60);
  }

  // ---------- registrar a entrega (sem atendimento) ----------
  async function entregar(i, b) {
    const x = itens[i];
    if (!x) return;
    const inp = el.querySelector('[data-para="' + i + '"]');
    const para = String((inp || {}).value || '').trim();
    if (!para) return App.aviso('Digite para quem a certidão foi entregue.', 'err');
    const ok = await App.confirmar('Registrar a entrega da certidão de ' + (x.de_quem || x.quem_pediu) +
      ' para ' + para + ' em ' + hojeBR() + '?', 'Registrar entrega');
    if (!ok) return;
    const txt = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Salvando…'; }
    try {
      const r = await BD.rpc('certidao_entrega', { p_certidao_id: x.id, p_entregue_para: para });
      App.aviso(r.mensagem || 'Entrega registrada.', 'ok');
      // O índice do banco só muda quando a cópia escrever na planilha (até 1 minuto). Mostra
      // na hora o que foi registrado, para não parecer que o clique sumiu.
      x.entrega = hojeISO();
      x.entregue_para = para;
      desenhaLista({ itens: itens, truncado: false });
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // menu: false = fora da barra de abas; abre pela gaveta → Histórico → Certidões.
  App.registrar({ id: 'certidoes', titulo: 'Certidões', pode: () => true, abrir: abrir, menu: false });
  return { abrir, diaBr, hojeBR, telMascara, estado, faltando };
})();
