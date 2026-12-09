/* =====================================================================================
   certidoes.js — PARTE 5c: a tela "Certidões" (gaveta → Histórico → Certidões).
   É o rCert/cBusca/certNova/entrega do sistema antigo (Index.html antigo, ~1317–1350),
   com as mesmas três abas e os mesmos textos:
     • Completar dados — os pedidos sem "de quem", telefone ou cidade;
     • Aguardando chegada — os que têm "de quem" e ainda não chegaram;
     • Recebidas / entrega — busca pelo nome de quem a certidão é, e a entrega.
   O que mudou e por quê (decisão do Irving, registrada no GUIA-PARA-IA):
     • a aba CERTIDÕES é preenchida NA PLANILHA pela equipe; o banco guarda só o índice para
       a busca. Por isso a tela NÃO edita "de quem", telefone, cidade, recebimento nem
       contato — ela mostra o que falta e a equipe completa na planilha;
     • o que o sistema escreve é o PEDIDO NOVO ("＋ Nova certidão", sem passar pelo
       atendimento) e a ENTREGA — os dois pelo mesmo aviso do copias_pendentes que o
       ajudante já copia (aj_copCertidao_/aj_copCertEntrega_). A planilha recebe em até
       1 minuto, no horário de expediente.
   A lista nunca abre a aba inteira: a função do banco devolve no máximo 100 (aqui, 60).
   ===================================================================================== */
