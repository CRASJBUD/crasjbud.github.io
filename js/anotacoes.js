/* =====================================================================================
   anotacoes.js — PARTE 8b: as ANOTAÇÕES de cada pessoa (o botão 📝 do topo, #bNota).
   É o notaCarrega…notaArrasta do sistema antigo: uma janela que flutua, arrasta pela
   barra do título, tem abas de notas (até 10), renomeia (clique duas vezes na aba), apaga
   a nota atual e salva sozinha alguns segundos depois de parar de digitar. A posição e a
   última aba ficam guardadas neste computador; o texto fica no BANCO, só da pessoa
   (tabela anotacoes, sql/23, com regra de acesso por public.eu_id()).
   Os limites são os do antigo: 10 notas e 45 mil caracteres no total.
   ===================================================================================== */
const Anotacoes = (() => {
  const e = App.esc;
  const MAX_NOTAS = 10;
  const LIMITE = 45000;

  // ---------- funções puras (testadas no Node) ----------

  /** As notas limpas: até 10, título até 40 letras, texto como está. */
  function normaliza(abas) {
    return (abas || []).slice(0, MAX_NOTAS).map(a => ({
      t: String((a && a.t) || 'Anotações').trim().slice(0, 40) || 'Anotações',
      x: String(a && a.x == null ? '' : a.x)
    }));
  }

  /** O tamanho que o banco mede: as letras dos títulos e dos textos somadas (a mesma conta
   *  do nota_salvar no sql/23; antes a tela media o JSON e o banco media outra coisa). */
  function tamanho(abas) {
    return normaliza(abas).reduce((s, a) => s + a.t.length + a.x.length, 0);
  }

  /** A posição guardada no localStorage ({x,y}) ou null. */
  function posSalva(s) {
    try {
      const p = JSON.parse(s);
      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null;
      if (isNaN(p.x) || isNaN(p.y)) return null;
      return { x: p.x, y: p.y };
    } catch (erro) {
      return null;
    }
  }

  // ---------- estado ----------
  const N = { abas: [{ t: 'Anotações', x: '' }], i: 0, orig: '', ok: false, ab: false, t: null, login: '' };
  let el = null;
  let antesDeSairLigado = false;

  const $ = id => document.getElementById(id);
  const status = txt => { const s = $('notaSt'); if (s) s.textContent = txt; };

  /** Chamado pelo topo depois do login. */
  function iniciar() {
    const u = (App.ctx() || {}).usuario;
    if (!u) return;
    if (N.login === u.login && el && el.isConnected) return;
    N.login = u.login;
    N.abas = [{ t: 'Anotações', x: '' }];
    N.i = 0; N.orig = ''; N.ok = false; N.ab = false;
    monta();
    // Começa fechada (sem gravar a preferência: o carrega reabre se era o caso daquela pessoa).
    if (el) el.classList.add('hide');
    const bNota = $('bNota');
    if (bNota) bNota.classList.remove('on');
    carrega();
  }

  function monta() {
    if (el && el.isConnected) return;
    const app = document.getElementById('telaApp') || document.body;
    el = document.createElement('div');
    el.id = 'notaP';
    el.className = 'hide';
    el.innerHTML =
      '<div class="row" id="notaH" style="cursor:move;touch-action:none">' +
        '<b style="flex:1">📝 Minhas anotações <small style="font-weight:400">(arraste por aqui)</small></b>' +
        '<button type="button" class="ghost sm hide" id="notaDel" title="Apagar esta nota">🗑</button>' +
        '<button type="button" class="ghost sm" id="notaFec" title="Esconder (continua carregada)">✕</button>' +
      '</div>' +
      '<div class="chips-f" id="notaTabs" style="margin:4px 0"></div>' +
      '<textarea id="notaTx" placeholder="Escreva o que quiser. Fica salvo só para você."></textarea>' +
      '<small id="notaSt" class="sub">Carregando…</small>';
    app.appendChild(el);

    $('notaFec').onclick = () => abre();
    $('notaDel').onclick = () => apaga();
    const tx = $('notaTx');
    tx.addEventListener('input', () => digita());
    tx.addEventListener('blur', () => salva());
    $('notaH').addEventListener('pointerdown', ev => arrasta(ev));

    if (!antesDeSairLigado) {
      antesDeSairLigado = true;
      window.addEventListener('beforeunload', () => {
        if (N.ok && $('notaTx')) {
          N.abas[N.i].x = $('notaTx').value;
          if (JSON.stringify({ abas: normaliza(N.abas) }) !== N.orig) salva();
        }
      });
    }
  }

  async function carrega() {
    let r;
    try {
      r = await BD.rpc('nota_ler');
    } catch (erro) {
      status('⚠ ' + (erro.message || erro));
      return;
    }
    if (!el || !el.isConnected) return;
    N.abas = (r && r.abas && r.abas.length) ? normaliza(r.abas) : [{ t: 'Anotações', x: '' }];
    N.orig = JSON.stringify({ abas: normaliza(N.abas) });
    N.ok = true;
    let i = 0;
    try { i = Number(localStorage.getItem('notaI_' + N.login)) || 0; } catch (erro) { i = 0; }
    N.i = Math.min(Math.max(0, i), N.abas.length - 1);
    desenha();
    status(r && r.em ? 'Salvo em ' + r.em : 'Só você vê. Salva sozinho.');
    try {
      const p = posSalva(localStorage.getItem('notaPos_' + N.login));
      if (p) pos(p.x, p.y);
      if (localStorage.getItem('notaAb_' + N.login) === '1') mostra(true);
    } catch (erro) { /* localStorage bloqueado: fica na posição padrão */ }
  }

  function desenha() {
    if (!el) return;
    const tabs = $('notaTabs');
    if (!tabs) return;
    tabs.innerHTML = N.abas.map((a, i) =>
      '<button type="button" class="' + (i === N.i ? '' : 'sec') + ' sm" data-nt="' + i +
      '" title="Clique duas vezes para renomear">' + e(a.t) + '</button>').join('') +
      (N.abas.length < MAX_NOTAS
        ? '<button type="button" class="ghost sm" data-nn title="Nova nota">＋</button>' : '');
    tabs.querySelectorAll('[data-nt]').forEach(b => {
      const i = Number(b.dataset.nt);
      b.onclick = () => vai(i);
      b.ondblclick = () => renomeia(i);
    });
    if (tabs.querySelector('[data-nn]')) tabs.querySelector('[data-nn]').onclick = () => nova();
    const del = $('notaDel');
    if (del) del.classList.toggle('hide', N.abas.length < 2);
    const tx = $('notaTx');
    if (tx) tx.value = N.abas[N.i] ? N.abas[N.i].x : '';
  }

  function vai(i) {
    if (i < 0 || i >= N.abas.length) return;
    const tx = $('notaTx');
    if (!tx) return;
    N.abas[N.i].x = tx.value;
    N.i = i;
    try { localStorage.setItem('notaI_' + N.login, String(i)); } catch (erro) { }
    desenha();
    tx.focus();
  }

  function nova() {
    const tx = $('notaTx');
    if (tx) N.abas[N.i].x = tx.value;
    N.abas.push({ t: 'Nota ' + (N.abas.length + 1), x: '' });
    vai(N.abas.length - 1);
    salva();
  }

  function renomeia(i) {
    const atual = N.abas[i] ? N.abas[i].t : 'Nota';
    // eslint-disable-next-line no-alert
    const n = window.prompt('Nome da nota:', atual);
    if (!n || !String(n).trim()) return;
    N.abas[i].t = String(n).trim().slice(0, 40);
    desenha();
    salva();
  }

  async function apaga() {
    if (N.abas.length < 2) return;
    const nome = N.abas[N.i] ? N.abas[N.i].t : 'esta nota';
    if (!(await App.confirmar('Apagar a nota "' + nome + '"? O texto dela some.', 'Apagar', true))) return;
    N.abas.splice(N.i, 1);
    N.i = Math.max(0, N.i - 1);
    desenha();
    salva();
  }

  function mostra(v) {
    N.ab = !!v;
    if (el) el.classList.toggle('hide', !N.ab);
    const b = $('bNota');
    if (b) b.classList.toggle('on', N.ab);
    try { localStorage.setItem('notaAb_' + N.login, N.ab ? '1' : '0'); } catch (erro) { }
    if (N.ab && N.ok) { const tx = $('notaTx'); if (tx) tx.focus(); }
  }

  /** O botão do topo: abre/fecha (salvando o que estava digitado). */
  function abre() {
    if (!el) return;
    if (N.ab) salva();
    mostra(!N.ab);
  }

  function digita() {
    status('Digitando…');
    clearTimeout(N.t);
    N.t = setTimeout(salva, 1200);
  }

  async function salva() {
    clearTimeout(N.t);
    if (!N.ok || !el) return;
    const tx = $('notaTx');
    if (!tx) return;
    if (!N.abas[N.i]) { N.abas[N.i] = { t: 'Anotações', x: '' }; }
    N.abas[N.i].x = tx.value;
    const dados = normaliza(N.abas);
    const j = JSON.stringify({ abas: dados });
    if (j === N.orig) return;
    if (tamanho(dados) > LIMITE) {
      status('⚠ Passou do limite (' + LIMITE + ' caracteres). Apague um pouco do texto antigo.');
      return;
    }
    N.orig = j;
    status('Salvando…');
    try {
      const r = await BD.rpc('nota_salvar', { p: { abas: dados } });
      status('Salvo em ' + ((r && r.em) || ''));
    } catch (erro) {
      N.orig = '';
      status('⚠ Não salvou: ' + (erro.message || erro));
    }
  }

  function pos(x, y) {
    if (!el) return;
    const w = el.offsetWidth || 400, h = el.offsetHeight || 300;
    x = Math.max(0, Math.min(window.innerWidth - 60, x));
    y = Math.max(0, Math.min(window.innerHeight - 40, y));
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.right = 'auto';
  }

  function arrasta(ev) {
    if (!el || (ev.target.closest && ev.target.closest('button'))) return;
    const r = el.getBoundingClientRect();
    const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    ev.preventDefault();
    const mv = e2 => pos(e2.clientX - dx, e2.clientY - dy);
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      const q = el.getBoundingClientRect();
      try { localStorage.setItem('notaPos_' + N.login, JSON.stringify({ x: q.left, y: q.top })); } catch (erro) { }
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }

  return { iniciar, abre, normaliza, tamanho, posSalva };
})();
