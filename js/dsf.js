/* =====================================================================================
   dsf.js — PARTE 5c: a tela "DSF" (desde 05/12: aba Acompanhamento → DSF), só para o psicossocial.
   É o bloco "DSF concluído" do rDsf/dBusca/salvarDsf do sistema antigo (Index.html antigo,
   ~1355–1366), com a mesma cara: a busca por nome (vazio = os sem decisão) e, em cada
   linha, a situação a escolher (DEFERIDO / INDEFERIDO) com "Salvar".
   O que mudou e por quê:
     • a aba DSF CONCLUÍDO continua preenchida NA PLANILHA pela equipe; o banco só guarda o
       índice para a busca. A ÚNICA coisa que o sistema escreve lá é a decisão, a pedido do
       Irving — e ela vai pelo aviso do copias_pendentes (o ajudante acha a linha pelo
       conteúdo). Enquanto o aviso não é copiado, o índice NÃO volta a situação para vazio.
     • o link "↗ abrir na planilha" usa o gid da aba (o índice passou a guardar).
   Quem vê: só PSICOSSOCIAL ou GERAL. A aba do Histórico já é escondida para os outros e o
   banco recusa ("Exclusivo do psicossocial.") — as duas pontas.
   ===================================================================================== */
const Dsf = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);

  function tec() { return !!(App.ctx().usuario || {}).tec; }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }

  let el = null;
  let itens = [];
  let trava = 0;   // 90 s, para o clique duplo não mandar duas vezes

  function abrir(elemento) {
    el = elemento;
    itens = [];

    if (!tec()) {
      el.innerHTML = '<div class="card"><h2>DSF</h2>' +
        '<p class="sub">Exclusivo do psicossocial.</p></div>';
      return;
    }

    el.innerHTML =
      '<div class="card">' +
        '<h2>DSF concluído</h2>' +
        '<p class="sub">Procura pelo nome no índice da aba DSF CONCLUÍDO. Sem busca, mostra os que ' +
          'ainda estão sem decisão (os mais novos primeiro, no máximo 40).</p>' +
        '<div class="row">' +
          '<input id="dq" style="margin:0;flex:1" placeholder="Nome (vazio = sem decisão)" ' +
            'onkeydown="if(event.key===\'Enter\')document.getElementById(\'dBusca\').click()">' +
          '<button type="button" id="dBusca">Buscar</button>' +
        '</div>' +
      '</div>' +
      '<div id="dr"></div>';

    $('dBusca').onclick = () => busca($('dBusca'));
    busca();
  }

  async function busca(b) {
    if (!el || !$('dr')) return;
    const q = String((($('dq') || {}).value) || '').trim();
    if (q && q.length < 2) return App.aviso('Digite pelo menos 2 letras do nome.', 'err');
    const r = await App.tarefa(() => BD.rpc('dsf_buscar', { p_busca: q, p_limite: 40 }), '');
    if (r === undefined) return;
    itens = r.itens || [];
    desenha(r);
  }

  function desenha(r) {
    const caixa = $('dr');
    if (!caixa) return;
    caixa.innerHTML = '<div class="card">' +
      (itens.length
        ? itens.map((x, i) => itemHtml(x, i)).join('')
        : '<p class="sub">Nada encontrado.</p>') +
      (r && r.truncado ? '<p class="sub">Mostrando os ' + itens.length + ' mais novos. Digite mais do nome para achar o resto.</p>' : '') +
      '</div>';
    caixa.querySelectorAll('[data-sit]').forEach(sel => {
      sel.onchange = () => {
        const i = Number(sel.dataset.sit);
        const b = caixa.querySelector('[data-salvar="' + i + '"]');
        if (b) b.disabled = !sel.value;
      };
    });
    caixa.querySelectorAll('[data-salvar]').forEach(b => {
      b.onclick = () => salvar(Number(b.dataset.salvar), b);
    });
  }

  function itemHtml(x, i) {
    const sit = String(x.situacao || '').trim().toUpperCase();
    // Só link https (o endereço vem do banco: nada de "javascript:" num clique).
    const url = /^https:\/\//i.test(x.url || '') ? x.url : '';
    return '<div class="cd" style="padding:12px 14px">' +
      '<div class="row"><b style="flex:1">' + e(x.nome) + '</b>' +
        '<small class="sub">' + e(diaBr(x.dia) || 'sem data') + '</small></div>' +
      '<div class="chips">' +
        '<span class="tg">' + e(x.tipo || 'sem tipo') + '</span>' +
        (x.tecnico ? '<span class="tg">' + e(x.tecnico) + '</span>' : '') +
        (sit ? '<span class="tg vd">' + e(sit) + '</span>' : '<span class="tg am">sem decisão</span>') +
      '</div>' +
      (url ? '<div class="acs" style="margin-top:4px"><a class="abrir" href="' + e(url) + '" ' +
        'target="_blank" rel="noopener">↗ Abrir na planilha</a></div>' : '') +
      '<div class="row" style="margin-top:6px">' +
        '<label class="sub" style="margin:0">Situação</label>' +
        '<select data-sit="' + i + '" style="flex:1;max-width:260px;margin:0">' +
          '<option value="">— escolher —</option>' +
          '<option value="DEFERIDO"' + (sit === 'DEFERIDO' ? ' selected' : '') + '>DEFERIDO</option>' +
          '<option value="INDEFERIDO"' + (sit === 'INDEFERIDO' ? ' selected' : '') + '>INDEFERIDO</option>' +
        '</select>' +
        '<button type="button" class="sm" data-salvar="' + i + '"' + (sit ? '' : ' disabled') + '>Salvar</button>' +
      '</div>' +
      '</div>';
  }

  async function salvar(i, b) {
    const x = itens[i];
    if (!x) return;
    const sel = el.querySelector('[data-sit="' + i + '"]');
    const sit = String((sel || {}).value || '').trim().toUpperCase();
    if (sit !== 'DEFERIDO' && sit !== 'INDEFERIDO') return App.aviso('Escolha DEFERIDO ou INDEFERIDO.', 'err');
    if (trava && Date.now() - trava < 90000) return App.aviso('Aguarde: ainda salvando.', 'err');
    trava = Date.now();
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      const r = await BD.rpc('dsf_situacao', { p_id: x.id, p_nome: x.nome, p_situacao: sit });
      App.aviso(r.mensagem || 'Situação salva.', 'ok');
      x.situacao = sit;                 // a tela já mostra; a planilha recebe em até 1 minuto
      desenha({ itens: itens, truncado: false });
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      trava = 0;
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // menu: false = fora da barra de abas; abre pela gaveta → Histórico → DSF (só técnico).
  // 05/12 (Irving): o DSF saiu do Histórico da gaveta e foi para Acompanhamento, só técnicos.
  Acomp.registrar({ id: 'dsf', titulo: 'DSF', pode: u => !!(u && u.tec), abrir: abrir });
  return { abrir, diaBr };
})();
