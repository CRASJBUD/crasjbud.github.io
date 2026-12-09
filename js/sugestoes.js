/* =====================================================================================
   sugestoes.js — PARTE 8b: SUGESTÕES E BUGS (o botão 💡 do topo, #bSug).
   É o rSug/sugTipo/sugEnvia/sugResp do sistema antigo: a pessoa escolhe SUGESTÃO ou
   PROBLEMA/BUG, diz onde (opcional), escreve e envia; embaixo aparecem os envios dela com
   a situação (NOVA, EM ANÁLISE, FEITO, NÃO VAI SER FEITO) e a resposta do Adm. O Adm vê os
   envios de todos, responde e muda a situação.
   A página não fica na barra de abas (como a Minha área): abre pelo botão 💡 do topo.
   ===================================================================================== */
const Sugestoes = (() => {
  const e = App.esc;
  let el = null, d = null, tipo = 'SUGESTÃO';

  /** O tipo como o banco escreve: BUG ou SUGESTÃO. */
  function tipoDe(v) {
    return String(v == null ? '' : v).trim().toUpperCase() === 'BUG' ? 'BUG' : 'SUGESTÃO';
  }

  /** A cor da etiqueta da situação. */
  function tagSit(s) {
    const k = String(s || '').toUpperCase();
    if (k === 'FEITO') return 'vd';
    if (k === 'NÃO VAI SER FEITO') return 'vm';
    if (k === 'EM ANÁLISE') return 'am';
    return '';
  }

  function abrir(elemento) {
    el = elemento;
    el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando.</div>';
    carrega();
  }

  async function carrega() {
    let r;
    try {
      r = await BD.rpc('sug_listar');
    } catch (erro) {
      if (el) el.innerHTML = '<div class="card">' + e(erro.message || erro) + '</div>';
      return;
    }
    if (!el || !el.isConnected) return;
    d = r;
    desenha();
  }

  function desenha() {
    if (!el || !d) return;
    const itens = d.itens || [];
    el.innerHTML =
      '<div class="card">' +
        '<h2>Sugestões e relato de problemas</h2>' +
        '<p class="sub">Viu algo errado ou tem uma ideia para o sistema? Escreva aqui. ' +
          (d.adm ? 'Como Adm, você vê os envios de todos e pode responder.' : 'Você acompanha aqui a resposta.') +
        '</p>' +
        '<div class="lado" style="max-width:360px">' +
          '<button type="button" id="sgS" class="' + (tipo === 'BUG' ? '' : 'on') + '">💡 Sugestão</button>' +
          '<button type="button" id="sgB" class="' + (tipo === 'BUG' ? 'on' : '') + '">🐞 Problema / bug</button>' +
        '</div>' +
        '<label for="sgO">Onde (tela ou função, opcional)</label>' +
        '<input id="sgO" maxlength="200" placeholder="Ex.: Fila, Certidões, Minha área.">' +
        '<label for="sgT" id="sgL">' +
          (tipo === 'BUG' ? 'O que aconteceu? (o que você fez, o que apareceu)' : 'Sua sugestão') +
        '</label>' +
        '<textarea id="sgT" rows="4" maxlength="4000"></textarea>' +
        '<div class="acs"><button type="button" id="sgEnviar">Enviar</button></div>' +
      '</div>' +
      '<div class="card"><h2>' + (d.adm ? 'Todos os envios' : 'Meus envios') + '</h2>' +
        (itens.length ? itens.map(itemHtml).join('') : '<p class="sub">Nada enviado ainda.</p>') +
      '</div>';

    const q = s => el.querySelector(s);
    const marcaTipo = () => {
      q('#sgS').classList.toggle('on', tipo !== 'BUG');
      q('#sgB').classList.toggle('on', tipo === 'BUG');
      q('#sgL').textContent = tipo === 'BUG'
        ? 'O que aconteceu? (o que você fez, o que apareceu)' : 'Sua sugestão';
    };
    q('#sgS').onclick = () => { tipo = 'SUGESTÃO'; marcaTipo(); };
    q('#sgB').onclick = () => { tipo = 'BUG'; marcaTipo(); };
    q('#sgEnviar').onclick = () => enviar(q('#sgEnviar'));

    el.querySelectorAll('[data-salvar]').forEach(b => {
      b.onclick = () => responder(b.dataset.salvar, b);
    });
  }

  function itemHtml(x) {
    const icone = x.tipo === 'BUG' ? '🐞' : '💡';
    return '<div class="pr">' +
      '<div class="row"><b style="flex:1">' + icone + ' ' + e(x.tipo) + ' · ' +
        '<small>' + e(x.data) + (d.adm ? ' · ' + e(x.nome) : '') +
        (x.onde ? ' · ' + e(x.onde) : '') + '</small></b>' +
        '<span class="tg ' + tagSit(x.sit) + '">' + e(x.sit) + '</span></div>' +
      '<div style="white-space:pre-wrap;margin-top:4px">' + e(x.texto) + '</div>' +
      (x.resp
        ? '<div class="bolha" style="margin:6px 0 0"><small>Resposta' +
          (x.por ? ' de ' + e(x.por) : '') + (x.em ? ' em ' + e(x.em) : '') + ':</small><br>' + e(x.resp) + '</div>'
        : '') +
      (d.adm
        ? '<div class="row" style="margin-top:6px">' +
            '<select data-sit="' + e(x.id) + '" style="max-width:190px">' +
              (d.situacoes || []).map(s => '<option' + (s === x.sit ? ' selected' : '') + '>' + e(s) + '</option>').join('') +
            '</select>' +
            '<input data-resp="' + e(x.id) + '" placeholder="Resposta" value="' + e(x.resp) + '" style="flex:1;min-width:160px">' +
            '<button type="button" class="sec sm" data-salvar="' + e(x.id) + '">Salvar</button>' +
          '</div>'
        : '') +
    '</div>';
  }

  async function enviar(b) {
    const q = s => el.querySelector(s);
    const texto = String(q('#sgT').value || '').trim();
    const onde = String(q('#sgO').value || '').trim();
    if (texto.length < 5) return App.aviso('Escreva um pouco mais (o que aconteceu ou o que você sugere).', 'err');
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Enviando…';
    try {
      const r = await BD.rpc('sug_enviar', { p_tipo: tipo, p_texto: texto, p_onde: onde });
      App.aviso(r.mensagem || 'Enviado. Obrigado!', 'ok');
      q('#sgT').value = '';
      q('#sgO').value = '';
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function responder(id, b) {
    const sit = el.querySelector('[data-sit="' + id + '"]');
    const resp = el.querySelector('[data-resp="' + id + '"]');
    if (!sit) return;
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await BD.rpc('sug_responder', {
        p_id: Number(id), p_situacao: sit.value, p_resposta: resp ? resp.value : ''
      });
      App.aviso(r.mensagem || 'Resposta salva.', 'ok');
      carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // menu: false = fora da barra de abas (abre pelo 💡 do topo, como a Minha área).
  App.registrar({ id: 'sug', titulo: 'Sugestões e bugs', menu: false, pode: u => !!u, abrir: abrir });

  return { tipoDe, tagSit };
})();
