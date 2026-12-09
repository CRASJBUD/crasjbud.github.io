/* =====================================================================================
   fim-do-dia.js — o app "Fim do dia" (09/12/2026, pedido do Irving).
   Um jeito mais simples de usar o sistema no fim do expediente, que pode ser INSTALADO no
   computador ou no celular como um aplicativo (PWA). Ele junta numa tela só, em 4 abas:
     • Finalizar o dia: o mesmo cartão da tela Dia (resumo, ligações, Copiar resumo,
       Finalizar dia e a lista do dia). É a própria tela Dia (dia.js) desenhada aqui dentro;
     • Relatório do dia: números, atendimentos por servidor e por demanda e quem passou,
       com Copiar e Imprimir. Vem do dia_relatorio (sql/41), que mostra o dia INTEIRO,
       também depois de finalizar, e deixa escolher um dia anterior;
     • Documentos: quem passou no dia, com o botão 📎 de cada um (a mesma janela do clipe do
       topo, documentos.js), mais "Outro CPF";
     • Lista de presença: a lista feita pela FILA do dia (reuniao.js), sem precisar entrar na
       Condicionalidade nem na janela da Reunião.

   COMO LIGA E DESLIGA (o "sair e voltar fácil"):
     • o app instalado abre no endereço  ?modo=dia  → já entra no Fim do dia;
     • no sistema normal, o botão "Fim do dia" do topo liga o modo; dentro dele, o botão
       "Sistema completo" volta. Não recarrega a página nem pede login de novo: só esconde a
       fila e as abas (classe modo-dia no <body>) e troca a tela;
     • a escolha fica guardada na aba (sessionStorage): recarregar ou sair e entrar de novo
       continua no mesmo modo. Fechar a aba esquece.

   POR QUE O PWA É LIGADO SÓ AQUI (e não no index.html): o manifesto diz ao navegador "isto é
   um app que abre no Fim do dia". Se ele ficasse no index.html, o sistema completo também
   ofereceria "Instalar", e o ícone instalado abriria no Fim do dia sem a pessoa entender.
   Então o manifesto e o service worker (sw.js) só entram quando o modo Fim do dia é ligado.
   O sw.js não guarda o sistema em cache: só mostra a página "Sem internet" quando a rede cai,
   para nunca prender ninguém numa versão velha da tela.

   Segurança: nada novo. Quem protege é o banco (dia_relatorio confere a sessão; os dias com
   mais de 31 dias só o Adm). Esconder botão aqui é só conforto.
   ===================================================================================== */
