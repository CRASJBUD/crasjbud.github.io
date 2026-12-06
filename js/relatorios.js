/* =====================================================================================
   relatorios.js — PARTE 9c: os RELATÓRIOS DO MÊS (RMA), abertos pelo botão
   "📑 Relatórios do mês (RMA)" da tela Estatística (só Adm, com o mês escolhido lá).
   É o relAbre/relDesenha/relSoma/relGerar do sistema antigo (Index.html antigo ~2213–2243):
   mostra os números do mês já contados (casos de rede + REGISTRO + SUAS), deixa o Adm
   corrigir qualquer um, e o que não tem de onde vir é digitado.
   Os 4 PDFs (RMA, Acompanhamento PAIF, Benefícios e Famílias incluídas) e o de "Famílias
   desligadas" são montados pelo ajudante; aqui cada um abre no visualizador que já existe.
   ===================================================================================== */
const Relatorios = (() => {
  const e = App.esc;

  const ROT = {
    A1: 'A.1 Total de famílias em acompanhamento pelo PAIF',
    A2: 'A.2 Novas famílias inseridas no mês',
    A3: 'A.3 Famílias desligadas no mês',
    B1: 'B.1 Extrema pobreza',
    B2: 'B.2 Bolsa Família',
    B3: 'B.3 Bolsa Família em descumprimento de condicionalidades',
    B4: 'B.4 Membros beneficiários do BPC',
    B5: 'B.5 Trabalho infantil',
    B6: 'B.6 Serviço de Acolhimento',
    C1: 'C.1 Total de atendimentos particularizados',
    C2: 'C.2 Encaminhadas para inclusão no CadÚnico',
    C3: 'C.3 Encaminhadas para atualização no CadÚnico',
    C4: 'C.4 Encaminhados para acesso ao BPC (= BPC dos benefícios)',
    C5: 'C.5 Encaminhadas para o CREAS',
    C6: 'C.6 Visitas domiciliares',
    C7: 'C.7 Auxílios-natalidade',
    C8: 'C.8 Auxílios-funeral',
    C9: 'C.9 Outros benefícios eventuais (= total dos benefícios)',
    D1: 'D.1 Famílias em grupos do PAIF',
    D2: 'D.2 Crianças de 0 a 6 anos em SCFV',
    D3: 'D.3 Crianças/adolescentes de 7 a 14 anos em SCFV',
    D4: 'D.4 Adolescentes de 15 a 17 anos em SCFV',
    D5: 'D.5 Adultos de 18 a 59 anos em SCFV',
    D6: 'D.6 Idosos em SCFV',
    D7: 'D.7 Palestras, oficinas e atividades não continuadas',
    D8: 'D.8 Pessoas com deficiência em SCFV ou grupos do PAIF'
  };

  const BEN = [
    ['doc', 'Auxílio Documento (certidões + isenção de RG)'],
    ['abs', 'Absorvente'],
    ['bpc', 'BPC (SOLICITAÇÃO BPC)'],
    ['idoso', 'Carteirinha do Idoso'],
    ['fralda', 'Fralda'],
    ['passe', 'Passe Livre (orientações)'],
    ['cesta', 'Cesta Básica'],
    ['dmae', 'DMAE']
  ];

  const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
    'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const MS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

  // Os números que o Adm digita (o resto é contado).
  const DIG = { C5: 1, C7: 1, C8: 1, D1: 1, D2: 1, D3: 1, D4: 1, D5: 1, D6: 1, D7: 1, D8: 1, abs: 1 };

  // =====================================================================================
  // Abrir
  // =====================================================================================

  /** Soma dos benefícios (é o C.9 do RMA). */
  function somaBenef(ben) {
    return BEN.reduce((s, b) => s + (Number(ben && ben[b[0]]) || 0), 0);
  }

  async function abrir(ano, mes) {
    const j = App.janela('', true, true);
    j.el.innerHTML = '<div class="card sub"><span class="spin"></span>Contando os números do mês…</div>';
    const r = await App.tarefa(() => BD.ajudante('relDados', { ano: ano, mes: mes }));
    if (!j.el || !j.el.isConnected) return;
    if (r === undefined) {
      j.el.innerHTML = '<h2>Relatórios do mês</h2><p class="sub">Não consegui contar os números do mês. ' +
        'Confira as configurações (planilha principal, Casos de rede e modelos) e tente de novo.</p>' +
        '<div class="acs"><button type="button" class="sec" data-fechar>Fechar</button></div>';
      j.el.querySelector('[data-fechar]').onclick = () => j.fechar();
      return;
    }
    desenha(j, r);
  }

  // =====================================================================================
  // A tela
  // =====================================================================================

  function desenha(j, R) {
    const mes = MESES[R.mes - 1] || R.mes;
    const val = k => DIG[k]
      ? (R.dig && R.dig[k] != null ? R.dig[k] : 0)
      : (R.v && R.v[k] != null ? R.v[k] : '');

    const lin = (k, rot, v, trava) =>
      '<div class="relL' + (DIG[k] ? ' relD' : '') + '"><span>' + e(rot) + '</span>' +
        '<small>' + (DIG[k] ? 'digitar' : trava ? 'soma' : 'contado') + '</small>' +
        '<input data-rk="' + e(k) + '" value="' + e(v) + '" inputmode="numeric"' +
          (trava ? ' readonly' : '') + '></div>';

    const bloco = (t, ks) => '<div class="ftit">' + e(t) + '</div>' +
      ks.map(k => lin(k, ROT[k] + (R.suasA && R.suasA[k] != null ? ' (só pelo SUAS: ' + R.suasA[k] + ')' : ''),
        (k === 'C9' || k === 'C4') ? '' : val(k), k === 'C9' || k === 'C4')).join('');

    const ben = BEN.map(b => lin(b[0], b[1], b[0] === 'abs' ? val('abs') : (R.ben[b[0]] || 0), false)).join('');

    const tabF2 = (l, vazio) => l.length
      ? '<table class="ltab"><tr><th>Tipo</th><th>NIS / CPF</th><th>Responsável familiar</th>' +
        '<th>Acesso</th><th>Códigos PAIF</th></tr>' +
        l.map(x => '<tr><td>' + e(x.tipo) + '</td><td>' + e(x.id) + '</td><td>' + e(x.nome) + '</td>' +
          '<td>' + e(x.acesso) + '</td><td>' + e(x.paif) + '</td></tr>').join('') + '</table>'
      : '<p class="sub">' + e(vazio) + '</p>';

    const inc = '<div class="ftit">Formulário 2 - famílias incluídas no mês (' + R.incl.length + ')</div>' +
      tabF2(R.incl, 'Nenhuma família com abertura/reabertura neste mês.');
    const desl = '<div class="ftit">Famílias desligadas no mês (' + (R.desl || []).length +
      ') <small class="sub">- sai um PDF à parte, no mesmo modelo</small></div>' +
      tabF2(R.desl || [], 'Nenhuma família desligada neste mês.');

    const ac = '<div class="ftit">Acompanhamento PAIF ' + e(R.ano) + '</div><div style="overflow:auto">' +
      '<table class="ltab"><tr><th></th>' + R.acomp.map((_, i) => '<th>' + MS[i] + '</th>').join('') + '</tr>' +
      [['dia1', '1º dia do mês'], ['a2', 'A.2 inseridas'], ['a3', 'A.3 desligadas'], ['a1', 'A.1 total']]
        .map(l => '<tr><td>' + l[1] + '</td>' + R.acomp.map(x => '<td>' + e(x[l[0]]) + '</td>').join('') + '</tr>').join('') +
      '</table></div>';

    j.el.innerHTML =
      '<div class="row"><h2 style="margin:0;flex:1">📑 Relatórios de ' + e(mes) + ' ' + e(R.ano) + '</h2>' +
        '<button type="button" class="ghost" data-x>✕</button></div>' +
      '<p class="sub">Contado pelo sistema: bloco A pela Casos de rede (ativos, abertura e desligamento; com a data do sistema do SUAS quando houver) - entre parênteses, a conta só pelo SUAS, para comparar; B, CPF/NIS, acesso e códigos pelo SUAS da mesma família; C pelo REGISTRO do mês. Os campos amarelos são digitados' +
        (R.ultimo ? ' (voltaram os do último gerado, em ' + e(R.ultimo) + ')' : '') +
        '. Dá para corrigir qualquer número antes de gerar.</p>' +
      '<div class="relG"><div>' +
        bloco('Bloco 1 - Famílias em acompanhamento', ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6']) +
        bloco('Bloco 3 - Atendimentos coletivos', ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8']) +
      '</div><div>' +
        bloco('Bloco 2 - Atendimentos particularizados', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']) +
        '<div class="ftit">Benefícios concedidos</div>' + ben +
        '<div class="relL"><span><b>TOTAL</b></span><small>soma</small><input id="relTot" readonly></div>' +
      '</div></div>' +
      inc + desl + ac +
      '<div class="acs"><button type="button" class="ok" data-gerar>📑 Gerar os PDFs</button>' +
        '<button type="button" class="sec" data-fechar>Cancelar</button></div>';

    const q = s => j.el.querySelector(s);
    q('[data-x]').onclick = () => j.fechar();
    q('[data-fechar]').onclick = () => j.fechar();
    q('[data-gerar]').onclick = function () { gerar(this, j, R); };
    j.el.querySelectorAll('[data-rk]').forEach(i => {
      i.addEventListener('input', () => {
        i.value = i.value.replace(/\D/g, '');
        soma(j);
      });
    });
    soma(j);
  }

  /** C.9 = total dos benefícios; C.4 = BPC (os dois relatórios usam o mesmo número). */
  function soma(j) {
    const n = k => {
      const i = j.el.querySelector('[data-rk="' + k + '"]');
      return i ? Number(i.value) || 0 : 0;
    };
    const b = {};
    BEN.forEach(x => { b[x[0]] = n(x[0]); });
    const t = somaBenef(b);
    const tot = j.el.querySelector('#relTot');
    if (tot) tot.value = t;
    const c9 = j.el.querySelector('[data-rk="C9"]');
    if (c9) c9.value = t;
    const c4 = j.el.querySelector('[data-rk="C4"]');
    if (c4) c4.value = n('bpc');
  }

  // =====================================================================================
  // Gerar
  // =====================================================================================

  async function gerar(btn, j, R) {
    const v = {}, ben = {};
    Object.keys(ROT).forEach(k => {
      const i = j.el.querySelector('[data-rk="' + k + '"]');
      v[k] = i ? i.value : 0;
    });
    BEN.forEach(b => {
      const i = j.el.querySelector('[data-rk="' + b[0] + '"]');
      ben[b[0]] = i ? i.value : 0;
    });
    const txt = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Gerando os PDFs…';
    try {
      const r = await BD.ajudante('relGerar', {
        ano: R.ano, mes: R.mes, v: v, ben: ben,
        incl: R.incl, desl: R.desl || [], acomp: R.acomp
      });
      if (r) mostraPdfs(r, R);
    } catch (err) {
      App.aviso((err && err.message) || String(err), 'err');
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = txt; }
    }
  }

  /** Uma janela com um botão por PDF (o Chrome mostra um PDF por vez). */
  function mostraPdfs(r, R) {
    const mes = MESES[R.mes - 1] || R.mes;
    const nomes = r.rotulos && r.rotulos.length ? r.rotulos : ['Relatório'];
    const pdfs = r.pdf64s && r.pdf64s.length ? r.pdf64s : (r.pdf64 ? [r.pdf64] : []);
    const j = App.janela('', true);
    j.el.innerHTML =
      '<h2>📑 Relatórios de ' + e(mes) + ' ' + e(R.ano) + '</h2>' +
      (r.aviso ? '<p class="sub" style="color:#8a6100">' + e(r.aviso) + '</p>' : '') +
      '<p class="sub">Saiu' + (pdfs.length === 1 ? '' : 'ram') + ' ' + pdfs.length + ' PDF' +
        (pdfs.length === 1 ? '' : 's') + '. Abra e imprima um de cada vez. O histórico guarda o RMA para imprimir de novo.</p>' +
      '<div class="cdPdfs">' +
        pdfs.map((p, k) => '<button type="button" class="sec" data-pdf="' + k + '">🖨 ' +
          e(nomes[k] || ('PDF ' + (k + 1))) + '</button>').join('') +
      '</div>' +
      '<div class="acs"><button type="button" class="sec" data-fechar>Fechar</button></div>';
    j.el.querySelector('[data-fechar]').onclick = () => j.fechar();
    j.el.querySelectorAll('[data-pdf]').forEach(b => b.addEventListener('click', () => {
      const k = Number(b.dataset.pdf);
      Form.mostrarPdf({ pdf64: pdfs[k], nomeArq: (r.nomeArq || 'Relatórios') + ' - ' + (nomes[k] || k + 1) },
        nomes[k] || 'Relatório');
    }));
  }

  return { abrir: abrir, ROT: ROT, BEN: BEN, somaBenef: somaBenef };
})();
