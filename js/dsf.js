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
     • o link "↗ abrir na planilha" usa o gid da aba (o índice passou a guardar);
     • 07/12: botão "📜 Histórico" em cada nome: os DSFs anteriores e os pareceres daquela
       pessoa (dsf_historico, sql/35).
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
        '<p class="sub">Procura pelo nome ou CPF no índice da aba DSF CONCLUÍDO e nos pareceres guardados ' +
          '(aba PARECERES da base de formulários). Sem busca, mostra os que ainda estão sem decisão ' +
          '(os mais novos primeiro, no máximo 40).</p>' +
        '<div class="row">' +
          '<input id="dq" style="margin:0;flex:1" placeholder="Nome ou CPF (vazio = sem decisão)" ' +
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
    // 07/12/2026 (Irving): "a aba DSF não acha pareceres". Além do índice do DSF CONCLUÍDO,
    // busca os pareceres e os formulários de DSF guardados (dsf_pareceres, sql/37), pelo nome
    // ou pelo CPF. Com CPF, o índice (que não tem CPF) é buscado pelo nome daquele CPF.
    const soCpf = /^[\d.\-\s]+$/.test(q) && q.replace(/\D/g, '').length === 11;
    const letras = q.normalize('NFD').replace(/[^A-Za-z]/g, '').length;
    let P = null;
    const r = await App.tarefa(async () => {
      if (q && (soCpf || letras >= 5)) P = await BD.rpc('dsf_pareceres', { p_busca: q });
      const nomeIdx = soCpf ? ((P && P.nomes || [])[0] || '') : q;
      if (soCpf && !nomeIdx) return { itens: [], truncado: false };
      return BD.rpc('dsf_buscar', { p_busca: nomeIdx, p_limite: 40 });
    }, '');
    if (r === undefined) return;
    itens = r.itens || [];
    guardados = P;
    desenha(r);
  }

  /** Os pareceres e formulários de DSF guardados (busca com nome ou CPF). */
  function guardadosHtml(P) {
    const link = u => /^https:\/\//i.test(u || '') ? ' · <a class="abrir" href="' + e(u) + '" target="_blank" rel="noopener">↗ PDF</a>' : '';
    const ps = P.pareceres || [], fs = P.formularios || [];
    return '<div class="card"><h3 style="margin:0 0 6px">Pareceres guardados</h3>' +
      (ps.length ? ps.map(x => '<div class="pr"><b>' + e(x.data) + '</b> <span class="tg psi">' + e(x.tipo || 'DSF') + '</span>' +
          (x.decisao ? ' <b>' + e(x.decisao) + '</b>' : '') + link(x.url) +
          '<div><small>' + e(x.nome) + (x.pelo === 'nome' ? ' · achado pelo nome' : '') + '</small></div>' +
          textoLongo(x.texto) + (x.ass ? '<small>' + e(x.ass) + '</small>' : '') + '</div>').join('')
        : '<p class="sub" style="margin:2px 0">Nenhum parecer guardado.</p>') +
      (fs.length ? '<div class="sub" style="margin:10px 0 4px">Formulários de DSF</div>' + fs.map(x =>
          '<div class="pr"><b>' + e(x.data) + '</b> <span class="tg">' + e(x.tipo) + '</span> <small>' + e(x.nome) +
          (x.servidor ? ' · ' + e(x.servidor) : '') + '</small>' + link(x.url) + '</div>').join('') : '') +
      '<p class="sub" style="margin:6px 0 0">Pelo nome, pessoa com o nome parecido aparece junto. Pelo CPF, entram também os pareceres sem CPF com o nome da pessoa daquele CPF.</p>' +
      '</div>';
  }

  let guardados = null;   // a última resposta do dsf_pareceres (redesenhar depois de salvar mantém)
  function desenha(r) {
    const P = guardados;
    const caixa = $('dr');
    if (!caixa) return;
    caixa.innerHTML = '<div class="card">' +
      (P ? '<h3 style="margin:0 0 6px">No DSF CONCLUÍDO</h3>' : '') +
      (itens.length
        ? itens.map((x, i) => itemHtml(x, i)).join('')
        : '<p class="sub">Nada encontrado' + (P ? ' no índice do DSF CONCLUÍDO.' : '.') + '</p>') +
      (r && r.truncado ? '<p class="sub">Mostrando os ' + itens.length + ' mais novos. Digite mais do nome para achar o resto.</p>' : '') +
      '</div>' + (P ? guardadosHtml(P) : '');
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
    caixa.querySelectorAll('[data-hist]').forEach(b => {
      b.onclick = () => historico(Number(b.dataset.hist), b);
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
        '<button type="button" class="sec sm" data-hist="' + i + '">📜 Histórico</button>' +
      '</div>' +
      '<div class="hide" data-histbox="' + i + '" style="margin-top:8px"></div>' +
      '</div>';
  }

  // ---------- histórico da pessoa (Irving, 07/12/2026) ----------
  // Os DSFs anteriores (índice do DSF CONCLUÍDO) e os pareceres com o MESMO nome
  // (dsf_historico, sql/35). É pelo nome porque o índice não tem CPF: homônimo aparece junto.
  const histCache = {};   // nome → resposta do banco (não busca de novo na mesma tela)

  async function historico(i, b) {
    const x = itens[i], box = el && el.querySelector('[data-histbox="' + i + '"]');
    if (!x || !box) return;
    if (!box.classList.contains('hide')) { box.classList.add('hide'); return; } // segundo clique fecha
    box.classList.remove('hide');
    let h = histCache[x.nome];
    if (!h) {
      box.innerHTML = '<p class="sub"><span class="spin"></span>Buscando o histórico…</p>';
      b.disabled = true;
      try { h = histCache[x.nome] = await BD.rpc('dsf_historico', { p_nome: x.nome }); }
      catch (erro) { box.innerHTML = '<p class="sub" style="color:var(--err)">' + e(erro.message || String(erro)) + '</p>'; return; }
      finally { if (b.isConnected) b.disabled = false; }
    }
    box.innerHTML = histHtml(h || {}, x.id);
  }

  /** Texto longo: começo + "ver tudo" (igual ao histórico do Atendimento). */
  function textoLongo(t) {
    t = String(t || '');
    if (!t) return '';
    return t.length > 160
      ? '<details><summary class="cinzaL" style="cursor:pointer">' + e(t.slice(0, 160)) + '… <b>ver tudo</b></summary>' +
        '<div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div></details>'
      : '<div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div>';
  }

  function histHtml(h, idAtual) {
    const ds = (h.dsf || []).filter(d => d.id !== idAtual);   // o próprio DSF da linha já está à vista
    const ps = h.pareceres || [];
    const link = u => /^https:\/\//i.test(u || '') ? ' · <a class="abrir" href="' + e(u) + '" target="_blank" rel="noopener">↗</a>' : '';
    const dsHtml = ds.length
      ? ds.map(d => {
          const sit = String(d.situacao || '').trim().toUpperCase();
          return '<div class="pr"><b>' + e(diaBr(d.dia) || 'sem data') + '</b> ' +
            '<span class="tg">' + e(d.tipo || 'sem tipo') + '</span> ' +
            (sit ? '<span class="tg vd">' + e(sit) + '</span>' : '<span class="tg am">sem decisão</span>') +
            (d.tecnico ? ' <small>' + e(d.tecnico) + '</small>' : '') + link(d.url) + '</div>';
        }).join('')
      : '<p class="sub" style="margin:2px 0">Nenhum outro DSF com este nome.</p>';
    const psHtml = ps.length
      ? ps.map(x => '<div class="pr"><b>' + e(x.data) + '</b> <span class="tg psi">' + e(x.tipo || 'DSF') + '</span>' +
          (x.decisao ? ' <b>' + e(x.decisao) + '</b>' : '') + link(x.url) +
          textoLongo(x.texto) + (x.ass ? '<small>' + e(x.ass) + '</small>' : '') + '</div>').join('')
      : '<p class="sub" style="margin:2px 0">Nenhum parecer guardado com este nome.</p>';
    return '<div class="sub" style="margin:4px 0">DSFs anteriores</div>' + dsHtml +
      '<div class="sub" style="margin:8px 0 4px">Pareceres</div>' + psHtml +
      '<p class="sub" style="margin:6px 0 0">A busca é pelo nome escrito igual (sem contar acento e maiúscula): pessoa com o mesmo nome aparece junto.</p>';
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
