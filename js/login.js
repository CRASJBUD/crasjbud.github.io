/* =====================================================================================
   login.js — tela de login, troca de senha obrigatória, "esqueci a senha", tema, sair.
   E o esboço do "início" depois de entrar (a fila e o atendimento entram na parte 2).
   ===================================================================================== */
const Login = (() => {
  const $ = id => document.getElementById(id);
  let ctx = null; // o que veio do banco no entrar(): { usuario, config, hoje }

  // ---------- utilidades ----------
  function msg(id, txt, tipo) {
    const el = $(id);
    el.textContent = txt || '';
    el.className = 'msg ' + (tipo || 'err') + (txt ? '' : ' hide');
  }
  // Enquanto espera o banco: barra no topo, botões travados (evita clique duplo) e, se quiser, a marca em "onda".
  function ocupado(sim, comMarca) {
    $('carreg').classList.toggle('hide', !sim);
    document.querySelectorAll('#telaLogin button').forEach(b => { b.disabled = sim; });
    if (comMarca !== false) Marca.modo($('marcaLogin'), sim ? 'load' : '');
  }
  // O olho da senha. Com a senha à mostra, o olho aparece riscado (o desenho troca, e o
  // título também, para quem usa leitor de tela).
  const OLHO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OLHO_RISCADO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';
  function olho(b, ver) {
    $(b.dataset.ver).type = ver ? 'text' : 'password';
    b.innerHTML = ver ? OLHO_RISCADO : OLHO;
    b.title = ver ? 'Esconder a senha' : 'Mostrar a senha';
    b.setAttribute('aria-label', b.title);
  }
  function mostraForm(id) {
    // Ao trocar de formulário, as senhas voltam a ficar escondidas.
    document.querySelectorAll('[data-ver]').forEach(b => olho(b, false));
    ['fEntrar', 'fTrocar', 'fEsqueci'].forEach(f => $(f).classList.toggle('hide', f !== id));
  }

  // ---------- tema (o seletor em barrinha fica no menu da conta; aqui só se aplica) ----------
  function aplicaTema(t) { Tema.aplica(t); }

  // ---------- bloqueio só na tela depois de muitos erros (o limite de verdade é o do Supabase) ----------
  function chaveTent(l) { return 'cras_tent_' + String(l).trim().toLowerCase(); }
  function lerTent(l) { try { return JSON.parse(localStorage.getItem(chaveTent(l)) || '{}'); } catch (e) { return {}; } }
  function gravarTent(l, o) { try { localStorage.setItem(chaveTent(l), JSON.stringify(o)); } catch (e) { } }
  function bloqueadoAte(l) { const o = lerTent(l); return o.ate && o.ate > Date.now() ? o.ate : 0; }
  // Devolve quantas tentativas ainda restam (0 = acabou de bloquear).
  function errou(l) {
    const o = lerTent(l);
    o.n = (o.n || 0) + 1;
    if (o.n >= CFG.LOGIN_TENTATIVAS) { o.n = 0; o.ate = Date.now() + CFG.LOGIN_ESPERA_MIN * 60000; gravarTent(l, o); return 0; }
    gravarTent(l, o);
    return CFG.LOGIN_TENTATIVAS - o.n;
  }
  function acertou(l) { try { localStorage.removeItem(chaveTent(l)); } catch (e) { } }
  function hora(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  // ---------- entrar ----------
  async function aoEntrar(ev) {
    ev.preventDefault();
    const l = $('usuario').value.trim(), s = $('senha').value;
    if (!l || !s) return msg('mEntrar', 'Preencha usuário e senha.');
    const b = bloqueadoAte(l);
    if (b) return msg('mEntrar', 'Muitas tentativas erradas. Espere até ' + hora(b) + ' ou peça ao Adm para conferir a sua senha.');
    msg('mEntrar', '');
    ocupado(true);
    try {
      const c = await BD.entrar(l, s);
      acertou(l);
      $('senha').value = '';
      abrir(c, true);
    } catch (e) {
      if (e.credenciais) {
        const resta = errou(l);
        msg('mEntrar', resta ? e.message + (resta <= 2 ? ' Restam ' + resta + ' tentativa(s).' : '')
          : 'Muitas tentativas erradas. Espere ' + CFG.LOGIN_ESPERA_MIN + ' min ou peça ao Adm para conferir a sua senha.');
      } else {
        msg('mEntrar', e.message);
      }
    } finally {
      ocupado(false);
    }
  }

  // Depois do login (novo=true) ou ao reabrir a página com a sessão guardada (novo=false).
  function abrir(c, novo) {
    ctx = c;
    const pref = (c.usuario && c.usuario.preferencias) || {};
    if (pref.tema !== undefined) aplicaTema(pref.tema);
    Sessao.iniciar(c.config, novo, venceu);
    if (c.usuario.trocar_senha) {
      msg('mTrocar', '');
      mostraForm('fTrocar');
      $('nova1').focus();
    } else {
      mostraApp();
    }
  }

  // A sessão venceu (20 min parado ou 6 h): sai e volta para o login com o motivo.
  async function venceu(m) {
    await BD.sair();
    voltaLogin(m, 'info');
  }

  async function sair() {
    Sessao.parar();
    // 08/12: o cronômetro do ICOM é de quem saiu; a próxima conta não herda (só no "Sair";
    // se a sessão venceu, é a mesma pessoa que volta e o cronômetro continua).
    try { sessionStorage.removeItem('cras_icom'); } catch (e) { }
    ocupado(true, false);
    await BD.sair();
    ocupado(false, false);
    voltaLogin('Você saiu do sistema.', 'info');
  }

  // 08/12 (Irving: "se trocar de uma conta psico para um adm rápido, aparecem informações dos
  // pareceres no histórico; ao atualizar a página sumiu"): cada tela guarda o que já buscou
  // (listas, histórico…) na memória da página, e isso sobrava para a conta seguinte. Agora, se
  // alguém já tinha entrado nesta página, sair recarrega a página inteira (memória limpa) e o
  // aviso ("Você saiu do sistema", "sessão venceu"…) aparece depois de recarregar.
  let jaEntrou = false;
  const CHAVE_MSG = 'cras_login_msg';
  function voltaLogin(m, tipo) {
    if (jaEntrou) {
      try { sessionStorage.setItem(CHAVE_MSG, JSON.stringify({ m: m || '', tipo: tipo || '' })); } catch (e) { }
      location.reload();
      return;
    }
    ctx = null;
    if (typeof Fila !== 'undefined') Fila.parar();
    if (typeof Topo !== 'undefined') Topo.menuFecha();
    $('telaApp').classList.add('hide');
    $('telaLogin').classList.remove('hide');
    mostraForm('fEntrar');
    msg('mEntrar', m || '', tipo);
    Marca.modo($('marcaLogin'), 'intro');
    $('usuario').focus();
  }

  // ---------- senha nova obrigatória ----------
  function confereSenha(a, b) {
    if (a.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (a !== b) return 'As duas senhas não são iguais.';
    return '';
  }
  async function aoTrocar(ev) {
    ev.preventDefault();
    const a = $('nova1').value, b = $('nova2').value, erro = confereSenha(a, b);
    if (erro) return msg('mTrocar', erro);
    ocupado(true);
    // 07/12: trava a tela inteira com "carregando" até o Supabase responder.
    const solta = App.bloquear('Salvando a senha nova…');
    try {
      await BD.trocarSenha(a);
      $('nova1').value = ''; $('nova2').value = '';
      ctx.usuario.trocar_senha = false;
      mostraApp();
    } catch (e) {
      msg('mTrocar', e.message);
    } finally {
      solta();
      ocupado(false);
    }
  }

  // ---------- esqueci a senha (pelo ajudante do Apps Script) ----------
  let esqPasso = 'A';
  function abreEsqueci() {
    esqPasso = 'A';
    $('esqUsuario').value = $('usuario').value.trim();
    $('esqA').classList.remove('hide'); $('esqB').classList.add('hide');
    msg('mEsqueci', CFG.AJUDANTE_URL ? '' : 'Por enquanto, peça ao Adm para redefinir a sua senha.', 'info');
    mostraForm('fEsqueci');
    $('esqUsuario').focus();
  }
  async function aoEsqueci(ev) {
    ev.preventDefault();
    const l = $('esqUsuario').value.trim();
    if (!l) return msg('mEsqueci', 'Digite o seu usuário.');
    ocupado(true);
    // 07/12: o ajudante do Google pode levar alguns segundos: a tela fica travada até responder.
    const solta = App.bloquear(esqPasso === 'A' ? 'Enviando o código…' : 'Trocando a senha…');
    try {
      if (esqPasso === 'A') {
        await BD.ajudante('senhaPedirCodigo', { login: l });
        esqPasso = 'B';
        $('esqA').classList.add('hide'); $('esqB').classList.remove('hide');
        // Mesma mensagem com ou sem e-mail cadastrado: assim ninguém descobre quais usuários existem.
        msg('mEsqueci', 'Se o usuário tiver e-mail cadastrado, o código foi enviado. Confira também o spam.', 'info');
        $('esqCodigo').focus();
      } else {
        const cod = $('esqCodigo').value.replace(/\D/g, ''), a = $('esqNova1').value, b = $('esqNova2').value;
        if (cod.length !== 6) { msg('mEsqueci', 'O código tem 6 números.'); return; }
        const erro = confereSenha(a, b);
        if (erro) { msg('mEsqueci', erro); return; }
        await BD.ajudante('senhaComCodigo', { login: l, codigo: cod, senha: a });
        ['esqCodigo', 'esqNova1', 'esqNova2'].forEach(i => { $(i).value = ''; });
        $('usuario').value = l;
        voltaLogin('Senha trocada. Entre com a senha nova.', 'ok');
      }
    } catch (e) {
      msg('mEsqueci', e.message);
    } finally {
      solta();
      ocupado(false);
    }
  }

  // ---------- depois de entrar: o cabeçalho e as telas (app.js) ----------
  function mostraApp() {
    const u = ctx.usuario;
    $('telaLogin').classList.add('hide');
    $('telaApp').classList.remove('hide');
    jaEntrou = true;
    App.abrir(ctx);
    if (typeof Topo !== 'undefined') { Topo.desenhaConta(u); Topo.iniciar(); }
    if (typeof Fila !== 'undefined') Fila.iniciar();
    // 07/12 (Irving): a mensagem de boas-vindas à versão 2.0 saiu (não abre mais ao entrar).
  }

  // 07/12 (Irving): o aviso da troca de sistema na tela de login saiu (a troca já passou).
  /** O dia de hoje em Brasília, 'aaaa-mm-dd' (o computador pode estar com outro fuso). */
  function hojeBr(agora) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora || new Date()); }
    catch (e) { const d = agora || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  }

  // A abertura (igual à do antigo): cobre a tela com o símbolo e "Preparando o sistema…"
  // enquanto a sessão guardada volta. Some com um esmaecer.
  function abertura(on) { const a = $('abertura'); if (a) a.classList.toggle('sumir', !on); }

  // ---------- começo ----------
  async function iniciar() {
    Marca.desenhar();
    // Embaixo do login aparece "versão 2.0"; a versão técnica da tela (CFG.VERSAO) fica no
    // passar do mouse e na tela Sobre, para conferir se a pessoa está com a tela atualizada.
    $('versao').textContent = 'versão ' + (typeof Sobre !== 'undefined' ? Sobre.NOME_VERSAO : CFG.VERSAO);
    $('versao').title = 'Versão da tela: ' + CFG.VERSAO;
    aplicaTema(Tema.atual());
    // O aviso que ficou guardado ao sair (a página recarregou: ver voltaLogin).
    let guardado = null;
    try { guardado = JSON.parse(sessionStorage.getItem(CHAVE_MSG) || 'null'); sessionStorage.removeItem(CHAVE_MSG); } catch (e) { }
    if (guardado && guardado.m) msg('mEntrar', guardado.m, guardado.tipo);

    $('fEntrar').addEventListener('submit', aoEntrar);
    $('fTrocar').addEventListener('submit', aoTrocar);
    $('fEsqueci').addEventListener('submit', aoEsqueci);
    $('bEsqueci').addEventListener('click', abreEsqueci);
    $('bVoltar').addEventListener('click', () => voltaLogin(''));
    document.querySelectorAll('[data-sair]').forEach(b => b.addEventListener('click', sair));
    // Botão do olho: mostra/esconde a senha.
    document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => {
      olho(b, $(b.dataset.ver).type === 'password');
    }));

    if (!BD.carregou) return msg('mEntrar', 'Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.');
    if (/COLE-AQUI/.test(CFG.SUPABASE_URL + CFG.SUPABASE_CHAVE_PUBLICA)) {
      return msg('mEntrar', 'Falta configurar o js/config.js (endereço e chave pública do Supabase).');
    }
    // Ficou parado demais com a página fechada? Sai antes de reabrir.
    const m = Sessao.venceu();
    if (m) { Sessao.parar(); await BD.sair(); return msg('mEntrar', m, 'info'); }
    // Sessão guardada no navegador: entra direto (sem pedir a senha de novo).
    // Só mostra a abertura se TEM sessão guardada (sem ela, a tela de login aparece na hora).
    const temSessao = BD.temSessaoGuardada ? BD.temSessaoGuardada() : true;
    ocupado(true, false);
    if (temSessao) abertura(true);
    try {
      const c = await BD.retomar();
      if (c) abrir(c, false); else $('usuario').focus();
    } catch (e) {
      msg('mEntrar', e.message);
    } finally {
      ocupado(false, false);
      abertura(false);
    }
  }

  document.addEventListener('DOMContentLoaded', iniciar);
  return { sair, hojeBr };
})();
