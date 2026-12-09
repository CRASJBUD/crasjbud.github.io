/* =====================================================================================
   reuniao.js — PARTE 5c: a JANELA "Reunião" (reunião em lote) e a LISTA DE PRESENÇA.
   É o reuAbre/reuClassificar/reuFinalizar e o presAbre/presGerar do sistema antigo
   (Index.html antigo, ~1177–1264), com a mesma cara e os mesmos textos:
     • uma caixa de marcar por pessoa da fila, "Só REUNIÃO / Sem triagem / Todos / Nenhum";
     • "Classificar como REUNIÃO" (só muda a classificação; a pessoa vai para o fim da fila);
     • "Finalizar reunião" (só para quem atende o psicossocial): registra todas de uma vez;
     • "📋 Lista de presença": o cabeçalho editável, a facilitadora, as linhas em branco e as
       pessoas do dia. Pelo MODELO do Google Docs (o ajudante monta o PDF) e, sem o modelo,
       pela lista em HTML (o recurso do sistema antigo).
   O que o sistema novo obrigou a mudar:
     • a lista de presença sai da janela da reunião para esta mesma tela, e o PDF é gerado
       pelo ajudante (no antigo o Apps Script era a mesma conta da tela);
     • "as pessoas do dia" vêm da lista do dia do banco (dia_lista) + a fila — é a mesma
       ideia do atendimentosDoDia do original;
     • 09/12 (app Fim do dia): a lista de presença também abre sozinha, pelo app (sem a janela
       da Reunião), e usa o dia INTEIRO (dia_relatorio, sql/41): continua cheia depois de
       finalizar o dia. Sem o sql/41, volta para a dia_lista;
     • o telefone fica em branco: o sistema novo ainda não guarda o telefone de quem passou
       hoje (a equipe completa no papel, como já faz).
   A proteção de verdade é do banco (fila_reuniao_classificar e fila_reuniao_finalizar
   conferem a sessão e o psicossocial). Aqui só escondemos o que já sabemos que vai falhar.
   ===================================================================================== */
