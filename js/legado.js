/* =====================================================================================
   legado.js — PARTE 9e: a aba "Legado" (Atendimentos antigos).
   É o rLeg/legBusca do sistema antigo (Index.html antigo 1374–1378), mas lendo a tabela
   public.historico_antigo do banco (importada uma vez pelo HistoricoAntigo.gs):
   não abre planilha e não usa o ajudante.
   Regra da busca (a mesma do antigo): pelo menos 3 letras OU 3 números do CPF; no nome,
   TODAS as palavras digitadas têm que aparecer (sem acento, sem maiúscula, em qualquer
   ordem). Do mais novo para o mais antigo, no máximo 60.
   Os dados de pessoa só aparecem na tela: nada vai para log nem para o localStorage.
   ===================================================================================== */
const Legado = (() => {
  const e = App.esc;

  // ---------- funções puras (testadas no Node — teste-9e.js) ----------

  /** Texto sem acento, sem maiúscula e com um espaço só. */
  function nrm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function soDigitos(s) {
    return String(s == null ? '' : s).replace(/\D/g, '');
  }

  /** A regra do antigo: 3 letras OU 3 números. A tela avisa antes de chamar o banco. */
  function qOk(q) {
    return nrm(q).length >= 3 || soDigitos(q).length >= 3;
  }

  /** CPF com máscara. */
  function maskCpf(v) {
    const d = soDigitos(v).slice(0, 11);
    return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d;
  }

  /** Observação longa: os 140 primeiros e "ver tudo" (o mesmo do histórico dos alertas). */
  function obsHtml(t) {
    t = String(t == null ? '' : t);
    if (!t) return '';
    return t.length > 140
      ? '<details><summary class="cinzaL" style="cursor:pointer">' + e(t.slice(0, 140)) +
        '. <b>ver tudo</b></summary><div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div></details>'
      : '<div class="cinzaL" style="white-space:pre-wrap">' + e(t) + '</div>';
  }

  /** Um cartão do resultado: data, nome e CPF em negrito; o resto em cinza. */
  function cartao(x) {
    const cpf = soDigitos(x && x.cpf);
    const cab = [String((x && x.status) || '').trim(),
      ((x && x.itens) || []).filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
    return '<div class="card" style="padding:12px 14px">' +
      '<div class="row"><b style="flex:1;min-width:0">' + e((x && x.nome) || '(sem nome)') + '</b>' +
        '<small><b>' + e((x && x.dia) || '') + '</b></small></div>' +
      '<small><b>' + (cpf.length === 11 ? e(maskCpf(cpf)) : 'sem CPF') + '</b></small>' +
      (cab ? '<div class="cinzaL" style="margin-top:4px">' + e(cab) + '</div>' : '') +
      obsHtml(x && x.obs) +
      '</div>';
  }

  // ---------- a tela ----------

  let el = null;

  function abrir(elemento) {
    el = elemento;
    el.innerHTML =
      '<div class="card"><h2>Atendimentos antigos</h2>' +
        '<p class="sub">Planilha anterior ao sistema. Data, nome e CPF em destaque; o resto em cinza.</p>' +
        '<div class="row"><input id="lgq" class="cresce" placeholder="Nome ou CPF (mín. 3)" style="margin:0">' +
          '<button type="button" id="lgB">Buscar</button></div></div>' +
      '<div id="lgr"></div>';
    const q = el.querySelector('#lgq');
    q.addEventListener('keydown', ev => { if (ev.key === 'Enter') busca(); });
    el.querySelector('#lgB').onclick = () => busca();
    q.focus();
  }

  async function busca() {
    if (!el) return;
    const q = el.querySelector('#lgq');
    const termo = q ? q.value : '';
    if (!qOk(termo)) return App.aviso('Digite pelo menos 3 letras ou 3 números do CPF.', 'err');
    const box = el.querySelector('#lgr');
    box.innerHTML = '<p class="sub"><span class="spin"></span>Procurando no histórico antigo…</p>';
    try {
      const r = await BD.rpc('historico_antigo_buscar', { p_q: termo });
      if (!el || !el.isConnected) return;
      const itens = (r && r.itens) || [];
      box.innerHTML = itens.length
        ? itens.map(cartao).join('') + (r.mais ? '<p class="sub">Mostrando 60. Refine a busca.</p>' : '')
        : '<div class="card sub">Nada encontrado.</div>';
    } catch (err) {
      box.innerHTML = '<div class="card sub">' + e((err && err.message) || String(err)) + '</div>';
    }
  }

  App.registrar({ id: 'legado', titulo: 'Legado', pode: () => true, abrir: abrir, menu: false });

  return { abrir: abrir, qOk: qOk, nrm: nrm, maskCpf: maskCpf, cartao: cartao, obsHtml: obsHtml };
})();
