/* =====================================================================================
   sobre.js — a tela "Sobre o sistema" (menu da conta → Sobre o sistema).
   • 07/12 (Irving): a mensagem de boas-vindas à versão 2.0 saiu (nem ao entrar, nem aqui).
   • Sobre: o nome do sistema, a versão (2.0), a versão técnica da tela (CFG.VERSAO, a que
     muda a cada entrega) e a conferência "a sua tela está atualizada?", que compara com o
     config.js publicado no GitHub Pages (não usa o Supabase).
   ===================================================================================== */
const Sobre = (() => {
  const e = App.esc;
  // Muda só quando sair uma versão "grande" (3.0…).
  const NOME_VERSAO = '2.0';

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
  /** 10/12 (Irving: "a tela não vai para a versão nova"): o GitHub Pages deixa o navegador
   *  guardar cada arquivo por até 10 min. Um recarregar simples pegava o config.js e os outros
   *  JS guardados e a tela continuava velha (e o aviso não sumia). Antes de recarregar,
   *  buscamos de novo, direto da internet, a página e todos os JS e CSS dela: o
   *  `cache: 'reload'` troca o que estava guardado. Se algum falhar, recarrega mesmo assim. */
  async function atualizarAgora(b) {
    if (b) { b.disabled = true; b.textContent = 'Atualizando…'; }
    const urls = [location.pathname]
      .concat(Array.from(document.scripts).map(s => s.src))
      .concat(Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map(l => l.href))
      .filter(u => u && (u.indexOf('/') === 0 || u.indexOf(location.origin) === 0));
    try { await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => null))); } catch (_) { /* recarrega igual */ }
    location.reload();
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
        caixa.querySelector('[data-recarrega]').onclick = ev => atualizarAgora(ev.target);
      }
    } catch (x) {
      caixa.className = 'msg err';
      caixa.textContent = x.message || String(x);
    }
  }

  function abrir(el) {
    el.innerHTML =
      '<div class="card"><h2>Sobre o sistema</h2>' +
        '<p class="sub">Sistema de atendimento do CRAS Jardim Brasília</p>' +
        '<p>Versão <b>' + NOME_VERSAO + '</b> · em uso desde 07/12/2026</p>' +
        '<p class="mut">Versão da tela: ' + e(CFG.VERSAO) + '</p>' +
        '<div id="sbVer" class="msg info" role="status"></div>' +
        '<button type="button" class="sec sm" id="sbConf">Conferir de novo</button>' +
        '<p class="mut" style="margin-top:14px">Feito por @Jaime</p>' +
      '</div>';
    const caixa = el.querySelector('#sbVer');
    el.querySelector('#sbConf').onclick = () => conferir(caixa);
    conferir(caixa);   // já confere ao abrir a tela
  }

  // Fora da barra de abas: abre pelo menu da conta (topo.js, #bMenuSobre).
  App.registrar({ id: 'sobre', titulo: 'Sobre o sistema', pode: () => true, abrir: abrir, menu: false });

  return { NOME_VERSAO, abrir, versaoDoTexto, atualizarAgora };
})();
