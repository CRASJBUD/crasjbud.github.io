/* =====================================================================================
   estatistica.js — PARTE 6a/6b: a tela "Estatística" (na barra de abas, como hoje).
   É o rEst/euTabela/euSalvar/euPdf do sistema antigo (Index.html antigo ~1908–1919,
   2244–2245, 2293–2298), com os mesmos textos e a mesma tabela.
   O que mudou em relação ao antigo, e por quê:
     • a conta é feita pelo BANCO na hora (estat_mes), então não existe mais o botão
       "Gerar estatística do dia": abrir a tela já mostra os números de agora;
     • a planilha do mês recebe os números sozinha às 17:30, de novo ao finalizar o dia e
       quando o Adm aperta "Mandar para a planilha agora" (no lugar de "Gerar para todos" e
       "Refazer o mês");
     • as linhas de fórmula (7, 15, 17, 18) são calculadas aqui na tela, com os números que
       estão nos campos (mudou um número, a fórmula acompanha antes de salvar);
     • dias antes de EST_INICIO (o sistema antigo cuidou deles) e dias que ainda não chegaram
       ficam sem campo para digitar.
   Não há tempo real: os números são lidos ao abrir a tela, ao trocar o mês e depois de salvar.
   ===================================================================================== */
const Estat = (() => {
  const e = App.esc;
  const $ = id => document.getElementById(id);
  const p2 = n => ('0' + n).slice(-2);
  const PERF_TXT = { OFICIAL: 'Oficial administrativo', PSICOSSOCIAL: 'Psicossocial', GERAL: 'Geral (recepção + administrativo + psicossocial)' };
  const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

  // ---------- funções puras (testadas no Node) ----------

  /** As fórmulas da planilha: 7 = 11 + 13 + 21; 15 = 7 × 4; 17 = 7; 18 = 7 × 3. val(r) → número. */
  function formula(r, val) {
    const n7 = (Number(val(11)) || 0) + (Number(val(13)) || 0) + (Number(val(21)) || 0);
    if (r === 7) return n7;
    if (r === 15) return n7 * 4;
    if (r === 17) return n7;
    if (r === 18) return n7 * 3;
    return 0;
  }

  /** O que aparece no campo: o número final do dia, ou vazio quando é 0 / não tem. */
  function textoCel(v) {
    return v === 0 || v === null || v === undefined || v === '' ? '' : String(v);
  }

  /** 'aaaa-mm-dd' de um dia do mês. */
  function isoDia(ano, mes, d) { return ano + '-' + p2(mes) + '-' + p2(d); }

  /** O dia aceita digitação? Só de EST_INICIO até hoje (as datas vêm do banco, em aaaa-mm-dd). */
  function diaAberto(iso, inicio, hoje) {
    return (!inicio || iso >= String(inicio).slice(0, 10)) && (!hoje || iso <= String(hoje).slice(0, 10));
  }

  /** Quais dias mostrar: os úteis sempre; fim de semana só com número (ou com o botão ligado). */
  function diasVisiveis(dias, itens, mostrarFds) {
    const temV = d => itens.some(x => x.tp !== 'F' && d.v && Number(d.v[x.r]) > 0);
    return dias.filter(d => !d.fds || mostrarFds || temV(d));
  }

  /** As células que mudaram em relação ao que veio do banco: [{r, d, v}] (v '' = apagar). */
  function mudadas(atual, orig) {
    return Object.keys(atual).filter(k => atual[k] !== orig[k]).map(k => {
      const p = k.split('_');
      return { r: Number(p[0]), d: Number(p[1]), v: atual[k] };
    });
  }

  /** Só números (até 4 dígitos), como o oninput do antigo. */
  function soNumero(v) { return String(v || '').replace(/\D/g, '').slice(0, 4); }

  /** 'aaaa-mm-dd' → 'dd/mm'. */
  function ddmm(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] : '';
  }

  /** Link de uma aba da planilha (só https; o gid vai no fim, depois do #). */
  function linkAba(url, gid) {
    if (!/^https:\/\//i.test(String(url || ''))) return '';
    const base = String(url).split('#')[0];
    return gid === null || gid === undefined || gid === '' ? base : base + '#gid=' + encodeURIComponent(gid);
  }

  // ---------- estado da tela ----------
  let el = null;
  let mes = '';          // 'aaaa-mm' do seletor
  let D = null;          // o último estat_mes
  let orig = {};         // 'linha_dia' → texto que veio do banco (para saber o que mudou)
  let mostrarFds = false;

  function hojeMes() {
    const d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1);
  }
  function anoMes() {
    const m = /^(\d{4})-(\d{2})$/.exec(mes || hojeMes());
    return m ? [Number(m[1]), Number(m[2])] : [new Date().getFullYear(), new Date().getMonth() + 1];
  }

  // ---------- abrir ----------
  function abrir(elemento) {
    el = elemento;
    mes = mes || hojeMes();
    el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando…</div>';
    carrega();
  }

  async function carrega() {
    const [an, me] = anoMes();
    const r = await App.tarefa(() => BD.rpc('estat_mes', { p_ano: an, p_mes: me }), '');
    if (!el || !el.isConnected) return;
    if (r === undefined) {
      if (!D) el.innerHTML = '<div class="card"><p class="sub">Não deu para carregar a estatística.</p></div>';
      return;
    }
    D = r;
    await juntaAntigos(D);
    if (!el || !el.isConnected) return;
    desenha();
  }

  /**
   * (06/12, sql/34) Mês com dias antes do EST_INICIO: busca os números que o ajudante copiou da
   * planilha do sistema antigo (estat_antigo) e põe nesses dias, marcados com ant = true.
   * Eles aparecem cinza e sem deixar digitar (quem manda neles é a planilha), mas entram nas
   * fórmulas e no Total. Se o sql/34 ainda não rodou, a tabela fica como antes (vazia).
   */
  async function juntaAntigos(u) {
    const ini = u.inicio ? String(u.inicio).slice(0, 10) : '';
    if (!ini || isoDia(u.ano, u.mes, 1) >= ini) return;
    let ant = {};
    try { ant = (await BD.rpc('estat_antigo', { p_ano: u.ano, p_mes: u.mes })) || {}; }
    catch (erro) { return; }
    (u.dias || []).forEach(d => {
      if (isoDia(u.ano, u.mes, d.d) >= ini) return;
      d.ant = true;
      d.v = ant[d.d] || ant[String(d.d)] || {};
      d.a = {};
    });
    u.temAntigo = Object.keys(ant).length > 0;
  }

  // ---------- desenhar ----------
  function desenha() {
    const u = D;
    el.innerHTML =
      '<div class="card">' +
        '<div class="row hdrA" style="align-items:flex-start">' +
          '<h2 style="margin:0;flex:1">Estatística · ' + e(MESES[u.mes - 1] || '') + ' ' + e(u.ano) + '</h2>' +
          '<div class="euMesBx">' +
            '<input type="month" id="estMes" value="' + e(u.ano + '-' + p2(u.mes)) + '">' +
            '<button type="button" class="ok" id="estSalvar" title="Grava o que você digitou na tabela. Depois de salvo, o sistema não troca esses números.">Salvar estatística</button>' +
          '</div>' +
        '</div>' +
        '<p class="sub">Aparecem só as linhas do seu perfil (' + e(PERF_TXT[u.perfil] || u.perfil) + (u.gestao ? ' + gestão' : '') + '). ' +
          '<b>(auto)</b> = o sistema conta sozinho (você pode corrigir); <b>(fórmula)</b> = calculado pela planilha; o resto você digita. ' +
          'Passe o mouse no nome da coluna para ver a regra. O sistema conta sozinho durante o dia; a planilha do mês recebe os números às 17:30 ' +
          'e de novo quando o dia é finalizado.</p>' +
        ((u.adm || u.pdf)
          ? '<div class="row acW">' +
              (u.adm ? '<button type="button" class="sec" id="estMandar" title="O ajudante escreve o mês na planilha em até 1 minuto (no horário de expediente)">Mandar para a planilha agora</button>' : '') +
              (u.adm ? '<button type="button" class="sec" id="estRel" title="Abre os relatórios do mês escolhido acima (RMA, Acompanhamento, Benefícios e Famílias incluídas)">📑 Relatórios do mês (RMA)</button>' : '') +
              (u.pdf ? '<button type="button" class="sec" id="estPdf" title="Uma página por aba (cada pessoa + TOTAL), como impressão da planilha">📄 PDF do mês (todas as abas)</button><span id="estPdfL"></span>' : '') +
            '</div>'
          : '') +
        '<div id="estTabW"></div>' +
        planilhaHtml(u) +
      '</div>';

    $('estMes').onchange = async () => {
      const novo = $('estMes').value || hojeMes();
      if (Object.keys(mudancas()).length &&
          !(await App.confirmar('Há números digitados que não foram salvos. Trocar de mês e perder esses números?', 'Trocar de mês', true))) {
        $('estMes').value = u.ano + '-' + p2(u.mes);
        return;
      }
      mes = novo;
      carrega();
    };
    $('estSalvar').onclick = () => salvar($('estSalvar'));
    if ($('estMandar')) $('estMandar').onclick = () => mandar($('estMandar'));
    if ($('estRel')) $('estRel').onclick = () => {
      if (typeof Relatorios !== 'undefined') Relatorios.abrir(u.ano, u.mes);
      else App.aviso('Os relatórios do mês não carregaram. Recarregue a página.', 'err');
    };
    if ($('estPdf')) $('estPdf').onclick = () => pdf($('estPdf'));
    tabela(false);
  }

  /** Os links do fim: minha aba e a planilha do mês (TOTAL), e até que dia ela já recebeu. */
  function planilhaHtml(u) {
    const p = u.planilha;
    if (!p || !p.url) {
      // Mês inteiro antes do início do sistema novo: os números dele estão só na planilha do
      // sistema antigo (o banco não tem). O link aparece depois que o ajEstLigarAntigos roda.
      const ini = u.inicio ? String(u.inicio).slice(0, 7) : '';
      if (ini && (u.ano + '-' + p2(u.mes)) < ini) {
        return '<p class="sub">Mês do sistema antigo: os números e o link da planilha aparecem aqui depois que ela for ligada ao sistema (ajEstLigarAntigos).</p>';
      }
      return '<p class="sub">A planilha deste mês ainda não existe: ela é criada na primeira cópia (às 17:30, ao finalizar o dia ou pelo botão do Adm).</p>';
    }
    const minha = p.aba !== null && p.aba !== undefined && p.aba !== '' ? linkAba(p.url, p.aba) : '';
    const total = linkAba(p.url, p.total_gid);
    return '<div class="estPl">' +
      (minha ? '<a class="abrir" href="' + e(minha) + '" target="_blank" rel="noopener">↗ Abrir minha aba</a>' : '') +
      (total ? '<a class="abrir" href="' + e(total) + '" target="_blank" rel="noopener">↗ Planilha do mês (TOTAL)</a>' : '') +
      (p.copiado_ate ? '<span class="sub">Planilha atualizada até ' + e(ddmm(p.copiado_ate)) + '.</span>' : '') +
      (u.adm && p.erro ? '<span class="sub" style="color:#b42318">Última cópia com erro: ' + e(p.erro) + '</span>' : '') +
      '</div>';
  }

  /** A tabela horizontal (itens nas linhas, dias nas colunas, Total no fim). keep = manter o digitado. */
  function tabela(keep) {
    const caixa = $('estTabW');
    if (!caixa) return;
    const atual = keep ? valoresCampos() : null;
    const u = D, itens = u.itens || [], dias = u.dias || [];
    const ds = diasVisiveis(dias, itens, mostrarFds);
    const nf = dias.filter(d => d.fds).length;
    if (!keep) orig = {};
    const ini = u.inicio ? String(u.inicio).slice(0, 10) : '';
    const hoje = u.hoje ? String(u.hoje).slice(0, 10) : '';

    caixa.innerHTML =
      '<div class="row" style="margin-top:10px"><small class="sub" style="flex:1">' +
        (mostrarFds ? 'Mostrando todos os dias.' : 'Fins de semana escondidos (aparecem se tiverem número).') + '</small>' +
        (nf ? '<button type="button" class="ghost sm" id="estFds">' + (mostrarFds ? 'Esconder' : 'Mostrar') + ' fins de semana</button>' : '') +
      '</div>' +
      '<div class="etabw"><table class="etab euTab"><tr><th class="fix">Item</th>' +
        ds.map(d => '<th class="' + (d.fds ? 'fds' : '') + '">' + p2(d.d) + '</th>').join('') + '<th class="tot">Total</th></tr>' +
        itens.map(l => {
          const tit = (l.tp === 'F' ? ' <small>(fórmula)</small>' : l.tp === 'A' ? ' <small>(auto)</small>' : '');
          return '<tr><th class="fix' + (l.tp === 'F' ? ' ff' : '') + '" title="' + e(l.dica || '') + '">' + e(l.n) + tit + '</th>' +
            ds.map(d => {
              const iso = isoDia(u.ano, u.mes, d.d), aberto = diaAberto(iso, ini, hoje);
              if (l.tp === 'F') return '<td class="ff' + (d.fds ? ' fds' : '') + '" data-f="' + l.r + '" data-d="' + d.d + '"></td>';
              const k = l.r + '_' + d.d;
              const v = aberto || d.ant ? textoCel(d.v && d.v[l.r]) : '';
              if (!keep) orig[k] = v;
              if (orig[k] === undefined) orig[k] = v;
              const vv = keep && atual[k] !== undefined ? atual[k] : v;
              const dica = !aberto
                ? (ini && iso < ini ? 'Antes de ' + ddmm(ini) + ': número copiado da planilha do sistema antigo (para corrigir, corrija na planilha).' : 'Este dia ainda não chegou.')
                : l.tp === 'A'
                  ? 'Automático: ' + String(Number(d.a && d.a[l.r]) || 0) + (l.r === 23 ? ' (o que você digitar a mais é somado)' : '') +
                    '. Apague e salve para voltar ao automático.'
                  : '';
              return '<td class="' + (d.fds ? 'fds' : '') + (aberto ? '' : ' fora') + '">' +
                '<input class="estI' + (vv !== orig[k] ? ' mud' : '') + '" data-r="' + l.r + '" data-d="' + d.d + '" inputmode="numeric" maxlength="4"' +
                ' value="' + e(vv) + '"' + (aberto ? '' : ' disabled') + (dica ? ' title="' + e(dica) + '"' : '') + '></td>';
            }).join('') +
            '<td class="tot' + (l.tp === 'F' ? ' ff' : '') + '"><b data-t="' + l.r + '"></b></td></tr>';
        }).join('') +
      '</table></div>';

    if ($('estFds')) $('estFds').onclick = () => { mostrarFds = !mostrarFds; tabela(true); };
    caixa.querySelectorAll('.estI').forEach(i => i.addEventListener('input', () => {
      const limpo = soNumero(i.value);
      if (limpo !== i.value) i.value = limpo;
      i.classList.toggle('mud', i.value !== orig[i.dataset.r + '_' + i.dataset.d]);
      recalcula();
    }));
    recalcula();
  }

  /** Os textos que estão nos campos agora (inclui os dias escondidos, pelo que veio do banco). */
  function valoresCampos() {
    const o = Object.assign({}, orig);
    document.querySelectorAll('#estTabW .estI').forEach(i => { o[i.dataset.r + '_' + i.dataset.d] = i.value; });
    return o;
  }
  function mudancas() {
    if (!$('estTabW')) return {};
    const o = {};
    mudadas(valoresCampos(), orig).forEach(c => { o[c.r + '_' + c.d] = c; });
    return o;
  }

  /** Fórmulas e totais com os números dos campos (os dias escondidos entram no total). */
  function recalcula() {
    const caixa = $('estTabW');
    if (!caixa || !D) return;
    const atual = valoresCampos();
    const val = (r, d) => {
      const k = r + '_' + d;
      if (atual[k] !== undefined) return Number(atual[k]) || 0;
      const dia = (D.dias || []).find(x => x.d === d);
      return dia && dia.v ? Number(dia.v[r]) || 0 : 0;
    };
    const ini = D.inicio ? String(D.inicio).slice(0, 10) : '', hoje = D.hoje ? String(D.hoje).slice(0, 10) : '';
    // Os dias do sistema antigo (d.ant, copiados da planilha) também entram nas fórmulas e no Total.
    const abertos = (D.dias || []).filter(d => d.ant || diaAberto(isoDia(D.ano, D.mes, d.d), ini, hoje));
    caixa.querySelectorAll('td[data-f]').forEach(td => {
      const r = Number(td.dataset.f), d = Number(td.dataset.d);
      const aberto = abertos.some(x => x.d === d);
      td.textContent = aberto ? textoCel(formula(r, x => val(x, d))) : '';
    });
    caixa.querySelectorAll('b[data-t]').forEach(b => {
      const r = Number(b.dataset.t);
      const itF = (D.itens || []).find(x => x.r === r);
      let t = 0;
      abertos.forEach(d => { t += itF && itF.tp === 'F' ? formula(r, x => val(x, d.d)) : val(r, d.d); });
      b.textContent = t || '';
    });
  }

  // ---------- botões ----------
  async function salvar(b) {
    const cel = mudadas(valoresCampos(), orig);
    if (!cel.length) return App.aviso('Nada mudou na tabela.', 'ok');
    const [an, me] = [D.ano, D.mes];
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      const r = await BD.rpc('estat_salvar', { p_ano: an, p_mes: me, p_cel: cel });
      App.aviso(r.mensagem || 'Estatística salva.', 'ok');
      await carrega();
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** "Mandar para a planilha agora" (só Adm): a mesma pergunta do ICOM. */
  async function mandar(b) {
    if (Object.keys(mudancas()).length) return App.aviso('Salve a estatística antes de mandar para a planilha.', 'err');
    const ok = await App.confirmar('Mandar a estatística de ' + (MESES[D.mes - 1] || '').toLowerCase() + ' para a planilha agora? ' +
      'O ajudante copia em até 1 minuto, no horário de expediente.', 'Mandar agora');
    if (!ok) return;
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Mandando…';
    try {
      const r = await BD.rpc('estat_copiar_agora', { p_ano: D.ano, p_mes: D.mes });
      App.aviso(r.mensagem || 'Pedido enviado.', 'ok');
    } catch (erro) {
      App.aviso(erro.message || String(erro), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  /** PDF do mês (função PDF): o ajudante atualiza a planilha, exporta e devolve o PDF. */
  async function pdf(b) {
    if (Object.keys(mudancas()).length) return App.aviso('Salve a estatística antes de gerar o PDF.', 'err');
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Gerando o PDF…';
    try {
      const r = await App.tarefa(() => BD.ajudante('estPdf', { ano: D.ano, mes: D.mes }));
      if (!r) return;
      App.aviso(r.aviso || r.mensagem || 'PDF gerado.', r.aviso ? 'err' : 'ok');
      const a = $('estPdfL');
      if (a && /^https:\/\//i.test(r.url || '')) a.innerHTML = '<a class="abrir" href="' + e(r.url) + '" target="_blank" rel="noopener">↗ Abrir o PDF no Drive</a>';
      Form.mostrarPdf(r, 'Estatística · ' + (MESES[D.mes - 1] || '') + ' ' + D.ano);
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // 07/12 (Irving): a estatística foi para a Minha área (faixa "Minha estatística"); saiu da barra de abas.
  App.registrar({ id: 'estatistica', titulo: 'Estatística', pode: () => true, abrir: abrir, menu: false });

  // As puras saem para os testes no Node.
  return { formula, textoCel, isoDia, diaAberto, diasVisiveis, mudadas, soNumero, ddmm, linkAba, abrir };
})();
