/* =====================================================================================
   fpgb.js — PARTE 7: a tela FPGB (Acompanhamento → FPGB), só para quem tem a função CI.
   É o rFpgb/fpDesenha/fpGerar/fpVer/fpExcluir do sistema antigo (Index.html antigo
   ~2431–2459), com os mesmos textos:
     • Novo FPGB · reversão: atividade (DESBLOQUEIO ou REVERSÃO DE CANCELAMENTO), motivo,
       quem assina (o último usado fica guardado neste computador) e até 7 famílias
       (nome do Responsável Familiar + NIS);
     • Gerar = grava no banco (fpgb_salvar) e o ajudante faz o PDF pelo modelo (fpgbPdf);
     • FPGBs gerados: busca por nome ou NIS, "🖨 Ver / imprimir" e "✕" (só Adm).
   Se o PDF falhar depois de gravar, o FPGB já está salvo: ele aparece na lista e o
   "Ver / imprimir" tenta de novo.
   ===================================================================================== */
const Fpgb = (() => {
  const e = App.esc;
  const FAM = 7;

  // ---------- funções puras (testadas no Node) ----------

  /** As famílias preenchidas (linhas vazias saem), com o nome sem espaço sobrando e o NIS só com números. */
  function familias(lista) {
    return (lista || []).map(f => ({ nome: String(f && f.nome || '').replace(/\s+/g, ' ').trim(), nis: String(f && f.nis || '').replace(/\D/g, '') }))
      .filter(f => f.nome || f.nis);
  }

  /** A mensagem de erro do "Gerar" (a mesma do antigo), ou '' se está tudo certo. */
  function confere(mot, fam) {
    if (!(mot >= 0)) return 'Escolha o motivo.';
    if (!fam.length) return 'Preencha ao menos uma família.';
    const ruim = fam.findIndex(f => !f.nome || f.nis.length !== 11);
    if (ruim >= 0) return 'Família ' + (ruim + 1) + ': preencha o nome e o NIS com 11 números.';
    return '';
  }

  function soNis(v) { return String(v || '').replace(/\D/g, '').slice(0, 11); }

  // ---------- estado ----------
  const F = { ativ: 'DESB', mot: -1, fam: [], q: '', d: null, resp: null };
  let el = null;

  function respSalvo() { try { return localStorage.getItem('fpResp') || ''; } catch (x) { return ''; } }   // último "quem assina" usado neste computador
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  function abrir(elemento) {
    el = elemento;
    if (!F.d) el.innerHTML = '<div class="card sub"><span class="spin"></span>Carregando os FPGBs…</div>';
    carrega(F.q);
  }

  async function carrega(q) {
    const r = await App.tarefa(() => BD.rpc('fpgb_listar', { p_busca: q || '' }), '');
    if (!el || !el.isConnected) return;
    if (r === undefined) {
      if (!F.d) el.innerHTML = '<div class="card"><p class="sub">Não deu para carregar os FPGBs.</p></div>';
      return;
    }
    F.d = r;
    F.q = q || '';
    desenha();
  }

  function desenha() {
    const D = F.d, at = (D.ativ || []).find(a => a.id === F.ativ) || D.ativ[0];
    while (F.fam.length < FAM) F.fam.push({ nome: '', nis: '' });
    const resp = F.resp !== null ? F.resp : (respSalvo() || D.resp || '');

    el.innerHTML =
      '<div class="card"><h2>Novo FPGB · reversão</h2>' +
        (D.modelo ? '' : '<p class="sub" style="color:#b00020">O FPGB está sem modelo: preencha em Configurações → Ajustes do sistema → Modelos de formulário.</p>') +
        '<div class="row">' + D.ativ.map(a =>
          '<label class="ck"><input type="radio" name="fpAt" style="width:auto" value="' + e(a.id) + '"' + (a.id === F.ativ ? ' checked' : '') + '>' + e(a.nome) + '</label>').join('') +
        '</div>' +
        '<label for="fpMot">Motivo</label><select id="fpMot"><option value="-1">— escolha o motivo —</option>' +
          at.motivos.map((m, i) => '<option value="' + i + '"' + (i === F.mot ? ' selected' : '') + '>' + e(m) + '</option>').join('') + '</select>' +
        '<label for="fpResp">Quem assina (nome completo)</label><input id="fpResp" value="' + e(resp) + '">' +
        '<label>Famílias (até 7): nome completo do Responsável Familiar e NIS</label>' +
        F.fam.map((f, i) =>
          '<div class="row"><small style="width:18px;text-align:right">' + (i + 1) + '</small>' +
          '<input style="flex:3" data-fn="' + i + '" placeholder="Nome completo do Responsável Familiar" value="' + e(f.nome) + '">' +
          '<input style="flex:1" data-fi="' + i + '" placeholder="NIS (11 números)" inputmode="numeric" value="' + e(f.nis) + '"></div>').join('') +
        '<div class="acs"><button type="button" id="fpGerar">Gerar FPGB</button><button type="button" class="sec" id="fpLimpar">Limpar</button></div>' +
        '<p class="sub">Número do FPGB, data e assinaturas ficam para escrever à mão. Os nomes entram na CI "Reversão de benefício" (um bloco por tipo feito na semana).</p>' +
      '</div>' +
      '<div class="card"><h2>FPGBs gerados</h2>' +
        '<div class="row"><input id="fpQ" placeholder="Buscar por nome ou NIS" value="' + e(F.q) + '">' +
          '<button type="button" class="sec" id="fpBuscar">Buscar</button>' +
          (F.q ? '<button type="button" class="ghost sm" id="fpLimpaQ">✕ Limpar busca</button>' : '') + '</div>' +
        (D.lista.length
          ? D.lista.map(g =>
              '<div class="fsec"><div class="row"><b style="flex:1">' + e(g.data) + ' · ' + e(g.atividade) + '</b><small>' + e(g.por || '') + '</small>' +
                '<button type="button" class="sec sm" data-ver="' + e(g.id) + '">🖨 Ver / imprimir</button>' +
                (D.adm ? '<button type="button" class="ghost sm" title="Excluir este FPGB" data-exc="' + e(g.id) + '">✕</button>' : '') + '</div>' +
              '<small>' + e(g.motivo) + '</small><div>' +
                (g.fam || []).map(f => e(f.nome) + ' <small>· NIS ' + e(f.nis) + '</small>').join('<br>') + '</div></div>').join('')
          : '<p class="sub">' + (F.q ? 'Nada encontrado.' : 'Nenhum FPGB ainda.') + '</p>') +
        (D.total > D.lista.length ? '<p class="sub">Mostrando ' + D.lista.length + ' de ' + D.total + ': use a busca.</p>' : '') +
      '</div>';

    const q = s => el.querySelector(s);
    el.querySelectorAll('input[name="fpAt"]').forEach(r => r.addEventListener('change', () => { F.ativ = r.value; F.mot = -1; desenha(); }));
    q('#fpMot').onchange = () => { F.mot = Number(q('#fpMot').value); };
    q('#fpResp').oninput = () => { F.resp = q('#fpResp').value; };
    el.querySelectorAll('[data-fn]').forEach(i => i.addEventListener('input', () => { F.fam[Number(i.dataset.fn)].nome = i.value; }));
    el.querySelectorAll('[data-fi]').forEach(i => i.addEventListener('input', () => {
      const v = soNis(i.value);
      F.fam[Number(i.dataset.fi)].nis = v;
      if (i.value !== v) i.value = v;
    }));
    q('#fpGerar').onclick = () => gerar(q('#fpGerar'));
    q('#fpLimpar').onclick = () => { F.fam = []; F.mot = -1; desenha(); };
    q('#fpBuscar').onclick = () => carrega(q('#fpQ').value.trim());
    q('#fpQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') carrega(q('#fpQ').value.trim()); });
    if (q('#fpLimpaQ')) q('#fpLimpaQ').onclick = () => carrega('');
    el.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => ver(b.dataset.ver, b)));
    el.querySelectorAll('[data-exc]').forEach(b => b.addEventListener('click', () => excluir(b.dataset.exc)));
  }

  /** Gravar no banco e pedir o PDF ao ajudante. */
  async function gerar(b) {
    const fam = familias(F.fam);
    const msg = confere(F.mot, fam);
    if (msg) return App.aviso(msg, 'err');
    const resp = String(el.querySelector('#fpResp').value || '').trim();
    try { localStorage.setItem('fpResp', resp); } catch (x) { }
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Gerando…';
    try {
      let g;
      try {
        g = await BD.rpc('fpgb_salvar', { p_ativ: F.ativ, p_motivo: F.mot, p_familias: fam, p_resp: resp, p_op: uid() });
      } catch (erro) {
        return App.aviso(erro.message || String(erro), 'err');
      }
      App.aviso(g.mensagem || 'FPGB gravado.', 'ok');
      F.fam = []; F.mot = -1; F.q = '';
      await carrega('');
      // O PDF: se falhar, o FPGB já está salvo e aparece na lista ("Ver / imprimir").
      try {
        const r = await BD.ajudante('fpgbPdf', { id: g.id });
        Form.mostrarPdf(r, 'FPGB');
      } catch (erro) {
        App.aviso('O FPGB foi gravado, mas o PDF não saiu agora (' + (erro.message || erro) + '). Use "Ver / imprimir" na lista.', 'err');
      }
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function ver(id, b) {
    const txt = b.innerHTML;
    b.disabled = true;
    b.innerHTML = '<span class="spin"></span>Abrindo…';
    try {
      const r = await App.tarefa(() => BD.ajudante('fpgbPdf', { id: id }));
      if (r) Form.mostrarPdf(r, 'FPGB');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function excluir(id) {
    if (!(await App.confirmar('Excluir este FPGB? As famílias dele saem da lista e da CI de reversão (uma CI já gerada não muda).', 'Excluir', true))) return;
    const r = await App.tarefa(() => BD.rpc('fpgb_excluir', { p_id: id }));
    if (!r) return;
    App.aviso(r.mensagem || 'FPGB excluído.', 'ok');
    carrega(F.q);
  }

  // Só quem gera CI (no antigo: S.ctx.ci). O banco confere de novo.
  Acomp.registrar({ id: 'fpgb', titulo: 'FPGB', pode: u => (u && u.funcoes || []).indexOf('CI') >= 0, abrir: abrir });

  return { familias, confere, soNis };
})();