const Reuniao = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);
  const p2 = n => ('0' + n).slice(-2);
  function nrm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); }

  function hojeBR() {
    const d = new Date();
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function horaBR() {
    const d = new Date();
    return p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function tec() { return !!(App.ctx().usuario || {}).tec; }
  function diaBr(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  function horaDe(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }

  // =====================================================================================
  // A janela da reunião
  // =====================================================================================
  let jan = null, el = null;         // a janela e onde ela desenha
  let fila = [];                     // as pessoas aguardando (fila_hoje)
  let demandas = [];                 // as demandas de reunião (PSICO e "REUNI…")
  let marcados = {};                 // id da chegada → marcado
  let trava = 0;                     // 90 s, para o clique duplo não lançar duas vezes

  async function abrir() {
    // Fecha a janela com Esc ou clicando fora: se ela sumiu sem passar pelo botão, o `jan`
    // ficaria guardado e o próximo clique não abriria nada.
    if (jan && jan.el && jan.el.isConnected === false) { jan = null; el = null; }
    if (jan) return;
    jan = App.janela('', true);
    el = jan.el;
    el.innerHTML = '<p class="sub"><span class="spin"></span>Carregando a fila…</p>';

    let r = null;
    try { r = await BD.rpc('fila_hoje'); } catch (erro) { }
    fila = (r && r.itens) || [];

    const ds = await Fila.demandas().catch(() => []);
    demandas = (ds || []).filter(d => d.tipo === 'PSICO' && nrm(d.nome).indexOf('REUNI') === 0 && d.ativa !== false);

    // Já vem marcado quem está classificado como REUNIÃO (como no original).
    marcados = {};
    fila.forEach(x => { if (nrm(x.classificacao).indexOf('REUNI') === 0) marcados[x.id] = true; });

    desenha();
  }

  function fechar() {
    if (!jan) return;
    const j = jan;
    jan = null;
    el = null;
    try { j.fechar(); } catch (erro) { }
  }

  /** A janela menor: a fila está vazia, mas a lista de presença continua disponível. */
  function desenhaVazio() {
    el.innerHTML =
      '<div class="row" style="align-items:center"><h2 style="margin:0;flex:1">Reunião</h2>' +
        '<button type="button" class="sec sm" data-fechar>Fechar</button></div>' +
      '<p class="sub">Ninguém aguardando na fila agora, então não há quem classificar ou finalizar. ' +
        'A lista de presença continua disponível: ela traz também quem já foi atendido hoje.</p>' +
      '<div class="acs"><button type="button" class="sec" data-pres>📋 Lista de presença</button>' +
        '<button type="button" class="sec" data-fechar>Fechar</button></div>';
    liga();
  }

  function desenha() {
    if (!el) return;
    if (!fila.length) { desenhaVazio(); return; }

    const pode = tec();
    const linhas = fila.map(x => {
      const reu = nrm(x.classificacao).indexOf('REUNI') === 0;
      return '<label><input type="checkbox" class="reuC" data-id="' + e(x.id) + '"' +
          (marcados[x.id] ? ' checked' : '') + '>' +
        '<span style="flex:1">' + e(x.nome) +
          ' <small class="sub">' + e(x.classificacao || 'sem status') + ' · chegou ' + e(horaDe(x.entrada)) +
          (reu ? ' · <b>REUNIÃO</b>' : '') + '</small></span></label>';
    }).join('');

    el.innerHTML =
      '<div class="row" style="align-items:center"><h2 style="margin:0;flex:1">Reunião</h2>' +
        '<button type="button" class="sec sm" data-fechar>Fechar</button></div>' +
      '<p class="sub">Marque as pessoas da reunião. <b>Classificar</b> só muda a classificação para ' +
        'REUNIÃO (elas vão para o fim da fila do psicossocial). <b>Finalizar</b> registra todas de ' +
        'uma vez como atendimento psicossocial com a demanda escolhida.</p>' +
      '<div class="chips-f">' +
        '<button type="button" class="sec sm" data-marca="reu">Só REUNIÃO</button>' +
        '<button type="button" class="sec sm" data-marca="sem">Sem triagem</button>' +
        '<button type="button" class="sec sm" data-marca="todos">Todos</button>' +
        '<button type="button" class="sec sm" data-marca="nenhum">Nenhum</button>' +
      '</div>' +
      '<div class="rlist" id="reuL">' + linhas + '</div>' +
      '<p class="sub" id="reuN"></p>' +
      '<div class="g2">' +
        '<div><label for="reuD">Tipo de reunião (aplica a todos os marcados)</label>' +
          '<select id="reuD">' +
            demandas.map(d => '<option value="' + e(d.nome) + '"' + (nrm(d.nome) === 'REUNIAO' ? ' selected' : '') + '>' + e(d.nome) + '</option>').join('') +
          '</select></div>' +
        '<div><label for="reuT">Descrição (opcional, vai para todos)</label><input id="reuT" maxlength="1500"></div>' +
      '</div>' +
      '<div class="acs">' +
        '<button type="button" class="sec" data-pres title="Lista para assinatura: pessoas do dia (as de REUNIÃO já marcadas), data, tipo, técnico">📋 Lista de presença</button>' +
        '<button type="button" class="sec" data-cls>Classificar como REUNIÃO</button>' +
        (pode
          ? '<button type="button" class="ok" data-fin>Finalizar reunião</button>'
          : '<span class="sub">Finalizar: só quem atende o psicossocial.</span>') +
      '</div>';

    liga();
    conta();
  }

  function liga() {
    el.querySelectorAll('[data-fechar]').forEach(b => { b.onclick = fechar; });
    el.querySelectorAll('.reuC').forEach(c => {
      c.onchange = () => {
        if (c.checked) marcados[c.dataset.id] = true;
        else delete marcados[c.dataset.id];
        conta();
      };
    });
    el.querySelectorAll('[data-marca]').forEach(b => {
      b.onclick = () => {
        const q = b.dataset.marca;
        marcados = {};
        fila.forEach(x => {
          const reu = nrm(x.classificacao).indexOf('REUNI') === 0;
          if (q === 'todos' || (q === 'reu' && reu) || (q === 'sem' && !x.triado)) marcados[x.id] = true;
        });
        el.querySelectorAll('.reuC').forEach(c => { c.checked = !!marcados[c.dataset.id]; });
        conta();
      };
    });
    const pr = el.querySelector('[data-pres]');
    if (pr) pr.onclick = () => presenca();
    const cl = el.querySelector('[data-cls]');
    if (cl) cl.onclick = () => classificar(cl);
    const fin = el.querySelector('[data-fin]');
    if (fin) fin.onclick = () => finalizar(fin);
  }

  function marcadas() {
    return fila.filter(x => marcados[x.id]);
  }

  /** A linha do original: quantas marcadas e quantas vão sair da fila. */
  function conta() {
    const n = el && el.querySelector('#reuN');
    if (!n) return;
    const l = marcadas();
    const f = l.filter(x => nrm(x.classificacao).indexOf('REUNI') === 0).length;
    n.textContent = l.length + ' pessoa(s) marcada(s)' +
      (l.length
        ? ': ' + f + ' classificada(s) como REUNIÃO (finaliza)' +
          (l.length - f ? ', ' + (l.length - f) + ' com outro atendimento (só ganha o registro da reunião e continua na fila)' : '')
        : '') + '.';
  }

  /** Trava de 90 s no botão (o clique duplo já lançou linha repetida no sistema antigo). */
  function comTrava(b, texto, fn) {
    if (trava && Date.now() - trava < 90000) {
      App.aviso('Aguarde: ainda processando o anterior.', 'err');
      return;
    }
    trava = Date.now();
    const txt = b ? b.innerHTML : '';
    if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>' + e(texto || 'Processando…'); }
    Promise.resolve(fn()).finally(() => {
      trava = 0;
      if (b && b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    });
  }

  function classificar(b) {
    const l = marcadas();
    if (!l.length) return App.aviso('Marque pelo menos uma pessoa.', 'err');
    comTrava(b, 'Classificando…', async () => {
      const r = await App.tarefa(() => BD.rpc('fila_reuniao_classificar', { p_chegadas: l.map(x => x.id) }));
      if (!r) return;
      fechar();
      App.aviso(r.mensagem || 'Classificadas como REUNIÃO.', 'ok');
      if (typeof Fila !== 'undefined' && Fila.carregar) Fila.carregar();
    });
  }

  async function finalizar(b) {
    const l = marcadas();
    if (!l.length) return App.aviso('Marque pelo menos uma pessoa.', 'err');
    if (!demandas.length) return App.aviso('Não há demanda de reunião cadastrada. Fale com o Adm.', 'err');
    const dem = ($('reuD') || {}).value || demandas[0].nome;
    const seg = l.filter(x => nrm(x.classificacao).indexOf('REUNI') !== 0).map(x => x.nome);
    const ok = await App.confirmar('Finalizar a reunião para ' + l.length + ' pessoa(s)? Cada uma vai para o ' +
      'REGISTRO como atendimento psicossocial.' +
      (seg.length ? ' Com OUTRO atendimento (ganham o registro da reunião, mas CONTINUAM na fila para o ' +
        'atendimento delas): ' + seg.join('; ') + '.' : ''), 'Finalizar');
    if (!ok) return;

    comTrava(b, 'Finalizando…', async () => {
      const r = await App.tarefa(() => BD.rpc('fila_reuniao_finalizar', {
        p_chegadas: l.map(x => x.id),
        p_demanda: dem,
        p_desc: ($('reuT') || {}).value || ''
      }));
      if (!r) return;
      fechar();
      App.aviso(r.mensagem || 'Reunião finalizada.', 'ok');
      if (typeof Fila !== 'undefined' && Fila.carregar) Fila.carregar();
      if (App.atual() === 'dia' && typeof Dia !== 'undefined' && Dia.recarregar) Dia.recarregar();
    });
  }

  // =====================================================================================
  // A lista de presença
  // =====================================================================================
  let presD = null;    // { tecnicos:[{nome, ass}], modelo }
  let presP = [];      // as pessoas do dia
  let presJan = null, presEl = null;
  let presMarc = {};   // índice em presP → marcada

  /** Cabeçalho padrão (igual ao modelo da equipe). Cada linha vira uma linha no papel. */
  function cabPadrao() {
    return 'TEMA: \nDATA: ' + hojeBR() + '    HORÁRIO: ' + horaBR() + 'h.\nFACILITADORA: \n' +
      'LOCAL: Centro de Referência de Assistência Social – CRAS Jardim Brasília';
  }

  const LOCAL_PADRAO = 'Centro de Referência de Assistência Social – CRAS Jardim Brasília';
  /** O local da última lista (fica guardado no computador; padrão: o CRAS). */
  function localGuardado() {
    try { return localStorage.getItem('cras_pres_local') || LOCAL_PADRAO; } catch (erro) { return LOCAL_PADRAO; }
  }
  function hojeIso() {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  /**
   * 09/12: o cabeçalho montado pelos campos, nas mesmas 4 linhas do modelo da equipe
   * (TEMA / DATA + HORÁRIO / FACILITADORA / LOCAL). Pura (testada no Node).
   */
  function cabDosCampos(o) {
    o = o || {};
    const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(o.data || ''));
    const data = dia ? dia[3] + '/' + dia[2] + '/' + dia[1] : String(o.data || '');
    const hora = String(o.hora || '').slice(0, 5);
    return 'TEMA: ' + String(o.tema || '').trim() + '\n' +
      'DATA: ' + data + '    HORÁRIO: ' + (hora ? hora + 'h.' : '') + '\n' +
      'FACILITADORA: ' + String(o.fac || '').trim() + '\n' +
      'LOCAL: ' + (String(o.local || '').trim() || LOCAL_PADRAO);
  }

  /** Marca o(s) facilitador(es) na linha que começa com FACILITADOR (mantém o rótulo). */
  function facilitador(cab, ass) {
    const ls = String(cab || '').split('\n');
    const i = ls.findIndex(l => /^\s*FACILITADOR/i.test(l));
    const rot = i >= 0 ? ls[i].split(':')[0].trim() : 'FACILITADORA';
    const nova = rot + ': ' + ass;
    if (i >= 0) ls[i] = nova; else ls.push(nova);
    return ls.join('\n');
  }

  /**
   * Rótulo em negrito: MAIÚSCULAS terminadas em ":" no começo da linha ou depois de 3 espaços
   * (a mesma regra do presRotHtml do original e do aj_presencaRotulos_ do ajudante).
   */
  function rotHtml(ln) {
    let out = '', ult = 0;
    const re = /(^|\s{3,}|\t)([^\s:][^:]{0,40}?:)/g;
    let m;
    while ((m = re.exec(ln))) {
      const rot = m[2], ini = m.index + m[1].length;
      if (/[a-zà-ÿ]/.test(rot)) continue; // tem minúscula = não é rótulo
      out += e(String(ln).slice(ult, ini)) + '<b>' + e(rot) + '</b>';
      ult = ini + rot.length;
    }
    return (out + e(String(ln).slice(ult))).replace(/ {2}/g, ' &nbsp;');
  }

  /**
   * A lista em HTML (a reserva quando não há modelo). As mesmas colunas do papel oficial:
   * Nº / NOME COMPLETO / TELEFONE / PAIF. O <thead> repete em cada página.
   */
  function htmlLista(o) {
    const pessoas = (o.pessoas || []).slice(0, 300);
    const branco = Math.max(0, Math.min(80, parseInt(o.branco, 10) || 0));
    const linhas = pessoas.map((x, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' +
        e(String(x.nome || '').toUpperCase()) + '</td><td>' + e(x.tel || '') + '</td><td></td></tr>').join('') +
      Array.from({ length: branco }, (_, i) => '<tr><td class="c">' + (pessoas.length + i + 1) +
        '</td><td></td><td></td><td></td></tr>').join('');
    const titulo = [String(o.titulo || 'LISTA DE PRESENÇA').trim() || 'LISTA DE PRESENÇA',
      String(o.tipo || '').trim().toUpperCase()].filter(String).join(' – ');
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + e(titulo) + '</title>' +
      '<style>@page{size:A4;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;margin:0;color:#000}' +
      'h1{font-size:14pt;text-align:center;margin:6px 0 10px}' +
      'table.l{width:100%;border-collapse:collapse;margin-top:8px}' +
      'table.l th,table.l td{border:1px solid #000;padding:7px 6px;height:18px}' +
      'table.l th{background:#eee}.c{text-align:center;width:1%;white-space:nowrap}tr{page-break-inside:avoid}</style>' +
      '</head><body><h1>' + e(titulo) + '</h1>' +
      (o.cab || []).map(l => '<p style="margin:0 0 3px">' + (rotHtml(l) || '&nbsp;') + '</p>').join('') +
      '<table class="l"><thead><tr><th class="c">Nº</th><th>NOME COMPLETO</th>' +
      '<th style="width:24%">TELEFONE</th><th style="width:11%">PAIF</th></tr></thead><tbody>' + linhas +
      '</tbody></table></body></html>';
  }

  /**
   * As pessoas do dia para a lista de presença.
   * 09/12 (app Fim do dia): usa o dia INTEIRO (dia_relatorio, sql/41), que continua cheio
   * depois de finalizar o dia. A dia_lista, depois de finalizar, só mostra quem chegou depois
   * do fechamento. Sem o sql/41 rodado, volta para a dia_lista (como era antes).
   */
  async function pessoasDoDia() {
    try {
      const r = await BD.rpc('dia_relatorio');
      return { itens: (r && r.lista) || [] };
    } catch (erro) {
      return BD.rpc('dia_lista');
    }
  }

  async function presenca() {
    if (presJan && presJan.el && presJan.el.isConnected === false) { presJan = null; presEl = null; }
    if (presJan) return;
    presJan = App.janela('', true);
    presEl = presJan.el;
    presEl.innerHTML = '<p class="sub"><span class="spin"></span>Carregando a lista de presença…</p>';

    let d = null, dia = null;
    try {
      d = await BD.rpc('presenca_dados');
      dia = await pessoasDoDia();
      // 09/12 (app Fim do dia): a lista pode ser aberta sem a janela da Reunião. Aí a fila
      // ainda não foi lida: lê agora, para saber quem está aguardando.
      if (!jan) {
        try { const fr = await BD.rpc('fila_hoje'); fila = (fr && fr.itens) || []; } catch (erro) { fila = []; }
      }
    } catch (erro) {
      presEl.innerHTML = '<h2>Lista de presença</h2><p class="sub">' + e(erro.message || String(erro)) + '</p>' +
        '<div class="acs"><button type="button" class="sec" data-fechar>Fechar</button></div>';
      ligaPres();
      return;
    }
    presD = d || { tecnicos: [], modelo: false };

    // As pessoas do dia: a fila (aguardando) + a lista do dia (quem chegou hoje, inclusive quem
    // já foi atendido). Uma por nome; ficam marcadas as de REUNIÃO (classificação ou demanda).
    const todos = ((dia && dia.itens) || []).slice();
    const naFila = {};
    fila.forEach(x => { if (x && x.nome) naFila[nrm(x.nome)] = true; });
    const vistos = {}, pes = [];
    todos.forEach(x => {
      const k = nrm(x.nome);
      if (!k || vistos[k]) return;
      vistos[k] = true;
      const reu = nrm(x.classificacao).indexOf('REUNI') === 0 ||
        (x.atendimentos || []).some(a => (a.demandas || []).some(dm => nrm(dm).indexOf('REUNI') === 0));
      pes.push({ nome: x.nome, cpf: x.cpf || '', tel: '', esp: !!naFila[k], reu: reu });
    });
    fila.forEach(x => {
      const k = nrm(x.nome);
      if (!k || vistos[k]) return;
      vistos[k] = true;
      pes.push({ nome: x.nome, cpf: x.cpf || '', tel: '', esp: true, reu: nrm(x.classificacao).indexOf('REUNI') === 0 });
    });
    const ordem = x => (x.reu ? 0 : x.esp ? 1 : 2);
    pes.sort((a, b) => (ordem(a) - ordem(b)) || a.nome.localeCompare(b.nome, 'pt-BR'));
    presP = pes;

    const marcadasAntes = marcadas();
    presMarc = {};
    presP.forEach((x, i) => {
      const daReuniao = marcadasAntes.some(m => nrm(m.nome) === nrm(x.nome));
      if (x.reu || daReuniao) presMarc[i] = true;
    });

    const dem = demandas.map(d => d.nome);
    const tipoPadrao = 'RODA DE CONVERSA';

    presEl.innerHTML =
      '<div class="row" style="align-items:center"><h2 style="margin:0;flex:1">Lista de presença</h2>' +
        '<button type="button" class="sec sm" data-fechar>Fechar</button></div>' +
      // 09/12 (Irving: "na lista de presença tem que dar pra selecionar os nomes"): as pessoas
      // vêm PRIMEIRO, em linhas grandes de tocar, com busca, contador e "acrescentar um nome".
      '<div class="prPes">' +
        '<div class="row" style="align-items:center"><h3 style="margin:0;flex:1">Quem vai na lista</h3>' +
          '<span class="tg az" id="prConta"></span></div>' +
        '<p class="sub" style="margin:4px 0 8px">Toque no nome para marcar ou desmarcar. Vêm marcadas as de REUNIÃO.</p>' +
        '<div class="chips-f">' +
          '<button type="button" class="sec sm" data-pp="todos">Todos</button>' +
          '<button type="button" class="sec sm" data-pp="fila">REUNIÃO + aguardando</button>' +
          '<button type="button" class="sec sm" data-pp="reu">Só REUNIÃO</button>' +
          '<button type="button" class="sec sm" data-pp="nenhum">Nenhum</button>' +
        '</div>' +
        (presP.length > 8 ? '<input id="prBusca" type="search" placeholder="Procurar um nome na lista" autocomplete="off">' : '') +
        '<div class="rlist prRl" id="prRl"></div>' +
        '<div class="row prMais"><input id="prNovo" class="cresce" maxlength="120" placeholder="Acrescentar um nome que não está acima" autocomplete="off">' +
          '<button type="button" class="sec sm" id="prNovoB">+ Pôr na lista</button></div>' +
      '</div>' +
      '<h3 style="margin:16px 0 4px">Cabeçalho</h3>' +
      '<div class="g2">' +
        '<div><label for="prTi">Título</label><input id="prTi" value="LISTA DE PRESENÇA" maxlength="80"></div>' +
        '<div><label for="prT">Tipo da reunião <small style="font-weight:400">(escolha ou escreva)</small></label>' +
          '<input id="prT" list="prTl" maxlength="80" value="' + e(tipoPadrao) + '"><datalist id="prTl">' +
          ['RODA DE CONVERSA', 'PAIF', 'CONDICIONALIDADE'].concat(dem)
            .filter((n, i, a) => a.indexOf(n) === i).map(n => '<option value="' + e(n) + '">').join('') +
          '</datalist></div>' +
      '</div>' +
      // 09/12 (Irving: "melhorar a forma de preencher o cabeçalho"): em vez de editar o texto
      // inteiro, um campo por linha do cabeçalho. O texto final é montado sozinho (cabDosCampos)
      // e fica num "Ver / editar o texto" para quem quiser mexer à mão.
      '<div class="g2 prCampos">' +
        '<div class="s2"><label for="prTema">Tema</label><input id="prTema" maxlength="120" placeholder="Ex.: Direitos da pessoa idosa"></div>' +
        '<div><label for="prData">Data</label><input id="prData" type="date" value="' + e(hojeIso()) + '"></div>' +
        '<div><label for="prHora">Horário</label><input id="prHora" type="time" value="' + e(horaBR()) + '"></div>' +
        '<div class="s2"><label>Facilitador(a) <small style="font-weight:400">(toque para marcar um ou mais)</small></label>' +
          '<div class="chips-f" id="prR">' +
            ((presD.tecnicos || []).map(t => '<label class="ck"><input type="checkbox" class="prRc" value="' + e(t.ass || t.nome) + '"> ' + e(t.nome || t.ass) + '</label>').join('') ||
              '<span class="sub">Nenhum técnico ativo.</span>') +
          '</div>' +
          '<input id="prFac" maxlength="160" placeholder="Ou escreva aqui (ex.: alguém de fora)"></div>' +
        '<div class="s2"><label for="prLocal">Local</label><input id="prLocal" maxlength="160" value="' + e(localGuardado()) + '"></div>' +
      '</div>' +
      '<details class="prTexto"><summary>Ver / editar o texto do cabeçalho</summary>' +
        '<p class="sub" style="margin:4px 0">É assim que sai no papel. Mexeu aqui, os campos de cima param de mudar o texto (o botão "Refazer pelos campos" volta).</p>' +
        '<textarea id="prCab" rows="5"></textarea>' +
        '<button type="button" class="sec sm" id="prRefaz">Refazer pelos campos</button></details>' +
      '<label for="prB">Linhas em branco no fim (para quem chegar depois)</label>' +
      '<input id="prB" type="number" min="0" max="80" value="' +
        Math.max(5, 25 - presP.filter((_, i) => presMarc[i]).length) + '" style="max-width:120px">' +
      (presD.modelo ? '' : '<p class="sub">A lista está sem o modelo do Google Docs: ela sai pela lista em HTML ' +
        '(mesmas colunas). O Adm preenche o modelo em Configurações → Planilhas e modelos.</p>') +
      '<div class="acs"><button type="button" class="ok" data-gerar><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg> Gerar lista</button>' +
        '<button type="button" class="sec" data-fechar>Cancelar</button></div>';

    ligaPres();
  }

  function ligaPres() {
    if (!presEl) return;
    presEl.querySelectorAll('[data-fechar]').forEach(b => { b.onclick = () => fecharPres(); });
    desenhaPes();
    presEl.querySelectorAll('[data-pp]').forEach(b => {
      b.onclick = () => {
        const q = b.dataset.pp;
        presP.forEach((x, i) => {
          presMarc[i] = q === 'todos' || (q === 'reu' && x.reu) || (q === 'fila' && (x.reu || x.esp)) || (q !== 'nenhum' && x.extra);
        });
        desenhaPes();
      };
    });
    const bu = $('prBusca');
    if (bu) bu.addEventListener('input', desenhaPes);
    const novo = $('prNovo'), novoB = $('prNovoB');
    const poe = () => {
      const nome = String((novo && novo.value) || '').replace(/\s+/g, ' ').trim();
      if (nome.length < 2) { if (novo) novo.focus(); return; }
      const ja = presP.findIndex(x => nrm(x.nome) === nrm(nome));
      if (ja >= 0) presMarc[ja] = true;
      else { presP.push({ nome: nome, cpf: '', tel: '', esp: false, reu: false, extra: true }); presMarc[presP.length - 1] = true; }
      novo.value = '';
      if (bu) bu.value = '';
      desenhaPes();
      novo.focus();
    };
    if (novoB) novoB.onclick = poe;
    if (novo) novo.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); poe(); } });
    // Os campos do cabeçalho montam o texto (a menos que a pessoa tenha editado o texto à mão).
    let aMao = false;
    const monta = () => {
      const ta = $('prCab');
      if (!ta || aMao) return;
      const marc = Array.from(presEl.querySelectorAll('.prRc:checked')).map(x => x.value);
      const escrito = String(($('prFac') || {}).value || '').trim();
      ta.value = cabDosCampos({
        tema: ($('prTema') || {}).value, data: ($('prData') || {}).value, hora: ($('prHora') || {}).value,
        fac: marc.concat(escrito ? [escrito] : []).join(' / '), local: ($('prLocal') || {}).value
      });
    };
    ['prTema', 'prData', 'prHora', 'prFac', 'prLocal'].forEach(id => { const x = $(id); if (x) x.addEventListener('input', monta); });
    presEl.querySelectorAll('.prRc').forEach(c => { c.onchange = monta; });
    const ta = $('prCab');
    if (ta) ta.addEventListener('input', () => { aMao = true; });
    const rf = $('prRefaz');
    if (rf) rf.onclick = () => { aMao = false; monta(); };
    const lc = $('prLocal');
    if (lc) lc.addEventListener('change', () => { try { localStorage.setItem('cras_pres_local', lc.value.trim()); } catch (erro) { } });
    monta();
    const g = presEl.querySelector('[data-gerar]');
    if (g) g.onclick = () => gerar(g);
  }

  /** Desenha as pessoas (com a busca) e o contador de marcadas. */
  function desenhaPes() {
    const box = $('prRl');
    if (!box) return;
    const q = nrm(($('prBusca') || {}).value || '');
    const rot = x => x.extra ? 'acrescentado' : x.reu ? 'REUNIÃO' : x.esp ? 'aguardando' : 'atendido hoje';
    const vis = presP.map((x, i) => [x, i]).filter(([x]) => !q || nrm(x.nome).indexOf(q) >= 0);
    box.innerHTML = vis.map(([x, i]) => '<label class="' + (presMarc[i] ? 'on' : '') + '"><input type="checkbox" class="prC" data-i="' + i + '"' +
        (presMarc[i] ? ' checked' : '') + '><span style="flex:1">' + e(x.nome) + ' <small class="sub">· ' + rot(x) + '</small></span></label>').join('') ||
      '<p class="sub" style="margin:6px">' + (presP.length ? 'Nenhum nome com essa busca.' : 'Ninguém no dia ainda. Acrescente os nomes abaixo.') + '</p>';
    box.querySelectorAll('.prC').forEach(c => {
      c.onchange = () => { presMarc[c.dataset.i] = c.checked; c.closest('label').classList.toggle('on', c.checked); conta(); };
    });
    conta();
  }
  function conta() {
    const n = presP.filter((_, i) => presMarc[i]).length;
    const t = $('prConta');
    if (t) t.textContent = n + (n === 1 ? ' marcada' : ' marcadas');
  }

  function fecharPres() {
    if (!presJan) return;
    const j = presJan;
    presJan = null;
    presEl = null;
    try { j.fechar(); } catch (erro) { }
  }

  function gerar(b) {
    const pessoas = presP.filter((_, i) => presMarc[i])
      .map(x => ({ nome: x.nome, tel: x.tel || '' }));
    const branco = Math.max(0, Math.min(80, parseInt(($('prB') || {}).value, 10) || 0));
    const titulo = String(($('prTi') || {}).value || '').trim() || 'LISTA DE PRESENÇA';
    const tipo = String(($('prT') || {}).value || '').trim();
    const cab = String(($('prCab') || {}).value || '').replace(/\s+$/, '').split('\n');

    if (trava && Date.now() - trava < 90000) return App.aviso('Aguarde: ainda gerando a anterior.', 'err');
    trava = Date.now();
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Gerando…';

    if (presD && presD.modelo) {
      BD.ajudante('presencaGerar', { titulo: titulo, tipo: tipo, linhas: cab, pessoas: pessoas, branco: branco })
        .then(r => {
          if (r) Form.mostrarPdf(r, 'Lista de presença (' + pessoas.length + ')');
        })
        .catch(erro => App.aviso(erro.message || String(erro), 'err'))
        .finally(() => { trava = 0; if (b.isConnected) { b.disabled = false; b.innerHTML = txt; } });
      return;
    }

    // Sem modelo: a lista em HTML, numa janela para imprimir (o mesmo recurso do original).
    const html = htmlLista({ titulo: titulo, tipo: tipo, cab: cab, pessoas: pessoas, branco: branco });
    let w = null;
    try { w = window.open('', '_blank'); } catch (erro) { w = null; }
    trava = 0;
    if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    if (!w) return App.aviso('O navegador bloqueou a janela da lista. Libere a janela de impressão e tente de novo.', 'err');
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch (erro) { } }, 400);
  }

  return { abrir, presenca, cabPadrao, cabDosCampos, rotHtml, htmlLista, facilitador };
})();
