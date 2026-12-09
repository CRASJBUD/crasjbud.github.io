/* =====================================================================================
   app.js — o "esqueleto" do sistema depois do login:
     • a barra de abas (cada tela se registra com App.registrar);
     • ferramentas comuns a todas as telas: aviso (toast), janela (modal), confirmar, formulário.
   Cada tela fica no seu arquivo (usuarios.js, configuracoes.js…) e só chama App.algumaCoisa().
   Por quê: no sistema antigo tudo morava num HTML gigante; aqui cada tela é pequena e independente.
   ===================================================================================== */
const App = (() => {
  const $ = id => document.getElementById(id);
  const vistas = [];   // { id, titulo, pode(usuario), abrir(elemento, ctx) }
  let ctx = null, atual = '';

  // ---------- telas ----------
  // A tela chama isto no próprio arquivo. "pode" decide se a aba aparece para o usuário (ex.: só Adm).
  // Lembrete: esconder a aba é só conforto; quem protege de verdade são as regras do banco.
  function registrar(v) { vistas.push(v); }

  // 09/12 (app "Fim do dia"): a primeira tela depois do login. Normalmente é o Início; aberto
  // pelo app instalado (ou no modo Fim do dia), o fim-do-dia.js troca para a tela dele.
  let inicio = 'atendimento';
  function definirInicio(id) { inicio = id || 'atendimento'; }

  function abrir(c) {
    ctx = c;
    desenhaNav();
    ir(atual && vistas.some(v => v.id === atual && v.pode(ctx.usuario)) ? atual : inicio);
  }

  function desenhaNav() {
    // Início/Atendimento é sempre a primeira aba, à esquerda; as outras seguem na ordem em que foram registradas.
    const minhas = vistas.filter(v => v.menu !== false && v.pode(ctx.usuario))
      .sort((a, b) => (b.id === 'atendimento') - (a.id === 'atendimento'));
    $('nav').innerHTML = minhas.map(v => '<button type="button" data-v="' + v.id + '">' + esc(v.titulo) + '</button>').join('');
    navN = minhas.length;
    $('nav').querySelectorAll('button').forEach(b => b.addEventListener('click', () => ir(b.dataset.v)));
    navMostra();
  }
  // Com uma aba só (Início), a barra some; mas numa tela fora da barra (Formulários, Configurações)
  // ela aparece, para o "Início" levar de volta.
  let navN = 0;
  function navMostra() {
    const fora = atual && !$('nav').querySelector('[data-v="' + atual + '"]');
    $('nav').classList.toggle('hide', navN < 2 && !fora);
    if (typeof Topo !== 'undefined' && Topo.medeTopo) Topo.medeTopo();
  }

  // "dados" é um contexto extra que a tela pode receber (ex.: qual chegada triar).
  function ir(id, dados) {
    const v = vistas.find(x => x.id === id && x.pode(ctx.usuario));
    if (!v) return;
    atual = id;
    $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === id));
    navMostra();
    let el = $('vista');
    el.innerHTML = '';
    // 07/12 (Irving): a Minha área virou um lugar só, com uma faixa no alto que troca entre
    // Meus dados, Minha estatística, Comunicados e orientações e Sugestões e bugs. A faixa é
    // posta aqui, em volta da tela, para cada tela continuar igual (recebe a caixa de baixo).
    if (MINHA.some(t => t[0] === id)) {
      el.innerHTML = faixa(MINHA, id) + '<div></div>';
      faixaLiga(el);
      el = el.lastElementChild;
    }
    v.abrir(el, ctx, dados);
    // A gaveta fica do lado Histórico quando a tela é do Histórico (Formulários…).
    if (typeof Fila !== 'undefined' && Fila.vista) Fila.vista(id);
    // Saindo da ficha, a faixa amarela volta a mostrar "Abrir".
    if (typeof Fila !== 'undefined' && Fila.desenhaFaixa) Fila.desenhaFaixa();
    // Foi para outra aba (Usuários, Configurações…): já não está triando ninguém.
    if (id !== 'atendimento' && typeof Fila !== 'undefined' && Fila.emTriagem) Fila.emTriagem(null);
    // O botão do topo do modo Fim do dia muda o texto conforme a tela aberta (fim-do-dia.js).
    if (typeof FimDia !== 'undefined' && FimDia.aoIr) FimDia.aoIr(id);
  }

  // ---------- Configurações (só Adm): Usuários e Ajustes juntos, como hoje ----------
  // As duas telas não ficam na barra de abas; abrem pelo menu da conta → Configurações.
  // Esta faixa, no alto das duas, troca de uma para a outra.
  // 07/12 (Irving): "Falta lançar na planilha" saiu do menu da conta e veio para cá.
  const CFG_TELAS = [['usuarios', 'Usuários e assinaturas'], ['config', 'Ajustes do sistema'], ['pendencias', 'Falta lançar na planilha'], ['tempomedio', 'Tempo médio de atendimento']];
  // A Minha área (07/12): as telas pessoais juntas.
  const MINHA = [['minha', 'Meus dados'], ['estatistica', 'Minha estatística'], ['com', 'Comunicados e orientações'], ['sug', 'Sugestões e bugs']];
  // A faixa de botões no alto (classe .lado, a mesma da gaveta da fila). Só as telas que a pessoa pode abrir.
  function faixa(telas, atualId) {
    const u = ctx && ctx.usuario;
    const ok = telas.filter(t => vistas.some(v => v.id === t[0] && (!u || v.pode(u))));
    return '<div class="lado faixaG" style="grid-template-columns:repeat(' + ok.length + ',1fr)">' +
      ok.map(t => '<button type="button" data-cfgv="' + t[0] + '"' + (t[0] === atualId ? ' class="on"' : '') + '>' + t[1] + '</button>').join('') +
      '</div>';
  }
  function faixaLiga(raiz) {
    raiz.querySelectorAll('[data-cfgv]').forEach(b => b.addEventListener('click', () => { if (b.dataset.cfgv !== atual) ir(b.dataset.cfgv); }));
  }
  function cfgFaixa(atualId) { return faixa(CFG_TELAS, atualId); }
  function cfgLiga(raiz) { faixaLiga(raiz); }

  // ---------- texto seguro ----------
  // Todo texto vindo do banco passa por aqui antes de ir para o HTML (evita que um nome com "<" quebre a tela).
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- aviso rápido embaixo da tela ----------
  let avisoT = null;
  function aviso(txt, tipo) {
    let el = $('aviso');
    if (!el) { el = document.createElement('div'); el.id = 'aviso'; document.body.appendChild(el); }
    el.className = 'aviso ' + (tipo || 'ok');
    el.textContent = txt;
    el.classList.remove('hide');
    clearTimeout(avisoT);
    avisoT = setTimeout(() => el.classList.add('hide'), tipo === 'err' ? 6000 : 3000);
  }

  // ---------- carregando (igual ao sistema antigo) ----------
  // 07/12 (Irving: "o loading do sistema antigo não foi copiado"): depois de 0,25 s esperando,
  // aparece a barra fina do topo E o símbolo do CRAS animado no canto de baixo, e a tela fica
  // "ocupada" (cursor de proibido, cliques bloqueados) para ninguém sair apertando tudo enquanto o
  // banco responde. Os 0,25 s evitam piscar nas respostas rápidas. As janelas abertas (.modal)
  // continuam clicáveis: uma confirmação pedida no meio da tarefa não fica presa.
  // Trava de segurança, como no antigo: solta sozinho depois de 45 s.
  let ocupados = 0, ocupT = null, ocupS = null;
  function mostraOcupado(on) {
    $('carreg').classList.toggle('hide', !on);
    const p = $('carregP');
    if (p) p.classList.toggle('hide', !on);
    document.documentElement.classList.toggle('ocupado', on);
  }
  function ocupado(sim) {
    ocupados = Math.max(0, ocupados + (sim ? 1 : -1));
    clearTimeout(ocupT);
    if (ocupados > 0) {
      ocupT = setTimeout(() => { if (ocupados > 0) mostraOcupado(true); }, 250);
      if (!ocupS) ocupS = setTimeout(() => { ocupados = 0; ocupS = null; mostraOcupado(false); }, 45000);
    } else {
      mostraOcupado(false);
      clearTimeout(ocupS);
      ocupS = null;
    }
  }
  // Roda uma tarefa com a barra ligada e mostra o erro (já em português) se der errado. Devolve o resultado ou undefined.
  async function tarefa(fn, msgOk) {
    ocupado(true);
    try {
      const r = await fn();
      if (msgOk) aviso(msgOk, 'ok');
      return r;
    } catch (e) {
      aviso(e.message || String(e), 'err');
      return undefined;
    } finally {
      ocupado(false);
    }
  }

  // ---------- tela travada com "carregando" ----------
  // 07/12 (pedido do Irving): na troca de senha a pessoa clicava de novo ou fechava a janela antes
  // da resposta chegar. Isto cobre a tela inteira (usa o mesmo fundo da janela, .modal) com a marca
  // do CRAS fazendo a "onda" de carregando e um texto. Nada fecha com Esc nem com clique fora.
  // Devolve uma função: chame-a para destravar (sempre num finally, para nunca ficar preso).
  function bloquear(texto) {
    const fundo = document.createElement('div');
    fundo.className = 'modal';
    fundo.style.zIndex = '200';   // por cima de qualquer janela aberta
    fundo.innerHTML = '<div class="mbox" role="alertdialog" aria-busy="true" style="text-align:center;max-width:320px">' +
      '<span class="cmarca cm-load" data-marca style="--w:90px"></span>' +
      '<p style="margin:12px 0 0">' + esc(texto || 'Aguarde…') + '</p></div>';
    document.body.appendChild(fundo);
    if (typeof Marca !== 'undefined') Marca.desenhar(fundo);
    // Tira o foco do botão clicado: Enter não dispara de novo enquanto espera.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    ocupado(true);
    let solto = false;
    return () => { if (solto) return; solto = true; ocupado(false); fundo.remove(); };
  }

  // ---------- janela (modal) ----------
  // Devolve { el, fechar }. Fecha com Esc ou clicando fora. "lg" = janela larga.
  // "fixa" = não fecha com Esc nem clicando fora (o formulário é longo: fechar sem querer
  // perderia o que a pessoa digitou). Nada muda para as outras janelas.
  function janela(html, lg, fixa) {
    const fundo = document.createElement('div');
    fundo.className = 'modal';
    fundo.innerHTML = '<div class="mbox' + (lg ? ' lg' : '') + '" role="dialog">' + html + '</div>';
    document.body.appendChild(fundo);
    let tecla = null;
    const fechar = () => { if (tecla) document.removeEventListener('keydown', tecla); fundo.remove(); };
    if (!fixa) {
      tecla = ev => { if (ev.key === 'Escape') fechar(); };
      document.addEventListener('keydown', tecla);
      fundo.addEventListener('mousedown', ev => { if (ev.target === fundo) fechar(); });
    }
    const primeiro = fundo.querySelector('input:not([disabled]),select:not([disabled]),textarea');
    if (primeiro) setTimeout(() => primeiro.focus(), 30);
    return { el: fundo.querySelector('.mbox'), fechar };
  }

  // Pergunta sim/não. Devolve uma Promise com true/false.
  function confirmar(pergunta, rotuloSim, perigo) {
    return new Promise(ok => {
      const j = janela('<p>' + esc(pergunta) + '</p><div class="row fim"><button type="button" class="sec" data-n>Cancelar</button>' +
        '<button type="button" class="' + (perigo ? 'dang' : '') + '" data-s>' + esc(rotuloSim || 'Confirmar') + '</button></div>');
      j.el.querySelector('[data-n]').onclick = () => { j.fechar(); ok(false); };
      j.el.querySelector('[data-s]').onclick = () => { j.fechar(); ok(true); };
    });
  }

  // ---------- formulário simples ----------
  // campos: [{ k, rot, tipo: 'texto'|'num'|'sel'|'cb'|'senha'|'area'|'json', ops: [[valor, rótulo]], dis, dica, larg: 2|3 }]
  // Devolve o HTML; para ler, use lerForm(elemento, campos).
  function formHtml(campos, v) {
    v = v || {};
    return '<div class="g2">' + campos.map(c => {
      const id = 'f_' + c.k, val = v[c.k], dis = c.dis ? ' disabled' : '';
      const dica = c.dica ? '<div class="dica">' + esc(c.dica) + '</div>' : '';
      const cls = c.larg === 2 ? ' class="s2"' : '';
      if (c.tipo === 'cb') {
        return '<div' + cls + '><label class="cb"><input type="checkbox" id="' + id + '"' + (val ? ' checked' : '') + dis + '> ' + esc(c.rot) + '</label>' + dica + '</div>';
      }
      let campo;
      if (c.tipo === 'sel') {
        campo = '<select id="' + id + '"' + dis + '>' + c.ops.map(o => '<option value="' + esc(o[0]) + '"' + (String(val === null || val === undefined ? '' : val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
      } else if (c.tipo === 'area' || c.tipo === 'json') {
        const t = c.tipo === 'json' ? JSON.stringify(val === undefined ? null : val, null, 1) : (val || '');
        campo = '<textarea id="' + id + '" rows="3"' + dis + '>' + esc(t) + '</textarea>';
      } else {
        const tp = c.tipo === 'num' ? 'number' : c.tipo === 'senha' ? 'text' : 'text';
        campo = '<input id="' + id + '" type="' + tp + '" value="' + esc(val === null || val === undefined ? '' : val) + '"' + dis +
          (c.tipo === 'senha' ? ' autocomplete="new-password"' : '') + '>';
      }
      return '<div' + cls + '><label for="' + id + '">' + esc(c.rot) + '</label>' + campo + dica + '</div>';
    }).join('') + '</div>';
  }

  function lerForm(el, campos) {
    const o = {};
    campos.forEach(c => {
      const i = el.querySelector('#f_' + c.k);
      if (!i) return;
      if (c.tipo === 'cb') o[c.k] = i.checked;
      else if (c.tipo === 'num') o[c.k] = i.value === '' ? null : Number(i.value);
      else if (c.tipo === 'json') {
        try { o[c.k] = JSON.parse(i.value); } catch (e) { throw new Error('O valor de "' + c.rot + '" não é válido.'); }
      } else o[c.k] = i.value.trim();
    });
    return o;
  }

  // ---------- erros inesperados vão para o log (o Adm vê em Configurações → Log) ----------
  // Por quê: no sistema antigo os erros da tela sumiam e ninguém sabia. Aqui ficam registrados.
  // Cuidados: o mesmo erro só uma vez a cada 5 min e no máximo 20 por página aberta (não enche o log);
  // sem login não dá para gravar (o banco exige sessão), então só registra depois de entrar.
  const errosVistos = {};
  let errosConta = 0;
  function logErro(onde, msg) {
    try {
      if (!ctx || !BD.carregou) return;
      const chave = onde + '|' + msg, agora = Date.now();
      if (errosVistos[chave] && agora - errosVistos[chave] < 300000) return;
      if (++errosConta > 20) return;
      errosVistos[chave] = agora;
      BD.rpc('log_registrar', { p_acao: 'ERRO_TELA', p_alvo: String(onde).slice(0, 200),
        p_detalhe: (String(msg) + ' | versão ' + CFG.VERSAO + ' | ' + navigator.userAgent).slice(0, 1000) }).catch(() => { });
    } catch (e) { /* registrar o erro nunca pode causar outro erro */ }
  }
  window.addEventListener('error', ev => logErro((ev.filename || '').split('/').pop() + ':' + (ev.lineno || ''), ev.message || ev.error));
  window.addEventListener('unhandledrejection', ev => logErro('promessa', (ev.reason && (ev.reason.stack || ev.reason.message)) || ev.reason));

  return { registrar, definirInicio, abrir, ir, esc, aviso, ocupado, tarefa, bloquear, janela, confirmar, formHtml, lerForm, logErro, cfgFaixa, cfgLiga, ctx: () => ctx, atual: () => atual };
})();

/* A tela "Início" e a "Atendimento" são uma só: sem atendimento aberto mostra o Início
   (boas-vindas), com atendimento mostra a ficha. Fica em atendimento.js. */
