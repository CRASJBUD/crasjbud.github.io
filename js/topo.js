/* =====================================================================================
   topo.js — a barra superior (logo + título), o menu da conta e a medição do topo.
   Igual à de hoje: logo .cmTopo animado, título "CRAS · Atendimento", botão da conta com
   nome e perfil, e um menu (.menu) com o seletor de tema em barrinha e o Sair.
   As alturas da barra e das abas são medidas aqui (--hh/--nh), para nada ficar por baixo.
   ===================================================================================== */
const Topo = (() => {
  const $ = id => document.getElementById(id);

  // Mede a barra superior e a barra de abas e guarda em variáveis CSS (usadas nos "sticky").
  function medeTopo() {
    const h = document.querySelector('header'), n = $('nav'), r = document.documentElement.style;
    if (h) r.setProperty('--hh', h.offsetHeight + 'px');
    if (n) r.setProperty('--nh', n.offsetHeight + 'px');
  }

  function menuFecha() {
    const m = $('menuConta'); if (m) m.classList.add('hide');
    // O painel dos comunicados (triângulo) fecha junto.
    const p = $('avPanel'); if (p) p.classList.add('hide');
  }

  function contaAbre(ev) {
    ev.stopPropagation();
    const m = $('menuConta');
    const estava = m.classList.contains('hide');
    menuFecha();
    if (estava) m.classList.remove('hide');
  }

  // ---------- preferências do menu: aviso sonoro e "Consulta ↔ descrição" (05/12) ----------
  // Iguais às do sistema antigo (somLigado/toggleSom/eloLigado/toggleElo): as duas começam
  // LIGADAS e ficam guardadas nas preferências do usuário (minhas_preferencias), então valem
  // em qualquer computador.
  const ICO_SINO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  const ICO_SINO_OFF = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0M2 2l20 20"/></svg>';

  function pref() { const c = App.ctx(); return (c && c.usuario && c.usuario.preferencias) || {}; }
  function prefGrava(o) {
    const c = App.ctx();
    if (c && c.usuario) c.usuario.preferencias = Object.assign({}, c.usuario.preferencias || {}, o);
    // Se o banco falhar, vale só até recarregar a página (não é grave).
    Promise.resolve().then(() => BD.rpc('minhas_preferencias', { p: o })).catch(() => { });
  }
  function somLigado() { return pref().som !== false; }
  function eloLigado() { return pref().elo !== false; }

  function somBtn() {
    const on = somLigado(), b = $('bSom');
    if (b) {
      b.innerHTML = (on ? ICO_SINO : ICO_SINO_OFF) + (on ? 'Aviso sonoro: ligado' : 'Aviso sonoro: desligado');
      b.title = on ? 'Parado com gente esperando na aba da fila escolhida: 5 toques após 3 min e depois a cada 1 min.' : 'O aviso sonoro está desligado.';
    }
    const l = $('bElo');
    if (l) {
      const ok = eloLigado();
      l.innerHTML = '🔗 Consulta ↔ descrição: ' + (ok ? 'ligadas' : 'separadas');
      l.title = ok ? 'A observação do Formulário de Consulta e a descrição do atendimento andam juntas. Clique para separar.'
        : 'A observação do Formulário de Consulta e a descrição do atendimento estão separadas. Clique para ligar de novo.';
    }
  }
  function toggleSom() {
    const v = !somLigado();
    prefGrava({ som: v });
    somBtn();
    App.aviso(v ? 'Aviso sonoro ligado.' : 'Aviso sonoro desligado.', 'ok');
    if (v) ping(3);
  }
  function toggleElo() {
    const v = !eloLigado();
    prefGrava({ elo: v });
    somBtn();
    document.dispatchEvent(new CustomEvent('cras-elo'));   // a Minha área redesenha o botão dela
    App.aviso(v ? 'Consulta e descrição do atendimento: ligadas (o que escreve numa vai para a outra).'
      : 'Consulta e descrição do atendimento: separadas (cada uma no seu lugar).', 'ok');
  }

  // O som: bipes de 880 Hz feitos pelo próprio navegador (sem arquivo de áudio), como o ping3
  // do antigo. O navegador só deixa tocar depois que a pessoa clicou ou digitou na página,
  // por isso o áudio é "liberado" a cada interação.
  let ac = null, ultAt = Date.now(), ultPing = 0, nPing = 0;
  function audioLiberar() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { }
  }
  function ping(n) {
    try {
      audioLiberar();
      if (!ac) return;
      Array.from({ length: n || 3 }, (_, i) => i * .35).forEach(t => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.35, ac.currentTime + t + .02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + .25);
        o.connect(g); g.connect(ac.destination);
        o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .3);
      });
    } catch (e) { }
  }

  /** A regra do antigo (função pura, testada no Node): toca quando o som está ligado, a
   *  pessoa não tem atendimento aberto, está parada há 3 min ou mais, há gente aguardando na
   *  aba da fila escolhida e já passou 1 min do último aviso (o 1º não espera). */
  function deveTocar(o) {
    return !!(o.som && !o.atendendo && o.parado >= 180000 && o.aguardando > 0 &&
      o.agora - (o.ultPing || 0) >= (o.nPing ? 60000 : 0));
  }
  function somVerifica() {
    // "const Fila" de outro arquivo não vira window.Fila: por isso o typeof.
    if (!App.ctx() || typeof Fila === 'undefined' || !Fila.aguardandoNaAba) return;
    const agora = Date.now();
    const atendendo = typeof Atendimento !== 'undefined' && !!Atendimento.ativoId();
    if (deveTocar({ som: somLigado(), atendendo: atendendo, parado: agora - ultAt, aguardando: Fila.aguardandoNaAba(),
      agora: agora, ultPing: ultPing, nPing: nPing })) {
      ultPing = agora; nPing++;
      ping(5);
    }
  }

  // Preenche o botão da conta e o menu (nome, perfil, tema, Configurações só para Adm).
  function desenhaConta(u) {
    $('quem').textContent = u.nome;
    $('quemP').textContent = u.perfil;
    $('bTema').innerHTML = Tema.btnHtml();
    $('bMenuCfg').classList.toggle('hide', !u.adm);
    somBtn();
  }

  let ligado = false;
  function iniciar() {
    if (!ligado) {
      ligado = true;
      $('bConta').addEventListener('click', contaAbre);
      $('bMenuEu').addEventListener('click', () => { menuFecha(); App.ir('minha'); });   // Minha área (parte 6b)
      // Comunicados e orientações (parte 8b): a página de consulta (e o Adm publica/gerencia).
      // 07/12: Comunicados, Trocar senha, Consulta ↔ descrição e Sugestões foram para a Minha área
      // (minha-area.js); "Falta lançar" foi para Configurações. Os ifs abaixo deixam o topo funcionar
      // mesmo sem esses botões no menu.
      if ($('bMenuCom')) $('bMenuCom').addEventListener('click', () => { menuFecha(); App.ir('com'); });
      if ($('bMenuSenha')) $('bMenuSenha').addEventListener('click', () => { menuFecha(); Conta.trocarSenha(); });
      $('bMenuCfg').addEventListener('click', () => { menuFecha(); App.ir('usuarios'); }); // abre na 1ª parte (Usuários), como hoje
      $('bMenuSobre').addEventListener('click', () => { menuFecha(); App.ir('sobre'); });   // Sobre o sistema (sobre.js)
      if ($('bMenuPend')) $('bMenuPend').addEventListener('click', () => { menuFecha(); App.ir('pendencias'); });   // Falta lançar na planilha (pendencias.js, 07/12)
      // Aviso sonoro e "Consulta ↔ descrição": o menu fica aberto (dá para ver o texto mudar).
      $('bSom').addEventListener('click', ev => { ev.stopPropagation(); toggleSom(); });
      if ($('bElo')) $('bElo').addEventListener('click', ev => { ev.stopPropagation(); toggleElo(); });
      // Comunicados (triângulo), anotações (📝) e sugestões (💡), parte 8b.
      $('bAv').addEventListener('click', ev => {
        ev.stopPropagation();
        menuFecha();
        if (typeof Comunicados !== 'undefined') Comunicados.abre();
      });
      $('bNota').addEventListener('click', ev => {
        ev.stopPropagation();
        menuFecha();
        if (typeof Anotacoes !== 'undefined') Anotacoes.abre();
      });
      if ($('bSug')) $('bSug').addEventListener('click', () => { menuFecha(); App.ir('sug'); });
      // Documentos da pessoa e Links úteis (parte 8d). Sem CPF, a janela dos documentos pede.
      $('bDocs').addEventListener('click', () => { menuFecha(); if (typeof Documentos !== 'undefined') Documentos.abre('', ''); });
      $('bLinks').addEventListener('click', () => { menuFecha(); if (typeof Links !== 'undefined') Links.abre(); });
      // Qualquer mexida na página zera o "parado" e libera o áudio.
      ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'].forEach(t => document.addEventListener(t, () => {
        ultAt = Date.now(); ultPing = 0; nPing = 0; audioLiberar();
      }, { passive: true, capture: true }));
      setInterval(somVerifica, 10000);
      // Tema: um clique na barrinha escolhe.
      $('bTema').addEventListener('click', ev => {
        const b = ev.target.closest('[data-tema]');
        if (!b) return;
        Tema.escolhe(b.dataset.tema);
        // Redesenha a barrinha para o contorno grosso ir para o tema escolhido.
        $('bTema').innerHTML = Tema.btnHtml();
      });
      // Fecha o menu ao clicar fora dele (e fora do botão da conta); idem o painel dos comunicados.
      document.addEventListener('click', ev => {
        const m = $('menuConta');
        if (m && !m.classList.contains('hide') && !m.contains(ev.target) && !ev.target.closest('#bConta')) m.classList.add('hide');
        const p = $('avPanel');
        if (p && !p.classList.contains('hide') && !p.contains(ev.target) && !ev.target.closest('#bAv')) p.classList.add('hide');
      });
      window.addEventListener('resize', medeTopo);
      // O símbolo do topo repete a animação de entrada a cada 30 s (parada se a aba está escondida).
      setInterval(() => {
        const e = document.querySelector('.cmTopo');
        if (!e || document.hidden) return;
        e.classList.remove('cm-intro');
        void e.offsetWidth;
        e.classList.add('cm-intro');
      }, 30000);
    }
    medeTopo();
    // Parte 8b: o triângulo dos comunicados e as anotações começam a funcionar depois do login.
    if (typeof Comunicados !== 'undefined') Comunicados.iniciar();
    if (typeof Anotacoes !== 'undefined') Anotacoes.iniciar();
    // Refaz a animação de entrada do logo (a marca estava escondida até o login).
    const topo = document.querySelector('.cmTopo');
    if (topo) { topo.classList.remove('cm-intro'); void topo.offsetWidth; topo.classList.add('cm-intro'); }
  }

  return { iniciar, medeTopo, desenhaConta, menuFecha, eloLigado, toggleElo, somLigado, deveTocar };
})();
