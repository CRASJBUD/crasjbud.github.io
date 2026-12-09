/* =====================================================================================
   acompanhamento.js — PARTE 7: a aba "Acompanhamento" da barra de abas, como no sistema
   antigo (S.acomp + #subnav do Index.html antigo, ~462 e ~500): uma aba só, com os botões
   das telas de acompanhamento embaixo dela.
   Hoje só tem o FPGB (fpgb.js). Unipessoal, Condicionalidade, SUAS e Casos de rede entram
   aqui nas próximas partes: cada tela chama Acomp.registrar({id, titulo, pode, abrir}).
   A aba só aparece para quem pode ver alguma das telas; com uma tela só, os botões somem
   (como no antigo: o subnav só aparece com 2 ou mais).
   ===================================================================================== */
const Acomp = (() => {
  const e = App.esc;
  const subs = [];      // { id, titulo, pode(usuario), abrir(elemento, ctx) }
  let atual = '';

  /** Uma tela de acompanhamento se registra aqui (não no App). */
  function registrar(s) { subs.push(s); }

  // Em ordem alfabética pelo título (pedido do Irving, 05/12), qualquer que seja a ordem dos arquivos.
  function minhas(u) {
    return subs.filter(s => s.pode(u)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base' }));
  }

  function abrir(el, ctx, dados) {
    const lista = minhas(ctx.usuario);
    if (!lista.length) { el.innerHTML = '<div class="card"><p class="sub">Nada para mostrar aqui.</p></div>'; return; }
    const pedido = dados && dados.sub;
    if (pedido && lista.some(s => s.id === pedido)) atual = pedido;
    if (!lista.some(s => s.id === atual)) atual = lista[0].id;

    el.innerHTML =
      (lista.length > 1
        ? '<div class="chips-f subnav">' +
            lista.map(s => '<button type="button" class="sec' + (s.id === atual ? ' on' : '') + '" data-sub="' + e(s.id) + '">' + e(s.titulo) + '</button>').join('') +
          '</div>'
        : '') +
      '<div id="acompCorpo"></div>';
    el.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => App.ir('acomp', { sub: b.dataset.sub })));
    lista.find(s => s.id === atual).abrir(el.querySelector('#acompCorpo'), ctx);
  }

  App.registrar({ id: 'acomp', titulo: 'Acompanhamento', pode: u => minhas(u).length > 0, abrir: abrir });

  return { registrar };
})();