const Certidoes = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);
  const soDigitos = v => String(v || '').replace(/\D/g, '');
  const p2 = n => ('0' + n).slice(-2);

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function hojeBR() {
    const d = new Date();
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  function telMascara(v) {
    const d = soDigitos(v).slice(0, 11);
    if (d.length > 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length > 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    if (d.length > 2) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return d;
  }

  let el = null;
  let modo = 'faltando';    // 'faltando' | 'aguardando' | 'entrega'
  let itens = [];           // o resultado da última busca (para os botões)
  let trava = 0;            // 90 s, para o clique duplo não lançar duas vezes

  // ---------- abrir a tela ----------
  function abrir(elemento) {
    el = elemento;
    itens = [];
    modo = 'faltando';
    el.innerHTML =
      '<div class="card">' +
        '<div class="row" style="align-items:center">' +
          '<h2 style="margin:0;flex:1">Certidões</h2>' +
          '<button type="button" class="ok sm" id="ceNova" title="Lançar um pedido de certidão direto na aba CERTIDÕES, sem passar por um atendimento">＋ Nova certidão</button>' +
        '</div>' +
        '<div class="chips-f" id="ceAbas"></div>' +
        '<div class="row">' +
          '<input id="ceq" style="margin:0;flex:1" placeholder="Buscar" ' +
            'onkeydown="if(event.key===\'Enter\')document.getElementById(\'ceBusca\').click()">' +
          '<button type="button" id="ceBusca">Buscar</button>' +
        '</div>' +
        '<p class="sub" id="ceDica" style="margin:8px 0 0"></p>' +
      '</div>' +
      '<div id="cer"></div>';

    $('ceNova').onclick = () => nova();
    $('ceBusca').onclick = () => busca($('ceBusca'));
    desenhaAbas();
    busca();
  }

  function desenhaAbas() {
    const box = $('ceAbas');
    if (!box) return;
    box.innerHTML = [['faltando', 'Completar dados'], ['aguardando', 'Aguardando chegada'], ['entrega', 'Recebidas / entrega']]
      .map(x => '<button type="button" class="sec' + (modo === x[0] ? ' on' : '') + '" data-modo="' + x[0] + '">' + x[1] + '</button>').join('');
    box.querySelectorAll('[data-modo]').forEach(b => {
      b.onclick = () => {
        modo = b.dataset.modo;
        const q = $('ceq');
        if (q) q.value = '';
        desenhaAbas();
        busca();
      };
    });
    const dica = $('ceDica');
    if (dica) {
      dica.textContent = modo === 'faltando'
        ? 'Pedidos sem "de quem", telefone ou cidade. Estes dados são completados pela equipe na aba CERTIDÕES da planilha (aqui eles só aparecem para não esquecerem).'
        : modo === 'aguardando'
          ? 'Chegaram? A data de recebimento, o contato e a entrega são preenchidos na aba CERTIDÕES. Aqui você vê quem ainda não chegou.'
          : 'Busque pelo nome de quem a certidão é (mínimo 3 letras) e registre a entrega. O sistema grava as colunas J e K da aba CERTIDÕES.';
    }
    const q = $('ceq');
    if (q) {
      q.placeholder = modo === 'faltando' ? 'Buscar por nome (vazio = todos os pendentes)'
        : modo === 'aguardando' ? 'Buscar por “de quem” (vazio = todos aguardando)'
          : 'Buscar por “de quem” (nome, mín. 3 letras)';
    }
  }

  // ---------- buscar ----------
  async function busca(b) {
    if (!el || !$('cer')) return;
    const q = String((($('ceq') || {}).value) || '').trim();
    if (modo === 'entrega' && q.replace(/\D/g, '').length < 3 && q.length < 3) {
      $('cer').innerHTML = '';
      return App.aviso('Digite pelo menos 3 letras do nome.', 'err');
    }
    const r = await App.tarefa(() => BD.rpc('certidoes_listar', {
      p_modo: modo, p_termo: q, p_limite: 60
    }), '');
    if (r === undefined) return;
    itens = r.itens || [];
    desenhaLista(r);
  }

  function desenhaLista(r) {
    const caixa = $('cer');
    if (!caixa) return;
    caixa.innerHTML = '<div class="card">' +
      (itens.length ? itens.map(itemHtml).join('') : '<p class="sub">Nada encontrado.</p>') +
      (r.truncado ? '<p class="sub">Mostrando os ' + itens.length + ' primeiros. Use a busca para achar o resto.</p>' : '') +
      '</div>';
    caixa.querySelectorAll('[data-ent]').forEach(x => { x.onclick = () => entregar(Number(x.dataset.ent), x); });
  }

  function faltando(x) {
    const f = [];
    if (!String(x.quem_pediu || '').trim()) f.push('sem o nome de quem pediu');
    if (!String(x.de_quem || '').trim()) f.push('sem de quem');
    if (!String(x.telefone || '').trim()) f.push('sem telefone');
    if (!String(x.cidade || '').trim()) f.push('sem cidade');
    return f;
  }

  function estado(x) {
    // Uberlândia: a pessoa leva o papel e retira no cartório (G..K = "Não se aplica.").
    if (x.uberlandia || /n[aã]o se aplica/i.test(String(x.recebimento || ''))) return 'Uberlândia: retira no cartório';
    if (x.entrega && !/n[aã]o se aplica/i.test(x.entrega)) return 'entregue em ' + diaBr(x.entrega) + (x.entregue_para ? ' para ' + x.entregue_para : '');
    if (x.entrega) return 'entregue (Não se aplica)';
    if (x.recebimento) return 'chegou em ' + diaBr(x.recebimento);
    return 'ainda não chegou';
  }

  function itemHtml(x, i) {
    if (modo === 'faltando') {
      return '<div class="cd" style="padding:12px 14px">' +
        '<b>' + e(x.quem_pediu || '(sem o nome de quem pediu)') + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + '</small>' +
        '<div class="chips">' + faltando(x).map(f => '<span class="tg am">' + e(f) + '</span>').join('') + '</div>' +
        '<div class="sub">' + [
          x.de_quem ? 'De quem: ' + e(x.de_quem) : '',
          x.telefone ? 'Telefone: ' + e(x.telefone) : '',
          x.cidade ? 'Cidade: ' + e(x.cidade) : ''
        ].filter(Boolean).join(' · ') + '</div>' +
        '</div>';
    }
    if (modo === 'aguardando') {
      const w = waLink(x);
      return '<div class="cd" style="padding:12px 14px">' +
        '<b>' + e(x.de_quem || x.quem_pediu) + '</b> ' +
        '<small class="sub">· pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
          (x.cidade ? ' · ' + e(x.cidade) : '') + (x.telefone ? ' · ' + e(x.telefone) : '') + '</small>' +
        '<div class="chips"><span class="tg am">' + e(estado(x)) + '</span></div>' +
        (w ? '<div class="acs"><a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a></div>' : '') +
        '</div>';
    }
    // Recebidas / entrega
    const w = waLink(x);
    return '<div class="cd" style="padding:12px 14px">' +
      '<b>' + e(x.de_quem || x.quem_pediu) + '</b>' +
      '<p class="sub" style="margin:2px 0">Pedida em ' + e(diaBr(x.dia)) + (x.quem_pediu ? ' por ' + e(x.quem_pediu) : '') +
        (x.cidade ? ' · ' + e(x.cidade) : '') + ' · ' + e(estado(x)) + '</p>' +
      (x.entrega || x.entregue_para
        ? '<div class="chips"><span class="tg vd">Já entregue: ' + e(diaBr(x.entrega) || '—') + ' — ' + e(x.entregue_para || '—') + '</span></div>'
        : '<div class="row" style="margin-top:6px"><input data-para="' + i + '" placeholder="Entregue para" style="margin:0;flex:1">' +
          '<button type="button" class="ok sm" data-ent="' + i + '">Confirmar entrega</button></div>') +
      (w ? '<div class="acs"><a class="btnL" href="' + e(w) + '" target="_blank" rel="noopener">WhatsApp</a></div>' : '') +
      '</div>';
  }

  /**
   * O link do WhatsApp: a mesma mensagem da fórmula da planilha (1º telefone, separador "/").
   * Só monta com o número; o nome que aparece é o primeiro nome de quem pediu e de quem é.
   */
  function waLink(x) {
    const t = String(x.telefone || '').replace('//', '/');
    const n = (t.split('/')[0] || '').replace(/\D/g, '');
    if (!n || n.length < 10) return '';
    const prim = v => String(v || '').trim().split(/\s+/)[0] || '';
    const a = prim(x.quem_pediu), c = prim(x.de_quem);
    const msg = 'Olá, Sr.(a) ' + a + '! Tudo bem?\n\n' +
      (a === c ? 'Informamos que sua certidão chegou e já está disponível.'
        : 'Informamos que a certidão de ' + c + ' chegou e já está disponível.') +
      '\n\nPor favor, entre em contato com o CRAS ou compareça para retirá-la:\n\n' +
      '📍 CRAS Jardim Brasília\nRua Globo, 515 - Jardim Brasília\n\n' +
      '🕒 Atendimento: segunda a sexta, das 12h às 18h.\n' +
      '⚠️ Para este e outros processos, recomendamos chegar até 10 para as 5 (16h50), pois alguns procedimentos podem exigir mais tempo de atendimento.\n\n' +
      'Para contato, nos chame no (34) 3255-6066.';
    return 'https://web.whatsapp.com/send?phone=55' + n + '&text=' + encodeURIComponent(msg);
  }

  // ---------- ＋ Nova certidão (sem atendimento) ----------
  function nova() {
    const j = App.janela(
      '<h2>＋ Nova certidão</h2>' +
      '<p class="sub">O servidor é você. Cidade Uberlândia: recebimento, contato e entrega ficam "Não se aplica." (a pessoa retira no cartório). A planilha recebe em até 1 minuto.</p>' +
      '<div class="g2">' +
        '<div><label for="cnData">Data do pedido</label><input id="cnData" type="date" value="' + hojeISO() + '"></div>' +
        '<div><label for="cnNome">Nome (quem pediu)</label><input id="cnNome"></div>' +
        '<div><label for="cnDe">De quem é a certidão</label><input id="cnDe"></div>' +
        '<div><label for="cnTel">Telefone</label><input id="cnTel" inputmode="tel" maxlength="16" placeholder="(00) 00000-0000"></div>' +
        '<div><label for="cnCid">Cidade</label><input id="cnCid"></div>' +
      '</div>' +
      '<div class="acs"><button type="button" class="ok" data-ok>Salvar</button>' +
        '<button type="button" class="sec" data-n>Cancelar</button></div>');
    const tel = j.el.querySelector('#cnTel');
    tel.addEventListener('input', () => { tel.value = telMascara(tel.value); });
    j.el.querySelector('[data-n]').onclick = j.fechar;
    j.el.querySelector('[data-ok]').onclick = () => {
      const nome = j.el.querySelector('#cnNome').value.trim();
      if (!nome) return App.aviso('Digite o nome de quem pediu.', 'err');
      if (trava && Date.now() - trava < 90000) return App.aviso('Aguarde: ainda salvando a anterior.', 'err');
      trava = Date.now();
      const r = App.tarefa(() => BD.rpc('certidao_nova', {
        p_nome: nome,
        p_de_quem: j.el.querySelector('#cnDe').value,
        p_telefone: j.el.querySelector('#cnTel').value,
        p_cidade: j.el.querySelector('#cnCid').value,
        p_dia: j.el.querySelector('#cnData').value || null
      }));
      Promise.resolve(r).then(res => {
        trava = 0;
        if (!res) return;
        j.fechar();
        App.aviso(res.mensagem || 'Certidão lançada.', 'ok');
      }, () => { trava = 0; });
    };
    setTimeout(() => { try { j.el.querySelector('#cnNome').focus(); } catch (erro) { } }, 60);
  }

  // ---------- registrar a entrega (sem atendimento) ----------
  async function entregar(i, b) {
    const x = itens[i];
    if (!x) return;
    const inp = el.querySelector('[data-para="' + i + '"]');
    const para = String((inp || {}).value || '').trim();
    if (!para) return App.aviso('Digite para quem a certidão foi entregue.', 'err');
    const ok = await App.confirmar('Registrar a entrega da certidão de ' + (x.de_quem || x.quem_pediu) +
      ' para ' + para + ' em ' + hojeBR() + '?', 'Registrar entrega');
    if (!ok) return;
    const txt = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Salvando…'; }
    try {
      const r = await BD.rpc('certidao_entrega', { p_certidao_id: x.id, p_entregue_para: para });
      App.aviso(r.mensagem || 'Entrega registrada.', 'ok');
      // O índice do banco só muda quando a cópia escrever na planilha (até 1 minuto). Mostra
      // na hora o que foi registrado, para não parecer que o clique sumiu.
      x.entrega = hojeISO();
      x.entregue_para = para;
      desenhaLista({ itens: itens, truncado: false });
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // menu: false = fora da barra de abas; abre pela gaveta → Histórico → Certidões.
  App.registrar({ id: 'certidoes', titulo: 'Certidões', pode: () => true, abrir: abrir, menu: false });
  return { abrir, diaBr, hojeBR, telMascara, estado, faltando };
})();
