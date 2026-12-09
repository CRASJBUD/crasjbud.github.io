/* =====================================================================================
   fim-do-dia.js — o app "Fim do dia" (09/12/2026, pedido do Irving).
   Um jeito mais simples de usar o sistema no fim do expediente, que pode ser INSTALADO no
   computador ou no celular como um aplicativo (PWA). Ele junta numa tela só, em 4 abas:
     • Finalizar o dia: o mesmo cartão da tela Dia (resumo, ligações, Copiar resumo,
       Finalizar dia e a lista do dia). É a própria tela Dia (dia.js) desenhada aqui dentro;
     • Relatório do dia: números, atendimentos por servidor e por demanda (sem a lista de
       pessoas, pedido do Irving), com Copiar e Imprimir. Vem do dia_relatorio (sql/41), que mostra o dia INTEIRO,
       também depois de finalizar, e deixa escolher um dia anterior;
     • Documentos: a busca pelo CPF (a mesma janela do clipe do topo, documentos.js). Sem
       internet, o documento fica guardado no aparelho e sobe sozinho depois;
     • Lista de presença: a lista feita pela FILA do dia (reuniao.js), sem precisar entrar na
       Condicionalidade nem na janela da Reunião;
     • Tempo médio (só o Adm): quanto dura o atendimento de cada servidor (tempo_medio_atendimento).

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
  // 09/12 (Irving: "o tempo médio é pra aparecer em configurações"): o Tempo médio saiu das
  // abas e virou a tela 'tempomedio', na faixa de Configurações (só Adm).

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
   * O texto do "Copiar relatório" (sem nome de pessoa: é o que se manda no WhatsApp da
   * coordenação). O "Copiar resumo" continua sendo o texto de sempre (Dia.textoResumo).
   */
  function relTexto(r) {
    if (!r) return '';
    const ls = ['Relatório do dia — ' + diaBr(r.dia), '',
      'Pessoas na lista: ' + (r.pessoas || 0),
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

  /** A página para imprimir (A4): números, servidores e demandas (sem a lista de pessoas). */
  function relImpressao(r, quem) {
    const num = [['Pessoas na lista', r.pessoas || 0], ['Atendimentos registrados', r.atendimentos || 0],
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

  /**
   * 09/12 (Irving: "no computador continua aparecendo... ele seria apenas para telefone"):
   * o Fim do dia só existe no CELULAR. Celular = tela de toque (dedo) e tela pequena
   * (o lado menor com menos de 600 px). No computador nada dele aparece: nem o botão do
   * topo, nem o modo (mesmo com ?modo=dia no endereço ou o app instalado no computador).
   */
  function ehCelular() {
    try {
      const toque = window.matchMedia('(pointer: coarse)').matches;
      const menor = Math.min(window.screen.width || 9999, window.screen.height || 9999);
      return toque && menor < 600;
    } catch (e) { return false; }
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
      add('link', { rel: 'apple-touch-icon', href: 'img/app-192.png' });
    } catch (e) { }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(e => {
        if (typeof App !== 'undefined') App.logErro('fim-do-dia:sw', e && e.message ? e.message : String(e));
      });
    }
  }

  function ligar() {
    if (!ehCelular()) return;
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
  // 09/12 (Irving: "os ícones seguirem o padrão"): ícones de traço, iguais aos do topo
  // (classe .ico do base.css), no lugar dos emojis.
  const SVG = d => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const ICO = {
    fim: SVG('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'),
    rel: SVG('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    docs: SVG('<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'),
    pres: SVG('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4M9 10h6M9 14h6M9 18h3"/>'),
    tempo: SVG('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'),
    voltar: SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
    instalar: SVG('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    atu: SVG('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>'),
    copia: SVG('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
    imprime: SVG('<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'),
    busca: SVG('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    nuvem: SVG('<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z"/><path d="M12 12v6M9 15l3-3 3 3"/>')
  };
  /** As abas que esta pessoa vê: o Tempo médio é só do Adm. */
  function abasDe(u) { return ABAS.slice(); }

  function abrir(elemento, ctx) {
    el = elemento;
    const u = (ctx && ctx.usuario) || {};
    try { const a = sessionStorage.getItem(CHAVE_ABA); if (abasDe(u).some(x => x[0] === a)) abaAtual = a; } catch (e) { }
    if (!abasDe(u).some(x => x[0] === abaAtual)) abaAtual = 'fim';
    const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
    const abas = abasDe(u);
    el.innerHTML =
      '<div class="card fdTopo">' +
        '<div class="row"><div style="flex:1;min-width:180px"><h2 style="margin:0">Fim do dia</h2>' +
          '<div class="sub">' + esc(hoje) + ' · ' + esc(String(u.nome || u.login || '').split(' ')[0]) + '</div></div>' +
          '<span id="fdInst"></span>' +
          '<button type="button" class="sec fdIc" id="fdSair" title="Voltar para o sistema completo (fila, abas e tudo mais). Dá para voltar aqui pelo botão Fim do dia, no topo.">' + ICO.voltar + 'Sistema completo</button>' +
        '</div>' +
        '<div class="lado fdAbas" style="--n:' + abas.length + '">' +
          abas.map(a => '<button type="button" data-fda="' + a[0] + '">' + ICO[a[0]] + '<span>' + esc(a[1]) + '</span></button>').join('') + '</div>' +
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
      box.innerHTML = '<button type="button" class="ok fdIc" id="fdInstB" title="Instala o Fim do dia como um aplicativo (ícone próprio, abre numa janela só dele)">' + ICO.instalar + 'Instalar o app</button>';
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
      const j = App.janela('<h2>Instalar o app Fim do dia</h2>' +
        '<p><b>No celular Android (Chrome):</b> menu ⋮ → <i>Adicionar à tela inicial</i> → <i>Instalar</i>.</p>' +
        '<p><b>No iPhone (Safari):</b> botão Compartilhar → <i>Adicionar à Tela de Início</i>.</p>' +
        '<p><b>No computador (Chrome ou Edge):</b> na barra de endereço, o ícone de instalar (um monitor com seta, à direita).</p>' +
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

  // ---------- leitura do relatório (usada pelo Relatório e pela Presença) ----------
  function erroAmigavel(erro) {
    const m = String((erro && (erro.original || erro.message)) || erro || '');
    if (/dia_relatorio|tempo_medio|could not find the function|schema cache/i.test(m)) {
      return 'Isto ainda não está ligado no banco: falta rodar o sql/41-app-fim-do-dia.sql no Supabase (fale com o Adm).';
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
  // 09/12 (Irving): sem a lista de "quem passou" (só números, servidores e demandas) e sem
  // tempo médio (esse fica na aba do Adm).
  async function abaRel(c) {
    const u = (App.ctx() && App.ctx().usuario) || {};
    const hoje = hojeBr();
    const dia = relDia || hoje;
    c.innerHTML = '<div class="card">' +
      '<div class="row" style="align-items:flex-end">' +
        '<div><label for="fdDia" style="margin-top:0">Dia</label><input id="fdDia" type="date" value="' + esc(dia) + '" max="' + esc(hoje) + '"' +
          (u.adm ? '' : ' min="' + esc(menosDias(hoje, 31)) + '"') + ' style="max-width:180px"></div>' +
        '<span style="flex:1"></span>' +
        '<button type="button" class="sec sm fdIc" id="fdAtu" title="Atualizar" aria-label="Atualizar">' + ICO.atu + '</button>' +
        '<button type="button" class="sec sm fdIc" id="fdCopR" title="O texto de sempre (Atendimentos, Taps, Visitas, IPTU, Ligações)">' + ICO.copia + 'Copiar resumo</button>' +
        '<button type="button" class="sec sm fdIc" id="fdCopT" title="Números, servidores e demandas (para mandar no WhatsApp)">' + ICO.copia + 'Copiar relatório</button>' +
        '<button type="button" class="sm fdIc" id="fdImp" title="Abre a página para imprimir ou salvar em PDF">' + ICO.imprime + 'Imprimir</button>' +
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
      copia(relTexto(rel)).then(ok => App.aviso(ok ? 'Relatório copiado.' : 'Não consegui copiar automaticamente.', ok ? 'ok' : 'err'));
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
  }

  function relHtml(r) {
    const tiles = [['Pessoas', r.pessoas || 0], ['Atendimentos', r.atendimentos || 0], ['Administrativos', r.adm || 0],
      ['Psicossociais', r.psico || 0], ['Orientações', r.orientacoes || 0], ['Taps', r.taps || 0],
      ['Visitas', r.visitas || 0], ['IPTU', r.iptu || 0], ['Ligações', r.ligacoes || 0]];
    const estado = r.finalizado
      ? '<p class="sub">Dia finalizado às ' + esc(hora(r.finalizado_em)) + (r.finalizado_por ? ' por ' + esc(r.finalizado_por) : '') +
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
      '</div>';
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
  // 09/12 (Irving): sem a lista de quem passou; só a busca pelo CPF. E, sem internet, o
  // documento fica guardado no aparelho e vai sozinho quando a internet volta (documentos.js).
  function abaDocs(c) {
    c.innerHTML = '<div class="card">' +
      '<h2 style="margin:0 0 4px" class="fdIc">' + ICO.docs + 'Documentos</h2>' +
      '<p class="sub">Fotos ou PDF de até 2 MB (o limite do DATAPREV), ligados ao CPF da pessoa. Ficam 30 dias e depois são apagados sozinhos. ' +
        'Sem internet, o documento fica guardado neste aparelho e sobe sozinho quando a internet voltar.</p>' +
      '<label for="fdCpf">CPF da pessoa</label>' +
      '<div class="row"><input id="fdCpf" class="cresce fdCpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" autocomplete="off">' +
        '<button type="button" class="ok fdIc" id="fdCpfOk" disabled>' + ICO.busca + 'Abrir</button></div>' +
      '<div id="fdOff"></div></div>';
    const i = $('fdCpf'), b = $('fdCpfOk');
    const mask = v => { const d = String(v || '').replace(/\D/g, '').slice(0, 11); return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2'); };
    const vai = () => { const d = i.value.replace(/\D/g, ''); if (d.length === 11) Documentos.abre(d, ''); };
    i.addEventListener('input', () => { i.value = mask(i.value); b.disabled = i.value.replace(/\D/g, '').length !== 11; });
    i.addEventListener('keydown', ev => { if (ev.key === 'Enter') vai(); });
    b.onclick = vai;
    setTimeout(() => { try { i.focus(); } catch (e) { } }, 50);
    desenhaOff();
  }
  /** Os documentos guardados sem internet que ainda esperam para subir. */
  function desenhaOff(n) {
    const box = $('fdOff');
    if (!box || typeof Documentos === 'undefined' || !Documentos.Offline) return;
    if (n === undefined) { Documentos.Offline.quantos().then(desenhaOff); return; }
    box.innerHTML = n ? '<div class="fdEspera fdIc">' + ICO.nuvem + '<span style="flex:1"><b>' + n + ' documento(s)</b> guardado(s) neste aparelho, esperando internet. ' +
        'Vão sozinhos quando a internet voltar (com você logado).</span>' +
        '<button type="button" class="sec sm" id="fdOffEnv">Enviar agora</button></div>' : '';
    const e = $('fdOffEnv');
    if (e) e.onclick = () => Documentos.Offline.enviar(true);
  }
  if (typeof Documentos !== 'undefined' && Documentos.Offline) Documentos.Offline.ouvir(n => desenhaOff(n));

  // ---------- Lista de presença (pela fila) ----------
  async function abaPres(c) {
    c.innerHTML = '<div class="card">' +
      '<h2 style="margin:0 0 6px" class="fdIc">' + ICO.pres + 'Lista de presença</h2>' +
      '<p>A lista sai das <b>pessoas da fila de hoje</b>: quem está aguardando e quem já foi atendido (também depois de finalizar o dia). ' +
        'Quem está classificado como REUNIÃO, ou teve demanda de reunião, já vem marcado. É só preencher o tema, conferir as pessoas e gerar.</p>' +
      '<p class="sub">Não é a lista da Condicionalidade (aquela continua na aba Condicionalidade, com as famílias convocadas).</p>' +
      '<div id="fdPresN" class="sub" style="margin:6px 0 10px"></div>' +
      '<div class="acs"><button type="button" class="ok fdIc" id="fdPres">' + ICO.pres + 'Montar a lista de presença</button></div></div>';
    $('fdPres').onclick = () => { if (typeof Reuniao !== 'undefined') Reuniao.presenca(); };
    try {
      if (!rel || rel.dia !== hojeBr()) await lerRel(hojeBr());
      const ps = rel.lista || [];
      const reu = ps.filter(x => nrm(x.classificacao).indexOf('REUNI') === 0 ||
        (x.atendimentos || []).some(a => (a.demandas || []).some(d => nrm(d).indexOf('REUNI') === 0))).length;
      if ($('fdPresN')) $('fdPresN').textContent = ps.length + ' pessoa(s) na fila de hoje' + (reu ? ', ' + reu + ' de reunião' : '') + '.';
    } catch (erro) { /* sem o número: a lista funciona assim mesmo */ }
  }

  // ---------- Tempo médio (só Adm) ----------
  // 09/12 (Irving): quanto dura o atendimento de cada servidor. Só o Adm vê (o banco também
  // confere) e NÃO entra no relatório do dia.
  let tempoDe = '', tempoAte = '';
  /** A tela de Configurações → Tempo médio de atendimento (só Adm). */
  function abrirTempo(elemento) {
    elemento.innerHTML = App.cfgFaixa('tempomedio') + '<div id="fdTempoTela"></div>';
    App.cfgLiga(elemento);
    abaTempo($('fdTempoTela'));
  }
  function abaTempo(c) {
    const hoje = hojeBr();
    if (!tempoAte) { tempoAte = hoje; tempoDe = hoje; }
    const atalho = (rot, de) => '<button type="button" class="sec sm" data-per="' + de + '">' + rot + '</button>';
    const ini = hoje.slice(0, 8) + '01';
    c.innerHTML = '<div class="card">' +
      '<h2 style="margin:0 0 4px" class="fdIc">' + ICO.tempo + 'Tempo médio de atendimento</h2>' +
      '<p class="sub">Só o Adm vê esta tela. Conta do "Atender" até Finalizar/Encaminhar. Ficam fora: orientações, visitas e lançamentos, ' +
        'linhas da planilha, o que o Finalizar o dia fechou sozinho e atendimentos com mais de 4 horas (esquecidos abertos).</p>' +
      '<div class="row" style="align-items:flex-end">' +
        '<div><label for="fdTde" style="margin-top:0">De</label><input id="fdTde" type="date" value="' + esc(tempoDe) + '" max="' + esc(hoje) + '"></div>' +
        '<div><label for="fdTate" style="margin-top:0">Até</label><input id="fdTate" type="date" value="' + esc(tempoAte) + '" max="' + esc(hoje) + '"></div>' +
        atalho('Hoje', hoje) + atalho('7 dias', menosDias(hoje, 6)) + atalho('Este mês', ini) + atalho('30 dias', menosDias(hoje, 29)) +
      '</div><div id="fdTempo"><p class="sub"><span class="spin"></span>Calculando…</p></div></div>';
    const muda = () => { tempoDe = $('fdTde').value || hoje; tempoAte = $('fdTate').value || hoje; carregaTempo(); };
    $('fdTde').onchange = muda; $('fdTate').onchange = muda;
    c.querySelectorAll('[data-per]').forEach(b => { b.onclick = () => { $('fdTde').value = b.dataset.per; $('fdTate').value = hoje; muda(); }; });
    carregaTempo();
  }
  async function carregaTempo() {
    const box = $('fdTempo');
    if (!box) return;
    box.innerHTML = '<p class="sub"><span class="spin"></span>Calculando…</p>';
    let r;
    try { r = await BD.rpc('tempo_medio_atendimento', { p_de: tempoDe, p_ate: tempoAte }); }
    catch (erro) { box.innerHTML = '<p class="sub">' + esc(erroAmigavel(erro)) + '</p>'; return; }
    if ($('fdTempo')) $('fdTempo').innerHTML = tempoHtml(r);
  }
  function tempoHtml(r) {
    const sv = (r && r.servidores) || [], g = (r && r.geral) || {};
    if (!sv.length) return '<p class="sub">Nenhum atendimento com tempo nesse período.</p>';
    const max = Math.max.apply(null, sv.map(s => s.media || 0).concat([1]));
    const per = r.de === r.ate ? diaBr(r.de) : diaBr(r.de) + ' a ' + diaBr(r.ate);
    return '<div class="fdTiles" style="margin-top:12px">' +
        '<div class="tile"><b>' + esc(minTxt(g.media)) + '</b><span>Média geral</span></div>' +
        '<div class="tile"><b>' + esc(minTxt(g.mediana)) + '</b><span>Atendimento típico</span></div>' +
        '<div class="tile"><b>' + esc(minTxt(g.espera)) + '</b><span>Espera média</span></div>' +
        '<div class="tile"><b>' + esc(g.n || 0) + '</b><span>Atendimentos</span></div>' +
      '</div>' +
      '<table class="fdTab"><thead><tr><th>Servidor · ' + esc(per) + '</th><th>Média</th><th class="fdEsc">Típico</th><th class="fdEsc">Mais longo</th><th class="fdEsc">Espera</th><th>Qtd.</th></tr></thead><tbody>' +
      sv.map(s => '<tr><td>' + esc(s.servidor) +
          '<div class="fdBarra"><i style="width:' + Math.round(100 * (s.media || 0) / max) + '%"></i></div></td>' +
        '<td><b>' + esc(minTxt(s.media)) + '</b></td><td class="fdEsc">' + esc(minTxt(s.mediana)) + '</td><td class="fdEsc">' + esc(minTxt(s.maior)) + '</td>' +
        '<td class="fdEsc">' + esc(minTxt(s.espera)) + '</td><td>' + esc(s.n) + '</td></tr>').join('') +
      '</tbody></table>' +
      '<p class="sub" style="margin-top:8px">"Típico" é a mediana: metade dos atendimentos foi mais rápida que isso (um atendimento muito longo não puxa esse número). ' +
        '"Espera" é da chegada até o "Atender" de quem esse servidor chamou.' +
        (r.fora ? ' ' + r.fora + ' atendimento(s) com mais de 4 horas ficaram fora da conta.' : '') + '</p>';
  }
  /** 7 → "7 min"; 75 → "1h 15min"; vazio → "—". */
  function minTxt(m) {
    if (m === null || m === undefined || isNaN(m)) return '—';
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), x = m % 60;
    return h + 'h' + (x ? ' ' + p2(x) + 'min' : '');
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
  // A cor da barra de cima do celular (e da janela do app instalado) segue o tema
  // 09/12 (Irving: "a base de notificações tem como seguir a cor do app?"): sim. O navegador
  // pinta essa barra com a <meta name="theme-color">; aqui ela recebe a cor do topo do tema
  // aberto (--card) e muda junto quando a pessoa troca de tema.
  // =====================================================================================
  function corDaBarra() {
    try {
      let m = document.querySelector('meta[name="theme-color"]');
      if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'theme-color'); document.head.appendChild(m); }
      const cor = getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#ffffff';
      if (m.getAttribute('content') !== cor) m.setAttribute('content', cor);
    } catch (e) { }
  }
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    corDaBarra();
    // O tema é uma classe no <html> (tema.js): quando ela muda, a barra acompanha.
    new MutationObserver(corDaBarra).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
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
    const celular = ehCelular();
    document.body.classList.toggle('celular', celular);
    if (celular && modoDoEndereco(location.search, guardado)) {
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
    App.registrar({ id: 'fimdia', titulo: 'Fim do dia', pode: () => ehCelular(), abrir: abrir, menu: false });
    App.registrar({ id: 'tempomedio', titulo: 'Tempo médio de atendimento', pode: u => !!(u && u.adm), abrir: abrirTempo, menu: false });
  }

  return { ehCelular, minTxt, ligado: () => ligado, ligar, desligar, aoIr, hojeBr, menosDias, situacao, atdLinha, relTexto, relImpressao, modoDoEndereco };
})();
if (typeof module !== 'undefined') module.exports = FimDia;
