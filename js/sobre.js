/* =====================================================================================
   sobre.js — a tela "Sobre o sistema" (menu da conta → Sobre o sistema) e a mensagem de
   boas-vindas à versão 2.0.
   • Boas-vindas: aparece UMA vez para cada pessoa, logo depois de entrar. A marca de "já viu"
     fica no navegador (localStorage), por login. Por isso, quem trocar de computador vê de novo:
     é de propósito, porque não vale a pena gravar isso no banco.
   • Sobre: o nome do sistema, a versão (2.0), a versão técnica da tela (CFG.VERSAO, a que
     muda a cada entrega) e a conferência "a sua tela está atualizada?", que compara com o
     config.js publicado no GitHub Pages (não usa o Supabase).
   ===================================================================================== */
const Sobre = (() => {
  const e = App.esc;
  // Muda só quando sair uma versão "grande" (3.0…). Mudando, a mensagem aparece de novo para todos.
  const NOME_VERSAO = '2.0';

  function chave(login) { return 'cras_bv_' + NOME_VERSAO + '_' + String(login || '').toLowerCase(); }
  function jaViu(login) { try { return localStorage.getItem(chave(login)) === '1'; } catch (x) { return false; } }
  function marcaVisto(login) { try { localStorage.setItem(chave(login), '1'); } catch (x) { } }

  // O texto das boas-vindas (o mesmo na janela e na tela Sobre).
  const TEXTO_BV =
    '<p>O sistema agora responde <b>mais rápido</b>.</p>' +
    '<p>O que você registra pode levar <b>até 1 minuto</b> para aparecer na planilha. ' +
    'Não se preocupe: a informação já está salva e segura no sistema.</p>';

  function janelaBV(login) {
    const j = App.janela('<h2>Bem-vindos à versão ' + NOME_VERSAO + '!</h2>' + TEXTO_BV +
      '<div class="row fim"><button type="button" data-ok>Entendi</button></div>');
    const ok = () => { marcaVisto(login); j.fechar(); };
    j.el.querySelector('[data-ok]').onclick = ok;
  }

  /** Chamado pelo login.js depois de entrar. Só abre se esta pessoa ainda não viu. */
  function boasVindas(u) {
    if (!u || !u.login || jaViu(u.login)) return;
    // Marca já ao mostrar: se a pessoa fechar com Esc ou clicando fora, não volta a cada login.
    marcaVisto(u.login);
    janelaBV(u.login);
  }

  // ---------- a tela está atualizada? ----------
  // Não precisa do Supabase: a "verdade" é o config.js que está publicado no GitHub Pages.
  // Lemos esse arquivo de novo (sem cache) e comparamos o VERSAO dele com o que está rodando.
  // Se o publicado for diferente, a pessoa está com a tela velha guardada no navegador.
  /** Tira o VERSAO do texto do config.js. Pura (testável no Node). Devolve '' se não achar. */
  function versaoDoTexto(txt) {
    const m = /VERSAO\s*:\s*['"]([^'"]+)['"]/.exec(String(txt || ''));
    return m ? m[1] : '';
  }
  async function versaoPublicada() {
    // O "?v=" com a hora faz o navegador (e o GitHub) entregarem o arquivo novo, não o guardado.
    const r = await fetch('js/config.js?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Não deu para conferir agora. Confira a internet e tente de novo.');
    const v = versaoDoTexto(await r.text());
    if (!v) throw new Error('Não deu para ler a versão publicada.');
    return v;
  }
  async function conferir(caixa) {
    caixa.className = 'msg info';
    caixa.textContent = 'Conferindo…';
    try {
      const pub = await versaoPublicada();
      if (pub === CFG.VERSAO) {
        caixa.className = 'msg ok';
        caixa.textContent = 'A sua tela está atualizada.';
      } else {
        caixa.className = 'msg am';
        caixa.innerHTML = 'Tem uma versão mais nova da tela (' + e(pub) + '). ' +
          '<button type="button" class="sm" data-recarrega>Atualizar agora</button>';
        // Recarregar não perde rascunho: os rascunhos ficam guardados no navegador.
        caixa.querySelector('[data-recarrega]').onclick = () => location.reload();
      }
    } catch (x) {
      caixa.className = 'msg err';
      caixa.textContent = x.message || String(x);
    }
  }

  function abrir(el, ctx) {
    const u = (ctx && ctx.usuario) || {};
    el.innerHTML =
      '<div class="card"><h2>Sobre o sistema</h2>' +
        '<p class="sub">Sistema de atendimento do CRAS Jardim Brasília</p>' +
        '<p>Versão <b>' + NOME_VERSAO + '</b> · em uso desde 07/12/2026</p>' +
        '<p class="mut">Versão da tela: ' + e(CFG.VERSAO) + '</p>' +
        '<div id="sbVer" class="msg info" role="status"></div>' +
        '<button type="button" class="sec sm" id="sbConf">Conferir de novo</button>' +
        '<p class="mut" style="margin-top:14px">Feito por @Jaime</p>' +
      '</div>' +
      '<div class="card"><h2>O que mudou na versão ' + NOME_VERSAO + '</h2>' + TEXTO_BV +
        '<button type="button" class="sec sm" id="sbBV">Ver a mensagem de boas-vindas de novo</button>' +
      '</div>';
    const caixa = el.querySelector('#sbVer');
    el.querySelector('#sbConf').onclick = () => conferir(caixa);
    el.querySelector('#sbBV').onclick = () => janelaBV(u.login);
    conferir(caixa);   // já confere ao abrir a tela
  }

  // Fora da barra de abas: abre pelo menu da conta (topo.js, #bMenuSobre).
  App.registrar({ id: 'sobre', titulo: 'Sobre o sistema', pode: () => true, abrir: abrir, menu: false });

  return { NOME_VERSAO, boasVindas, abrir, versaoDoTexto };
})();
