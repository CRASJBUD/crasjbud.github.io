/* =====================================================================================
   links.js — 🔗 Links úteis (parte 8d): a janela abreLinks do sistema antigo.
   Os links ficam na tabela links_uteis (sql/26); o Adm muda em Configurações → Ajustes do
   sistema → Links úteis. A tela não tem nenhum link escrito aqui: os das planilhas do CRAS
   não podem ir para o GitHub (regra do config.js), por isso vêm do banco, depois do login.
   ===================================================================================== */
const Links = (() => {
  const e = App.esc;

  /** Só endereços http(s) viram link (um texto qualquer na tabela não vira "javascript:…"). */
  function urlOk(u) { return /^https?:\/\//i.test(String(u || '').trim()); }

  /** Agrupa na ordem em que os grupos aparecem (a lista já vem pela "ordem"). Função pura. */
  function agrupa(lista, busca) {
    const b = String(busca || '').trim().toUpperCase(), g = [], porNome = {};
    (lista || []).forEach(x => {
      if (b && String(x.nome || '').toUpperCase().indexOf(b) < 0 && String(x.descricao || '').toUpperCase().indexOf(b) < 0) return;
      const k = x.grupo || 'LINKS';
      if (!porNome[k]) { porNome[k] = { nome: k, itens: [] }; g.push(porNome[k]); }
      porNome[k].itens.push(x);
    });
    return g;
  }

  function itemHtml(x) {
    const nome = e(x.nome) + (x.descricao ? ' <small>(' + e(x.descricao) + ')</small>' : '');
    const a = urlOk(x.url) ? '<a class="lk" href="' + e(x.url.trim()) + '" target="_blank" rel="noopener noreferrer">' + nome + '</a>'
      : '<span class="lk off">' + nome + ' <small>(sem link)</small></span>';
    const extra = urlOk(x.url_extra) ? '<a class="lk" href="' + e(x.url_extra.trim()) + '" target="_blank" rel="noopener noreferrer">' +
      e(x.nome) + ' <small>(' + e(x.rotulo_extra || 'link') + ')</small></a>' : '';
    return a + extra;
  }

  function html(lista, busca) {
    const g = agrupa(lista, busca);
    return g.length ? g.map(x => '<div class="lkg">' + e(x.nome) + '</div><div class="lkl">' + x.itens.map(itemHtml).join('') + '</div>').join('')
      : '<p class="mut">' + (busca ? 'Nenhum link encontrado.' : 'Nenhum link cadastrado ainda. O Adm cadastra em Configurações → Links úteis.') + '</p>';
  }

  async function abre() {
    const j = App.janela('<div class="row"><h2 style="margin:0;flex:1">🔗 Links úteis</h2><button type="button" class="ghost" data-x title="Fechar">✕</button></div>' +
      '<input id="lkq" placeholder="Buscar link…" autocomplete="off">' +
      '<div id="lkc" class="lkc"><p class="sub"><span class="spin"></span>Carregando…</p></div>', true);
    j.el.querySelector('[data-x]').onclick = j.fechar;
    let lista = [];
    const caixa = j.el.querySelector('#lkc'), busca = j.el.querySelector('#lkq');
    busca.addEventListener('input', () => { caixa.innerHTML = html(lista, busca.value); });
    try {
      const { data, error } = await BD.cli.from('links_uteis')
        .select('grupo, nome, url, descricao, url_extra, rotulo_extra')
        .eq('ativa', true).order('ordem').order('nome');
      if (error) throw BD.traduz(error);
      lista = data || [];
      if (caixa.isConnected) caixa.innerHTML = html(lista, busca.value);
    } catch (x) {
      if (caixa.isConnected) caixa.innerHTML = '<p class="sub">' + e(x.message || String(x)) + '</p>';
    }
  }

  return { abre, agrupa, urlOk, html };
})();
