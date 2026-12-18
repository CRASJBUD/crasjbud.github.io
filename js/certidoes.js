/* =====================================================================================
   certidoes.js — a tela "Certidões" (gaveta → Histórico → Certidões).
   UMA TELA SÓ desde 18/12/2026 (sql/47). Antes eram abas, com listas repetidas; o Irving
   achou confuso e perguntou "não dá pra ser uma tela única?". Agora:
     • uma lista das certidões, com a busca pelo nome (quem pediu ou de quem) e filtros;
     • cada certidão mostra a SITUAÇÃO numa etiqueta, no caminho que ela faz:
         no cartório → chegou: falta avisar → avisada: falta buscar → entregue;
     • as ações ficam na própria linha (CHEGOU, AVISADO, ENTREGAR, COMPLETAR, WHATSAPP);
     • para um LOTE, marque as caixinhas: aparece a barra com "Chegaram" e "Avisadas". O que
       foi marcado continua marcado entre uma busca e outra (procura um nome, marca, procura
       o próximo…), que é como se confere o lote do cartório.
   A aba CERTIDÕES da planilha continua sendo a fonte: o banco guarda o índice para a busca, e
   o que se lança aqui vai para a planilha em até 1 minuto, no horário de expediente. O
   ajudante só escreve em célula vazia (ou que ainda tem o valor de antes): se a equipe já
   escreveu outra coisa na planilha, a planilha vence.
     G = chegou · H e I = contato (nome e data) · J e K = entrega · C, D e F = completar.
   A lista nunca traz a aba inteira: a função do banco devolve no máximo 100.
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
  let filtro = 'todas';
  let itens = [];            // o resultado da última busca (para os botões das linhas)
  let conta = {};            // quantas há em cada filtro (respeitando a busca)
  let total = 0;             // quantas o filtro tem (a lista mostra até 100)
  let marcadas = new Map();  // id → certidão: a seleção fica entre uma busca e outra
  let pedido = 0;            // o nº da última busca: uma resposta atrasada não troca a lista
  let trava = 0;             // 90 s, para o clique duplo não lançar duas vezes

  // Filtros, etiquetas e botões da lista em MAIÚSCULAS: o Irving pediu para padronizar (18/12).
  const FILTROS = [['todas', 'TODAS A RESOLVER'], ['dados', 'FALTA DADOS'], ['cartorio', 'NO CARTÓRIO'],
    ['avisar', 'CHEGOU FALTA AVISO'], ['avisada', 'AVISADA FALTA BUSCAR'], ['encerradas', 'ENTREGUES E UBERLÂNDIA']];

  // ---------- abrir a tela ----------
  function abrir(elemento) {
    el = elemento;
    itens = []; conta = {}; total = 0;
    marcadas = new Map();
    filtro = 'todas';
    el.innerHTML =
      '<div class="card">' +
        '<div class="row" style="align-items:center">' +
          '<h2 style="margin:0;flex:1">Certidões</h2>' +
          '<button type="button" class="ok sm" id="ceNova" title="Lançar um pedido de certidão direto na aba CERTIDÕES, sem passar por um atendimento">＋ NOVA CERTIDÃO</button>' +
        '</div>' +
        '<div class="row" style="margin:10px 0">' +
          '<input id="ceq" class="cresce" style="margin:0" placeholder="Nome de quem pediu ou de quem é a certidão (vazio = todas)">' +
          '<button type="button" id="ceBusca">BUSCAR</button>' +
        '</div>' +
        '<div class="chips-f" id="ceFiltros" style="margin-bottom:0"></div>' +
      '</div>' +
      '<div id="ceBarra"></div>' +
      '<div id="cer"></div>';
    $('ceNova').onclick = () => nova();
    $('ceBusca').onclick = () => busca();
    $('ceq').addEventListener('keydown', ev => { if (ev.key === 'Enter') busca(); });
    desenhaFiltros();
    busca();
  }

  function desenhaFiltros() {
    const box = $('ceFiltros');
    if (!box) return;
    box.innerHTML = FILTROS.map(x => '<button type="button" class="sec' + (filtro === x[0] ? ' on' : '') + '" data-filtro="' + x[0] + '">' +
      x[1] + (conta[x[0]] === undefined ? '' : ' (' + Number(conta[x[0]]) + ')') + '</button>').join('');
    // O texto da busca fica: dá para procurar um nome e ver em que situação ele está.
    box.querySelectorAll('[data-filtro]').forEach(b => { b.onclick = () => { filtro = b.dataset.filtro; desenhaFiltros(); busca(); }; });
  }

  // ---------- buscar ----------
  async function busca() {
    if (!el || !$('cer')) return;
    const n = ++pedido;
    const q = String((($('ceq') || {}).value) || '').trim();
    const r = await App.tarefa(() => BD.rpc('certidoes_tela', { p_filtro: filtro, p_termo: q, p_limite: 100 }), '');
    if (r === undefined || n !== pedido) return;
    itens = r.itens || [];
    conta = r.conta || {};
    total = Number(r.total) || itens.length;
    // Uma marcada que mudou de situação (outra pessoa já entregou) sai ou se atualiza.
    itens.forEach(x => { if (marcadas.has(x.id)) marcar(x, marcavel(x)); });
    desenhaFiltros();
    desenhaBarra();
    desenhaLista();
  }

  function desenhaLista() {
    const caixa = $('cer');
    if (!caixa) return;
    const pode = itens.filter(marcavel);
    caixa.innerHTML = '<div class="card">' +
      (pode.length > 1 ? '<label class="cb" style="margin:0 0 8px"><input type="checkbox" id="ceTodas"> Marcar todas desta lista (' + pode.length + ')</label>' : '') +
      (itens.length ? itens.map(itemHtml).join('') : '<p class="sub">Nada encontrado neste filtro.' +
        (Number(conta.encerradas) && filtro !== 'encerradas' ? ' Há ' + Number(conta.encerradas) + ' em "ENTREGUES E UBERLÂNDIA".' : '') + '</p>') +
      (total > itens.length ? '<p class="sub">Mostrando ' + itens.length + ' de ' + total + '. Use a busca ou um filtro para achar o resto.</p>' : '') +
      '</div>';
    const liga = (attr, fn) => caixa.querySelectorAll('[data-' + attr + ']').forEach(b => { b.onclick = () => fn(itens[Number(b.dataset[attr])]); });
    liga('chegou', x => janelaData([x], 'chegou'));
    liga('avisei', x => janelaData([x], 'avisei'));
    liga('entrega', entregar);
    liga('comp', completar);
    caixa.querySelectorAll('[data-sel]').forEach(c => { c.onchange = () => { marcar(itens[Number(c.dataset.sel)], c.checked); desenhaBarra(); acertaTodas(); }; });
    const todas = $('ceTodas');
    if (todas) {
      todas.onchange = () => {
        pode.forEach(x => marcar(x, todas.checked));
        caixa.querySelectorAll('[data-sel]').forEach(c => { c.checked = todas.checked; });
        desenhaBarra();
      };
    }
    acertaTodas();
  }

  // ---------- a seleção (o lote) ----------
  /** Só as abertas entram na seleção: entregue e Uberlândia não têm o que marcar. */
  const marcavel = x => x.situacao === 'cartorio' || x.situacao === 'avisar' || x.situacao === 'avisada';
  function marcar(x, sim) { if (sim) marcadas.set(x.id, x); else marcadas.delete(x.id); }
  function acertaTodas() {
    const t = $('ceTodas');
    if (t) t.checked = itens.filter(marcavel).every(x => marcadas.has(x.id));
  }

  /** A barra das marcadas: fica presa no alto enquanto a lista rola. */
  function desenhaBarra() {
    const b = $('ceBarra');
    if (!b) return;
    const l = Array.from(marcadas.values());
    if (!l.length) { b.innerHTML = ''; b.removeAttribute('style'); return; }
    const noCart = l.filter(x => x.situacao === 'cartorio');
    b.style.cssText = 'position:sticky;top:calc(var(--hh,60px) + var(--nh,0px) + 8px);z-index:3';
    b.innerHTML = '<div class="card" style="padding:12px 16px">' +
      '<div class="row"><b style="flex:1">' + l.length + (l.length === 1 ? ' marcada' : ' marcadas') + '</b>' +
        (noCart.length ? '<button type="button" class="ok sm" id="ceLoteCh">📬 CHEGARAM DO CARTÓRIO (' + noCart.length + ')</button>' : '') +
        '<button type="button" class="sm" id="ceLoteAv">📞 AVISADAS (' + l.length + ')</button>' +
        '<button type="button" class="sec sm" id="ceLimpa">DESMARCAR</button></div>' +
      // Os nomes aparecem porque a seleção pode ter certidões de outra busca, fora da lista.
      '<div style="max-height:84px;overflow:auto;margin-top:6px">' + l.map(x =>
        '<span class="tg az">' + e(x.de_quem || x.quem_pediu) + ' <a href="#" data-tira="' + Number(x.id) + '" title="Desmarcar" style="text-decoration:none">✕</a></span>').join('') + '</div>' +
      '</div>';
    if ($('ceLoteCh')) $('ceLoteCh').onclick = () => janelaData(noCart, 'chegou');
    $('ceLoteAv').onclick = () => janelaData(l, 'avisei');
    $('ceLimpa').onclick = () => { marcadas.clear(); desenhaBarra(); desenhaLista(); };
    b.querySelectorAll('[data-tira]').forEach(a => {
      a.onclick = ev => { ev.preventDefault(); marcadas.delete(Number(a.dataset.tira)); desenhaBarra(); desenhaLista(); };
    });
  }

  /**
   * A janela de "Chegou" e de "AVISADO", para uma ou para várias: mostra quais são, pede a
   * data e (no aviso de uma só) com quem falou. Ela já é a confirmação: não pergunta de novo.
   */
  function janelaData(lista, tipo) {
    lista = lista.filter(Boolean);
    if (!lista.length) return;
    const chegou = tipo === 'chegou', uma = lista.length === 1;
    const j = App.janela(
      '<h2>' + (chegou ? '📬 Chegou do cartório' : '📞 Pessoa avisada') + '</h2>' +
      '<div style="max-height:180px;overflow:auto;margin-bottom:10px">' + lista.map(x => '<div>• <b>' + e(x.de_quem || x.quem_pediu) +
        '</b> <small class="sub">pedida em ' + e(diaBr(x.dia)) + ' por ' + e(x.quem_pediu) + '</small></div>').join('') + '</div>' +
      '<label for="cdDia">' + (chegou ? 'Chegou em' : 'Avisada em') + '</label>' +
      '<input id="cdDia" type="date" value="' + hojeISO() + '" max="' + hojeISO() + '">' +
      (chegou ? '' : uma
        ? '<label for="cdNome">Com quem falou</label><input id="cdNome" maxlength="120" placeholder="vazio = ' + e(lista[0].quem_pediu) + '">'
        : '<p class="sub">O nome do contato fica o de quem pediu cada certidão.</p>') +
      '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button>' +
        '<button type="button" class="ok" data-ok>' + (chegou ? 'Marcar que chegou' : 'Marcar como avisada') + (uma ? '' : ' (' + lista.length + ')') + '</button></div>');
    const q = s => j.el.querySelector(s);
    q('[data-n]').onclick = j.fechar;
    q('[data-ok]').onclick = async () => {
      const dia = q('#cdDia').value;
      if (!dia) return App.aviso('Escolha a data.', 'err');
      const nome = q('#cdNome') ? q('#cdNome').value.trim() : '';
      const b = q('[data-ok]');
      b.disabled = true;
      // O banco aceita até 100 por vez; a seleção (que junta várias buscas) pode passar disso.
      let feitas = 0, puladas = 0;
      for (let i = 0; i < lista.length; i += 100) {
        const parte = lista.slice(i, i + 100);
        const r = await App.tarefa(() => chegou
          ? BD.rpc('certidao_recebida', { p_ids: parte.map(x => x.id), p_dia: dia })
          : BD.rpc('certidao_contato', { p_itens: parte.map(x => ({ id: x.id, nome: nome })), p_dia: dia }), '');
        if (!r) {   // o erro já apareceu na tela; o que não foi continua marcado
          if (i) { j.fechar(); busca(); } else b.disabled = false;
          return;
        }
        feitas += Number(r.marcadas) || 0;
        puladas += parte.length - (Number(r.marcadas) || 0);
        parte.forEach(x => marcadas.delete(x.id));
      }
      j.fechar();
      App.aviso((feitas === 1 ? '1 certidão marcada' : feitas + ' certidões marcadas') + (chegou ? ' como chegou em ' : ' como avisada em ') + diaBr(dia) + '.' +
        (puladas ? ' Sem mudança: ' + puladas + ' (já lançada antes ou fora da planilha).' : ''), feitas ? 'ok' : 'err');
      busca();
    };
  }

  /** ✏️ Completar dados: de quem, telefone e cidade. Campo vazio = fica como está. */
  function completar(x) {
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

  const ETIQ = { cartorio: ['am', '📨 NO CARTÓRIO'], avisar: ['vm', '📬 CHEGOU FALTA AVISO'], avisada: ['az', '📞 AVISADA FALTA BUSCAR'],
    entregue: ['vd', '✅ ENTREGUE'], uberlandia: ['', 'UBERLÂNDIA RETIRA NO CARTÓRIO'] };

  /** A linha: etiqueta da situação, o que falta, e só as ações que servem para ela. */
  function itemHtml(x, i) {
    const s = x.situacao, et = ETIQ[s] || ['', estado(x)];
    const aberta = marcavel(x), w = aberta ? waLink(x) : '';
    const hist = [];
    if (x.recebimento && s !== 'uberlandia') hist.push('chegou em ' + diaBr(x.recebimento));
    if (x.contato_em && s !== 'uberlandia') hist.push('último contato em ' + diaBr(x.contato_em) + (x.contato ? ' com ' + x.contato : ''));
    if (s === 'entregue') hist.push('entregue' + (x.entrega ? ' em ' + diaBr(x.entrega) : '') + (x.entregue_para ? ' para ' + x.entregue_para : ''));
    const bt = (attr, cls, txt) => '<button type="button" class="' + cls + ' sm" data-' + attr + '="' + i + '">' + txt + '</button>';
    return '<div class="lin" style="align-items:flex-start;flex-wrap:wrap">' +
      (aberta ? '<input type="checkbox" data-sel="' + i + '"' + (marcadas.has(x.id) ? ' checked' : '') + ' style="width:auto;margin:5px 0 0" aria-label="Marcar esta certidão">' : '') +
      '<div class="txt" style="min-width:220px">' +
        '<b>' + e(x.de_quem || '(de quem? falta preencher)') + '</b>' +
        '<small>Pedida em ' + e(diaBr(x.dia)) + ' por ' + e(x.quem_pediu || '(sem nome)') +
          (x.cidade ? ' · ' + e(x.cidade) : '') + (x.telefone ? ' · ' + e(x.telefone) : '') +
          (hist.length ? '<br>' + e(hist.join(' · ')) : '') + '</small>' +
        '<div style="margin-top:4px"><span class="tg ' + et[0] + '">' + e(et[1]) + '</span>' +
          (s === 'entregue' ? '' : faltando(x).map(f => '<span class="tg">' + e(f.toUpperCase()) + '</span>').join('')) +
          (x.enviando ? '<span class="tg" title="O ajudante escreve na planilha em até 1 minuto (no horário de expediente)">⏳ INDO PARA A PLANILHA</span>' : '') + '</div>' +
      '</div>' +
      '<div class="row">' +
        (s === 'cartorio' ? bt('chegou', 'ok', 'CHEGOU') : '') +
        (w ? '<a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WHATSAPP</a>' : '') +
        (aberta ? bt('avisei', 'sec', s === 'avisada' ? 'AVISADO NOVAMENTE' : 'AVISADO') : '') +
        (aberta ? bt('entrega', s === 'cartorio' ? 'sec' : 'ok', 'ENTREGAR') : '') +
        (s === 'entregue' ? '' : bt('comp', 'sec', '✏️ COMPLETAR')) +
      '</div></div>';
  }

  /**
   * O link do WhatsApp: a mesma mensagem da fórmula da planilha (1º telefone, separador "/").
   * Só monta com o número; o nome que aparece é o primeiro nome de quem pediu e de quem é.
   */
  function waLink(x) {
    const t = String(x.telefone || '').replace('//', '/');
    const n = (t.split('/')[0] || '').replace(/\D/g, '');
    if (!n || n.length < 10) return '';
    // Ainda no cartório: abre a conversa sem texto (a mensagem pronta diz que ela chegou).
    if (!x.recebimento) return 'https://web.whatsapp.com/send?phone=55' + n;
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
        busca();
      }, () => { trava = 0; });
    };
    setTimeout(() => { try { j.el.querySelector('#cnNome').focus(); } catch (erro) { } }, 60);
  }

  // ---------- registrar a entrega (sem atendimento) ----------
  function entregar(x) {
    if (!x) return;
    const j = App.janela(
      '<h2>Entregar certidão</h2>' +
      '<p>Certidão de <b>' + e(x.de_quem || x.quem_pediu) + '</b>, pedida em ' + e(diaBr(x.dia)) + ' por ' + e(x.quem_pediu) + '.</p>' +
      (x.recebimento ? '' : '<p class="sub">⚠️ Ela ainda está como "NO CARTÓRIO". Se chegou, marque "CHEGOU" antes, para a data ir para a planilha.</p>') +
      '<label for="cePara">Entregue para</label><input id="cePara" maxlength="120">' +
      '<p class="sub">A data da entrega é hoje, ' + hojeBR() + '.</p>' +
      '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button>' +
        '<button type="button" class="ok" data-ok>Confirmar entrega</button></div>');
    const q = s => j.el.querySelector(s);
    q('[data-n]').onclick = j.fechar;
    q('[data-ok]').onclick = async () => {
      const para = q('#cePara').value.trim();
      if (!para) return App.aviso('Digite para quem a certidão foi entregue.', 'err');
      const b = q('[data-ok]');
      b.disabled = true;
      const r = await App.tarefa(() => BD.rpc('certidao_entrega', { p_certidao_id: x.id, p_entregue_para: para }), '');
      if (!r) { b.disabled = false; return; }
      j.fechar();
      marcadas.delete(x.id);
      App.aviso(r.mensagem || 'Entrega registrada.', 'ok');
      busca();
    };
    setTimeout(() => { try { q('#cePara').focus(); } catch (erro) { } }, 60);
  }

  // menu: false = fora da barra de abas; abre pela gaveta → Histórico → Certidões.
  App.registrar({ id: 'certidoes', titulo: 'Certidões', pode: () => true, abrir: abrir, menu: false });
  return { abrir, diaBr, hojeBR, telMascara, estado, faltando };
})();