const FimDia = (() => {
  const $ = id => document.getElementById(id);
  const CHAVE = 'cras_modo';        // sessionStorage: 'dia' = modo Fim do dia ligado
  const CHAVE_ABA = 'cras_fd_aba';  // a última aba aberta
  const ABAS = [
    ['fim', 'Finalizar o dia'],
    ['rel', 'Relatório do dia'],
    ['docs', 'Documentos'],
    ['pres', 'Lista de presença']
  ];

  // =====================================================================================
  // Funções puras (testadas no Node)
  // =====================================================================================
  const p2 = n => ('0' + n).slice(-2);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** O dia de hoje em Brasília, 'aaaa-mm-dd' (o computador pode estar com outro fuso). */
  function hojeBr(agora) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora || new Date()); }
    catch (e) { const d = agora || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  }
  /** 'aaaa-mm-dd' menos n dias (meio-dia, para o horário de verão não pular o dia). */
  function menosDias(iso, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    d.setDate(d.getDate() - n);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  /** Hora de Brasília 'hh:mm' de um horário do banco. */
  function hora(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }
  function cpfMask(v) {
    const d = String(v || '').replace(/\D/g, '');
    return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d;
  }
  function nrm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }

  /** A situação da pessoa em palavras (a mesma ideia do CONTROLE). */
  function situacao(x) {
    if (!x) return '';
    if (x.situacao === 'AGUARDANDO') return 'Aguardando' + (x.classificacao ? ' · ' + x.classificacao : '');
    if (x.situacao === 'EM_ATENDIMENTO') return 'Em atendimento';
    if (x.situacao === 'ORIENTACAO') return 'Orientação';
    if (x.situacao === 'ATENDIDO') return 'Atendido';
    return String(x.situacao || '');
  }
  /** Um atendimento em uma linha: "Administrativo · Fulano: IPTU, CADÚNICO". */
  function atdLinha(a) {
    const tipo = a.tipo === 'PSICO' ? 'Psicossocial' : 'Administrativo';
    const origem = a.origem === 'VISITA' ? ' (visita)' : a.origem === 'DSF' ? ' (DSF direto)' : a.origem === 'REUNIAO' ? ' (reunião)' : '';
    const dem = (a.demandas || []).length ? ': ' + a.demandas.join(', ') : (a.situacao === 'ABERTO' ? ' · em aberto' : ' · sem demanda');
    return tipo + origem + ' · ' + (a.servidor || '—') + dem;
  }

  /**
   * O texto do "Copiar relatório" (SEM nome de pessoa: é o que se manda no WhatsApp da
   * coordenação). O "Copiar resumo" continua sendo o texto de sempre (Dia.textoResumo).
   */
  function relTexto(r) {
    if (!r) return '';
    const ls = ['📊 Relatório do dia — ' + diaBr(r.dia), '',
      'Pessoas na lista: ' + (r.lista || []).length,
      'Atendimentos registrados: ' + (r.atendimentos || 0) + ' (administrativo ' + (r.adm || 0) + ', psicossocial ' + (r.psico || 0) + ')',
      'Orientações: ' + (r.orientacoes || 0),
      'Taps: ' + (r.taps || 0) + ' · Visitas: ' + (r.visitas || 0) + ' · IPTU: ' + (r.iptu || 0) + ' · Ligações: ' + (r.ligacoes || 0)];
    if ((r.por_servidor || []).length) {
      ls.push('', 'Por servidor:');
      r.por_servidor.forEach(s => ls.push('• ' + s.servidor + ': ' + s.total +
        (s.adm && s.psico ? ' (adm ' + s.adm + ', psico ' + s.psico + ')' : '')));
    }
    if ((r.por_demanda || []).length) {
      ls.push('', 'Demandas:');
      r.por_demanda.forEach(d => ls.push('• ' + d.demanda + ': ' + d.n));
    }
    if (r.finalizado) ls.push('', 'Dia finalizado às ' + hora(r.finalizado_em) + (r.finalizado_por ? ' por ' + r.finalizado_por : '') + '.');
    return ls.join('\n');
  }

  /** A página para imprimir (A4). Tem nomes: é o papel que fica no CRAS. */
  function relImpressao(r, quem) {
    const num = [['Pessoas na lista', (r.lista || []).length], ['Atendimentos registrados', r.atendimentos || 0],
      ['Administrativos', r.adm || 0], ['Psicossociais', r.psico || 0], ['Orientações', r.orientacoes || 0],
      ['Taps', r.taps || 0], ['Visitas', r.visitas || 0], ['IPTU', r.iptu || 0], ['Ligações', r.ligacoes || 0]];
    const tab = (cab, linhas) => '<table><thead><tr>' + cab.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
      linhas.map(l => '<tr>' + l.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    const agora = new Date();
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório do dia ' + esc(diaBr(r.dia)) + '</title>' +
      '<style>@page{size:A4;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000;margin:0}' +
      'h1{font-size:14pt;margin:0 0 2px}h2{font-size:11.5pt;margin:14px 0 4px}.sub{color:#444;margin:0 0 8px}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:4px 6px;text-align:left;vertical-align:top}' +
      'th{background:#eee}tr{page-break-inside:avoid}.num{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px}' +
      '.num div{border-bottom:1px solid #ccc;padding:2px 0}.num b{float:right}small{color:#444}</style></head><body>' +
      '<h1>CRAS Jardim Brasília — Relatório do dia ' + esc(diaBr(r.dia)) + '</h1>' +
      '<p class="sub">' + (r.finalizado ? 'Dia finalizado às ' + esc(hora(r.finalizado_em)) + (r.finalizado_por ? ' por ' + esc(r.finalizado_por) : '') + '.' : 'Dia ainda não finalizado.') + '</p>' +
      '<h2>Números</h2><div class="num">' + num.map(n => '<div>' + esc(n[0]) + ' <b>' + esc(n[1]) + '</b></div>').join('') + '</div>' +
      ((r.por_servidor || []).length ? '<h2>Atendimentos por servidor</h2>' +
        tab(['Servidor', 'Administrativo', 'Psicossocial', 'Total'], r.por_servidor.map(s => [esc(s.servidor), esc(s.adm), esc(s.psico), '<b>' + esc(s.total) + '</b>'])) : '') +
      ((r.por_demanda || []).length ? '<h2>Demandas registradas</h2>' +
        tab(['Demanda', 'Quantas'], r.por_demanda.map(d => [esc(d.demanda), esc(d.n)])) : '') +
      '<h2>Quem passou</h2>' + ((r.lista || []).length
        ? tab(['Nº', 'Chegada', 'Nome', 'CPF', 'Situação', 'Atendimentos'], r.lista.map(x => [esc(x.numero), esc(hora(x.entrada)),
            esc(x.nome), esc(cpfMask(x.cpf) || '—'), esc(situacao(x)),
            (x.atendimentos || []).map(a => esc(atdLinha(a))).join('<br>') || '<small>—</small>']))
        : '<p>Ninguém na lista deste dia.</p>') +
      ((r.avulsos || []).length ? '<h2>Escritos à mão no REGISTRO (sem vinda na lista)</h2>' +
        tab(['Horário', 'Nome', 'CPF', 'Atendimento'], r.avulsos.map(a => [esc(hora(a.inicio)), esc(a.nome), esc(cpfMask(a.cpf) || '—'), esc(atdLinha(a))])) : '') +
      '<p class="sub" style="margin-top:14px">Impresso em ' + esc(diaBr(hojeBr(agora))) + ' às ' + esc(p2(agora.getHours()) + ':' + p2(agora.getMinutes())) +
        (quem ? ' por ' + esc(quem) : '') + '.</p></body></html>';
  }

  /** Ligado pelo endereço? ?modo=dia liga, ?modo=completo desliga, sem nada = o que estava. */
  function modoDoEndereco(busca, guardado) {
    const m = /[?&]modo=([^&#]*)/.exec(String(busca || ''));
    if (m && m[1] === 'dia') return true;
    if (m && m[1] === 'completo') return false;
    return guardado === 'dia';
  }

  // =====================================================================================
  // O modo (ligar / desligar)
  // =====================================================================================
  let ligado = false;
  let abaAtual = 'fim';
  let el = null;                // onde a tela desenha
  let rel = null;               // o último dia_relatorio
  let relDia = '';              // o dia que o Relatório está mostrando
  let pedidoInstalar = null;    // o "beforeinstallprompt" guardado (Chrome/Edge)
  let filtroDocs = '';

  // O navegador avisa que dá para instalar; guardamos para o botão "Instalar o app".
  window.addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault();
    pedidoInstalar = ev;
    desenhaInstalar();
  });
  window.addEventListener('appinstalled', () => {
    pedidoInstalar = null;
    desenhaInstalar();
    if (typeof App !== 'undefined') App.aviso('App "Fim do dia" instalado. Ele aparece no menu Iniciar / na tela do celular.', 'ok');
  });
  function instalado() {
    try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
    catch (e) { return false; }
  }

  function guardaModo(sim) {
    try { if (sim) sessionStorage.setItem(CHAVE, 'dia'); else sessionStorage.removeItem(CHAVE); } catch (e) { }
    // O endereço acompanha (sem recarregar): quem copiar o link ou recarregar cai no mesmo modo.
    try {
      const u = new URL(location.href);
      if (sim) u.searchParams.set('modo', 'dia'); else u.searchParams.delete('modo');
      history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash);
    } catch (e) { }
  }

  /** Põe o manifesto (o "isto é um app") e o service worker. Só uma vez por página. */
  let pwaLigado = false;
  function ligaPwa() {
    if (pwaLigado) return;
    pwaLigado = true;
    try {
      const h = document.head;
      const add = (tag, at) => { const x = document.createElement(tag); Object.keys(at).forEach(k => x.setAttribute(k, at[k])); h.appendChild(x); };
      add('link', { rel: 'manifest', href: 'app-fim-do-dia.webmanifest' });
      add('meta', { name: 'theme-color', content: '#4f8fe6' });
      add('link', { rel: 'apple-touch-icon', href: 'img/app-192.png' });
    } catch (e) { }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(e => {
        if (typeof App !== 'undefined') App.logErro('fim-do-dia:sw', e && e.message ? e.message : String(e));
      });
    }
  }

  function ligar() {
    ligado = true;
    document.body.classList.add('modo-dia');
    document.body.classList.remove('drawer');
    guardaModo(true);
    ligaPwa();
    if (typeof App !== 'undefined') { App.definirInicio('fimdia'); if (App.ctx()) App.ir('fimdia'); }
    if (typeof Topo !== 'undefined' && Topo.medeTopo) Topo.medeTopo();
  }
  function desligar() {
    ligado = false;
    document.body.classList.remove('modo-dia');
    guardaModo(false);
    if (typeof App !== 'undefined') { App.definirInicio('atendimento'); if (App.ctx()) App.ir('atendimento'); }
    if (typeof Topo !== 'undefined' && Topo.medeTopo) Topo.medeTopo();
  }

  /** O botão do topo: o texto muda conforme o modo e a tela (o app.js chama a cada troca). */
  function aoIr(id) {
    const b = $('bModo');
    if (!b) return;
    const t = b.querySelector('.bmTxt');
    let txt, tit;
    if (!ligado) { txt = 'Fim do dia'; tit = 'Abrir o modo Fim do dia: finalizar, relatório, documentos e lista de presença numa tela só'; }
    else if (id === 'fimdia') { txt = 'Sistema completo'; tit = 'Voltar para o sistema completo (fila, abas e tudo mais)'; }
    else { txt = 'Voltar ao Fim do dia'; tit = 'Voltar para a tela do Fim do dia'; }
    if (t) t.textContent = txt;
    b.title = tit;
    b.setAttribute('aria-label', txt);
    b.classList.toggle('on', ligado);
  }
  function cliqueTopo() {
    if (typeof Topo !== 'undefined' && Topo.menuFecha) Topo.menuFecha();
    if (!ligado) ligar();
    else if (App.atual() === 'fimdia') desligar();
    else App.ir('fimdia');
  }

  // =====================================================================================
  // A tela
  // =====================================================================================
  function abrir(elemento, ctx) {
    el = elemento;
    try { const a = sessionStorage.getItem(CHAVE_ABA); if (ABAS.some(x => x[0] === a)) abaAtual = a; } catch (e) { }
    const u = (ctx && ctx.usuario) || {};
    const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
    el.innerHTML =
      '<div class="card fdTopo">' +
        '<div class="row"><div style="flex:1;min-width:180px"><h2 style="margin:0">Fim do dia</h2>' +
          '<div class="sub">' + esc(hoje) + ' · ' + esc(String(u.nome || u.login || '').split(' ')[0]) + '</div></div>' +
          '<span id="fdInst"></span>' +
          '<button type="button" class="sec" id="fdSair" title="Voltar para o sistema completo (fila, abas e tudo mais). Dá para voltar aqui pelo botão Fim do dia, no topo.">↩ Sistema completo</button>' +
        '</div>' +
        '<div class="lado fdAbas">' + ABAS.map(a => '<button type="button" data-fda="' + a[0] + '">' + esc(a[1]) + '</button>').join('') + '</div>' +
      '</div>' +
      '<div id="fdCorpo"></div>';
    $('fdSair').onclick = () => desligar();
    el.querySelectorAll('[data-fda]').forEach(b => { b.onclick = () => aba(b.dataset.fda); });
    desenhaInstalar();
    aba(abaAtual);
  }

  function desenhaInstalar() {
    const box = $('fdInst');
    if (!box) return;
    if (instalado()) { box.innerHTML = ''; return; }
    if (pedidoInstalar) {
      box.innerHTML = '<button type="button" class="ok" id="fdInstB" title="Instala o Fim do dia como um aplicativo (ícone próprio, abre numa janela só dele)">📲 Instalar o app</button>';
      $('fdInstB').onclick = async () => {
        const p = pedidoInstalar;
        if (!p) return;
        pedidoInstalar = null;
        try { await p.prompt(); await p.userChoice; } catch (e) { }
        desenhaInstalar();
      };
      return;
    }
    // O navegador ainda não ofereceu (ou já instalou, ou não sabe instalar): a dica.
    box.innerHTML = '<button type="button" class="lnk sm" id="fdInstD">Como instalar?</button>';
    $('fdInstD').onclick = () => {
      const j = App.janela('<h2>📲 Instalar o app Fim do dia</h2>' +
        '<p><b>No computador (Chrome ou Edge):</b> na barra de endereço, clique no ícone de instalar (um monitor com seta, à direita), ' +
        'ou no menu ⋮ → <i>Transmitir, salvar e compartilhar</i> → <i>Instalar página como app</i> (no Edge: ⋯ → <i>Aplicativos</i> → <i>Instalar este site como aplicativo</i>).</p>' +
        '<p><b>No celular Android (Chrome):</b> menu ⋮ → <i>Adicionar à tela inicial</i> → <i>Instalar</i>.</p>' +
        '<p><b>No iPhone (Safari):</b> botão Compartilhar → <i>Adicionar à Tela de Início</i>.</p>' +
        '<p class="sub">O app abre direto no Fim do dia, com o mesmo login do sistema. Se o app já estiver instalado, o botão de instalar não aparece.</p>' +
        '<div class="row fim"><button type="button" class="sec" data-ok>Entendi</button></div>');
      j.el.querySelector('[data-ok]').onclick = j.fechar;
    };
  }

  function aba(id) {
    abaAtual = id;
    try { sessionStorage.setItem(CHAVE_ABA, id); } catch (e) { }
    if (!el) return;
    el.querySelectorAll('[data-fda]').forEach(b => b.classList.toggle('on', b.dataset.fda === id));
    const c = $('fdCorpo');
    if (!c) return;
    c.innerHTML = '';
    if (id === 'fim') {
      // A própria tela Dia (resumo, ligações, Finalizar dia e a lista do dia).
      if (typeof Dia !== 'undefined') Dia.abrir(c);
      else c.innerHTML = '<div class="card"><p class="sub">A tela Dia não carregou. Recarregue a página.</p></div>';
    } else if (id === 'rel') abaRel(c);
    else if (id === 'docs') abaDocs(c);
    else if (id === 'pres') abaPres(c);
  }

  // ---------- leitura do relatório (usada pelo Relatório, Documentos e Presença) ----------
  function erroAmigavel(erro) {
    const m = String((erro && (erro.original || erro.message)) || erro || '');
    if (/dia_relatorio|could not find the function|schema cache/i.test(m)) {
      return 'O relatório ainda não está ligado no banco: falta rodar o sql/41-app-fim-do-dia.sql no Supabase (fale com o Adm).';
    }
    return (erro && erro.message) || m;
  }
  async function lerRel(dia) {
    const r = await BD.rpc('dia_relatorio', { p_dia: dia || null });
    if (!r) throw new Error('O banco não devolveu o relatório. Tente de novo.');
    rel = r;
    relDia = (r && r.dia) || dia || hojeBr();
    return r;
  }

  // ---------- Relatório do dia ----------
  async function abaRel(c) {
    const u = (App.ctx() && App.ctx().usuario) || {};
    const hoje = hojeBr();
    const dia = relDia || hoje;
    c.innerHTML = '<div class="card">' +
      '<div class="row" style="align-items:flex-end">' +
        '<div><label for="fdDia" style="margin-top:0">Dia</label><input id="fdDia" type="date" value="' + esc(dia) + '" max="' + esc(hoje) + '"' +
          (u.adm ? '' : ' min="' + esc(menosDias(hoje, 31)) + '"') + ' style="max-width:180px"></div>' +
        '<span style="flex:1"></span>' +
        '<button type="button" class="sec sm" id="fdAtu" title="Atualizar">⟳</button>' +
        '<button type="button" class="sec sm" id="fdCopR" title="O texto de sempre (Atendimentos, Taps, Visitas, IPTU, Ligações)">Copiar resumo</button>' +
        '<button type="button" class="sec sm" id="fdCopT" title="Números, servidores e demandas, sem nome de pessoa (para mandar no WhatsApp)">Copiar relatório</button>' +
        '<button type="button" class="sm" id="fdImp" title="Abre a página para imprimir ou salvar em PDF (tem os nomes)">🖨 Imprimir</button>' +
      '</div><div id="fdRel"><p class="sub"><span class="spin"></span>Carregando o relatório…</p></div></div>';
    $('fdDia').onchange = () => { relDia = $('fdDia').value || hoje; carregaRel(); };
    $('fdAtu').onclick = () => carregaRel();
    $('fdCopR').onclick = () => {
      if (!rel) return;
      const t = typeof Dia !== 'undefined' && Dia.textoResumo ? Dia.textoResumo(rel, rel.ligacoes) : relTexto(rel);
      copia(t).then(ok => App.aviso(ok ? 'Resumo copiado.' : 'Não consegui copiar automaticamente.', ok ? 'ok' : 'err'));
    };
    $('fdCopT').onclick = () => {
      if (!rel) return;
      copia(relTexto(rel)).then(ok => App.aviso(ok ? 'Relatório copiado (sem nomes).' : 'Não consegui copiar automaticamente.', ok ? 'ok' : 'err'));
    };
    $('fdImp').onclick = () => imprimir();
    relDia = dia;
    await carregaRel();
  }

  async function carregaRel() {
    const box = $('fdRel');
    if (!box) return;
    box.innerHTML = '<p class="sub"><span class="spin"></span>Carregando o relatório…</p>';
    try { await lerRel(relDia); }
    catch (erro) { rel = null; box.innerHTML = '<p class="sub">' + esc(erroAmigavel(erro)) + '</p>'; return; }
    if ($('fdRel')) $('fdRel').innerHTML = relHtml(rel);
    ligaDocsBotoes($('fdRel'));
  }

  function relHtml(r) {
    const ps = r.lista || [];
    const tiles = [['Pessoas', ps.length], ['Atendimentos', r.atendimentos || 0], ['Administrativos', r.adm || 0],
      ['Psicossociais', r.psico || 0], ['Orientações', r.orientacoes || 0], ['Taps', r.taps || 0],
      ['Visitas', r.visitas || 0], ['IPTU', r.iptu || 0], ['Ligações', r.ligacoes || 0]];
    const estado = r.finalizado
      ? '<p class="sub">✔ Dia finalizado às ' + esc(hora(r.finalizado_em)) + (r.finalizado_por ? ' por ' + esc(r.finalizado_por) : '') +
        (r.limpo_em ? ' · planilha limpa às ' + esc(hora(r.limpo_em)) : '') + '.</p>'
      : (r.dia === hojeBr() ? '<p class="sub">O dia ainda não foi finalizado (aba <b>Finalizar o dia</b>).' +
          ((r.aguardando || 0) + (r.abertos || 0) ? ' Agora: ' + (r.aguardando || 0) + ' aguardando e ' + (r.abertos || 0) + ' atendimento(s) em aberto.' : '') + '</p>'
        : '<p class="sub">Esse dia não foi finalizado pelo sistema.</p>');
    return '<h2 style="margin:12px 0 4px">Relatório do dia · ' + esc(diaBr(r.dia)) + '</h2>' + estado +
      '<div class="fdTiles">' + tiles.map(t => '<div class="tile"><b>' + esc(t[1]) + '</b><span>' + esc(t[0]) + '</span></div>').join('') + '</div>' +
      '<div class="fdDuas">' +
        '<div><h3>Por servidor</h3>' + ((r.por_servidor || []).length
          ? '<table class="fdTab"><thead><tr><th>Servidor</th><th>Adm.</th><th>Psico.</th><th>Total</th></tr></thead><tbody>' +
            r.por_servidor.map(s => '<tr><td>' + esc(s.servidor) + '</td><td>' + esc(s.adm) + '</td><td>' + esc(s.psico) + '</td><td><b>' + esc(s.total) + '</b></td></tr>').join('') +
            '</tbody></table>'
          : '<p class="sub">Nenhum atendimento registrado.</p>') + '</div>' +
        '<div><h3>Demandas</h3>' + ((r.por_demanda || []).length
          ? '<div class="fdDem">' + r.por_demanda.map(d => '<span class="tg az">' + esc(d.demanda) + ' <b>' + esc(d.n) + '</b></span>').join('') + '</div>'
          : '<p class="sub">Nenhuma demanda registrada.</p>') + '</div>' +
      '</div>' +
      '<h3>Quem passou <span class="tg">' + ps.length + '</span></h3>' +
      (ps.length ? '<div class="fdLista">' + ps.map(x =>
        '<div class="fdP"><div class="fdPn">' + esc(x.numero) + '</div><div style="flex:1;min-width:0">' +
          '<b>' + esc(x.nome) + '</b> <small class="sub">' + (x.cpf ? esc(cpfMask(x.cpf)) : 'sem CPF') + ' · chegou ' + esc(hora(x.entrada)) + '</small> ' +
          '<span class="tg' + (x.situacao === 'AGUARDANDO' ? ' am' : x.situacao === 'EM_ATENDIMENTO' ? ' az' : ' vd') + '">' + esc(situacao(x)) + '</span>' +
          (x.atendimentos || []).map(a => '<div class="et' + (a.tipo === 'PSICO' ? ' psi' : '') + '">' + esc(atdLinha(a)) + '</div>').join('') +
        '</div>' + (x.cpf ? '<button type="button" class="ghost sm" data-doc="' + esc(x.cpf) + '" data-nome="' + esc(x.nome) + '" title="Documentos desta pessoa">📎</button>' : '') +
        '</div>').join('') + '</div>' : '<p class="sub">Ninguém na lista deste dia.</p>') +
      ((r.avulsos || []).length ? '<h3>Escritos à mão no REGISTRO <small class="sub">(sem vinda na lista)</small></h3>' +
        r.avulsos.map(a => '<div class="et">' + esc(hora(a.inicio)) + ' · <b>' + esc(a.nome) + '</b> · ' + esc(atdLinha(a)) + '</div>').join('') : '');
  }

  function imprimir() {
    if (!rel) return App.aviso('Espere o relatório carregar.', 'err');
    const u = (App.ctx() && App.ctx().usuario) || {};
    let w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    if (!w) return App.aviso('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.', 'err');
    w.document.write(relImpressao(rel, u.nome || u.login || ''));
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch (e) { } }, 400);
  }

  // ---------- Documentos ----------
  async function abaDocs(c) {
    c.innerHTML = '<div class="card">' +
      '<div class="row"><h2 style="margin:0;flex:1">📎 Documentos</h2>' +
        '<button type="button" class="ok" id="fdDocNovo">＋ Outro CPF</button></div>' +
      '<p class="sub">Fotos ou PDF de até 2 MB (o limite do DATAPREV), ligados ao CPF da pessoa. É a mesma janela do clipe 📎 do topo. ' +
        'Os documentos ficam 30 dias e depois são apagados sozinhos.</p>' +
      '<input id="fdDocBusca" placeholder="Procurar quem passou hoje (nome ou CPF)" value="' + esc(filtroDocs) + '">' +
      '<div id="fdDocs"><p class="sub"><span class="spin"></span>Carregando quem passou hoje…</p></div></div>';
    $('fdDocNovo').onclick = () => Documentos.abre('', '');
    $('fdDocBusca').addEventListener('input', () => { filtroDocs = $('fdDocBusca').value; desenhaDocs(); });
    try {
      if (!rel || rel.dia !== hojeBr()) await lerRel(hojeBr());
    } catch (erro) {
      // Sem o sql/41: usa a lista do dia (antes de finalizar ela tem todo mundo).
      try { const d = await BD.rpc('dia_lista'); rel = { dia: hojeBr(), lista: (d && d.itens) || [] }; }
      catch (e2) { if ($('fdDocs')) $('fdDocs').innerHTML = '<p class="sub">' + esc(erroAmigavel(e2)) + '</p>'; return; }
    }
    desenhaDocs();
  }
  function desenhaDocs() {
    const box = $('fdDocs');
    if (!box || !rel) return;
    const t = nrm(filtroDocs).trim(), dt = filtroDocs.replace(/\D/g, '');
    const vistos = {};
    const ps = (rel.lista || []).filter(x => {
      const k = x.cpf || nrm(x.nome);
      if (vistos[k]) return false;       // a mesma pessoa reaberta aparece uma vez só
      vistos[k] = true;
      if (!t) return true;
      return nrm(x.nome).indexOf(t) >= 0 || (dt.length >= 3 && String(x.cpf || '').indexOf(dt) >= 0);
    });
    box.innerHTML = ps.length ? '<div class="fdLista">' + ps.map(x =>
      '<div class="fdP"><div style="flex:1;min-width:0"><b>' + esc(x.nome) + '</b><br><small class="sub">' +
        (x.cpf ? esc(cpfMask(x.cpf)) : '<b style="color:var(--err)">sem CPF</b>') + ' · ' + esc(situacao(x)) + '</small></div>' +
        (x.cpf
          ? '<button type="button" class="sec sm" data-doc="' + esc(x.cpf) + '" data-nome="' + esc(x.nome) + '">📎 Documentos</button>'
          : '<button type="button" class="sec sm" data-doc="" data-nome="' + esc(x.nome) + '" title="Sem CPF na lista: a janela pede o CPF">📎 Pelo CPF…</button>') +
      '</div>').join('') + '</div>'
      : '<p class="sub">' + (t ? 'Ninguém de hoje com esse nome ou CPF. Use "＋ Outro CPF".' : 'Ninguém passou hoje ainda.') + '</p>';
    ligaDocsBotoes(box);
  }
  function ligaDocsBotoes(box) {
    if (!box) return;
    box.querySelectorAll('[data-doc]').forEach(b => {
      b.onclick = () => { if (typeof Documentos !== 'undefined') Documentos.abre(b.dataset.doc || '', b.dataset.doc ? b.dataset.nome : ''); };
    });
  }

  // ---------- Lista de presença (pela fila) ----------
  async function abaPres(c) {
    c.innerHTML = '<div class="card">' +
      '<h2 style="margin:0 0 6px">📋 Lista de presença</h2>' +
      '<p>A lista sai das <b>pessoas da fila de hoje</b>: quem está aguardando e quem já foi atendido (também depois de finalizar o dia). ' +
        'Quem está classificado como REUNIÃO, ou teve demanda de reunião, já vem marcado. É só conferir, escolher o(a) facilitador(a) e gerar.</p>' +
      '<p class="sub">Não é a lista da Condicionalidade (aquela continua na aba Condicionalidade, com as famílias convocadas).</p>' +
      '<div id="fdPresN" class="sub" style="margin:6px 0 10px"></div>' +
      '<div class="acs"><button type="button" class="ok" id="fdPres">📋 Montar a lista de presença</button></div></div>';
    $('fdPres').onclick = () => { if (typeof Reuniao !== 'undefined') Reuniao.presenca(); };
    try {
      if (!rel || rel.dia !== hojeBr()) await lerRel(hojeBr());
      const ps = rel.lista || [];
      const reu = ps.filter(x => nrm(x.classificacao).indexOf('REUNI') === 0 ||
        (x.atendimentos || []).some(a => (a.demandas || []).some(d => nrm(d).indexOf('REUNI') === 0))).length;
      if ($('fdPresN')) $('fdPresN').textContent = ps.length + ' pessoa(s) na fila de hoje' + (reu ? ', ' + reu + ' de reunião' : '') + '.';
    } catch (erro) { /* sem o número: a lista funciona assim mesmo */ }
  }

  // Copia para a área de transferência (com o jeito velho de reserva, como no dia.js).
  function copia(t) {
    const velho = () => {
      try {
        const a = document.createElement('textarea');
        a.value = t; a.style.position = 'fixed'; a.style.opacity = '0';
        document.body.appendChild(a); a.select();
        const ok = document.execCommand('copy');
        a.remove();
        return ok;
      } catch (erro) { return false; }
    };
    return new Promise(res => {
      try { navigator.clipboard.writeText(t).then(() => res(true), () => res(velho())); }
      catch (erro) { res(velho()); }
    });
  }

  // =====================================================================================
  // Começo: decide o modo pelo endereço e liga o botão do topo
  // =====================================================================================
  if (typeof document !== 'undefined' && typeof App !== 'undefined') {
    let guardado = '';
    try { guardado = sessionStorage.getItem(CHAVE) || ''; } catch (e) { }
    // Os atalhos do ícone instalado (botão direito no ícone) abrem já numa aba: ?aba=rel
    const ab = /[?&]aba=([a-z]+)/.exec(location.search);
    if (ab && ABAS.some(x => x[0] === ab[1])) {
      try { sessionStorage.setItem(CHAVE_ABA, ab[1]); } catch (e) { }
      try { const u = new URL(location.href); u.searchParams.delete('aba'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch (e) { }
    }
    if (modoDoEndereco(location.search, guardado)) {
      ligado = true;
      document.body.classList.add('modo-dia');
      guardaModo(true);
      App.definirInicio('fimdia');
      ligaPwa();
    } else {
      guardaModo(false);
    }
    const b = $('bModo');
    if (b) b.addEventListener('click', cliqueTopo);
    aoIr('');
    App.registrar({ id: 'fimdia', titulo: 'Fim do dia', pode: () => true, abrir: abrir, menu: false });
  }

  return { ligado: () => ligado, ligar, desligar, aoIr, hojeBr, menosDias, situacao, atdLinha, relTexto, relImpressao, modoDoEndereco };
})();
if (typeof module !== 'undefined') module.exports = FimDia;
