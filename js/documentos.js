/* =====================================================================================
   documentos.js — 📎 Documentos da pessoa (parte 8d): o docAbre do sistema antigo.
   Abre por CPF (sem CPF, a janela pede e acha o nome). Cada documento é UM PDF:
     • até 2 fotos (frente e verso), ajustadas aqui mesmo (4 cantos, girar, modo documento),
       que viram um PDF montado pelo próprio navegador; ou
     • um PDF já escaneado.
   LIMITE DE 2 MB (2.000.000 bytes): é o máximo que o DATAPREV aceita no upload. As fotos são
   comprimidas até caber (a tela tenta qualidades e tamanhos menores sozinha); PDF maior que
   isso é recusado com a dica de escanear menor. O ajudante confere o tamanho de novo.
   O PDF vai para o ajudante (docSalvar), que grava no Drive do CRAS; o índice fica no banco
   (documentos_listar). Depois de 30 dias, o ajudante apaga sozinho.
   Por que o PDF é montado aqui (e não no ajudante, como no antigo): assim o tamanho que a
   pessoa vê é exatamente o do arquivo que vai para o DATAPREV.
   ===================================================================================== */
const Documentos = (() => {
  const e = App.esc;
  const MAX = 2000000;                  // limite do DATAPREV (igual ao AJ_DOC.MAX_BYTES do ajudante)
  const MAX_FOTOS = 2;
  const TITULOS = [['TERMO', 'Termo'], ['IDENTIFICAÇÃO', 'Identificação']];
  // Tentativas para caber no limite: [escala do tamanho, qualidade do JPEG]. A 1ª é a foto
  // como foi ajustada; as outras só entram se o PDF passar de 2 MB.
  const PASSOS = [[1, 0], [1, .45], [.85, .42], [.72, .38], [.6, .34], [.5, .3], [.42, .28]];

  let D = null;   // estado da janela aberta: { cpf, nome, fotos, pdf, tit, outro, lista, ed, modoDoc }
  let J = null;   // a janela (App.janela)

  // =====================================================================================
  // Funções puras (testadas no Node)
  // =====================================================================================
  const soDig = v => String(v == null ? '' : v).replace(/\D/g, '');
  function maskCpf(v) {
    const d = soDig(v).slice(0, 11);
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  /** "1,4 MB" / "640 KB" (KB de 1024, MB de 1.000.000, como o limite do DATAPREV). */
  function tamanho(n) {
    return n >= 1000000 ? (n / 1000000).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }
  function b64DeBytes(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function bytesDeB64(b64) {
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  /** Começa com "%PDF"? */
  function ehPdf(u8) { return !!u8 && u8.length > 4 && u8[0] === 37 && u8[1] === 80 && u8[2] === 68 && u8[3] === 70; }

  /** Largura, altura e nº de cores de um JPEG (lê o cabeçalho SOF). null se não for JPEG. */
  function jpegInfo(b) {
    if (!b || b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return null;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) return null;
      const m = b[i + 1];
      if (m === 0xFF) { i++; continue; }                      // byte de preenchimento
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], cores: b[i + 9] };
      }
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return null;
  }

  /**
   * Monta um PDF com uma página A4 por JPEG (a foto inteira, centralizada, com margem).
   * Os JPEGs entram como estão (filtro DCTDecode): nada é recomprimido, o tamanho do PDF
   * é a soma das fotos + uns 1,5 KB. Página deitada quando a foto é mais larga que alta.
   */
  function pdfDeJpegs(jpegs) {
    const enc = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
    const partes = [], offs = [];
    let pos = 0;
    const poe = u => { partes.push(u); pos += u.length; };
    const obj = (n, corpo, stream) => {
      offs[n] = pos;
      poe(enc(n + ' 0 obj\n' + corpo + (stream ? '\nstream\n' : '\nendobj\n')));
      if (stream) { poe(stream); poe(enc('\nendstream\nendobj\n')); }
    };
    poe(enc('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
    const n = jpegs.length, kids = [];
    for (let i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    jpegs.forEach((b, i) => {
      const inf = jpegInfo(b);
      if (!inf || !inf.w || !inf.h) throw new Error('Foto com defeito.');
      const deitada = inf.w > inf.h, PW = deitada ? 842 : 595, PH = deitada ? 595 : 842, M = 28;
      const k = Math.min((PW - 2 * M) / inf.w, (PH - 2 * M) / inf.h);
      const w = +(inf.w * k).toFixed(2), h = +(inf.h * k).toFixed(2);
      const x = +((PW - w) / 2).toFixed(2), y = +((PH - h) / 2).toFixed(2);
      const pg = 3 + i * 3, im = pg + 1, ct = pg + 2;
      const cor = inf.cores === 1 ? '/DeviceGray' : inf.cores === 4 ? '/DeviceCMYK' : '/DeviceRGB';
      const conteudo = enc('q ' + w + ' 0 0 ' + h + ' ' + x + ' ' + y + ' cm /Im0 Do Q');
      obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>');
      obj(im, '<< /Type /XObject /Subtype /Image /Width ' + inf.w + ' /Height ' + inf.h + ' /ColorSpace ' + cor +
        ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + b.length + ' >>', b);
      obj(ct, '<< /Length ' + conteudo.length + ' >>', conteudo);
    });
    const total = 3 + n * 3, xref = pos;
    let t = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let i = 1; i < total; i++) t += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    t += 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    poe(enc(t));
    const out = new Uint8Array(pos);
    let o = 0;
    partes.forEach(u => { out.set(u, o); o += u.length; });
    return out;
  }

  /** Homografia (8×8, Gauss) dos 4 cantos marcados P = [sup-esq, sup-dir, inf-dir, inf-esq] para o retângulo W×H. */
  function homografia(P, W, H) {
    const A = [], B = [];
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([u, v], i) => {
      const [x, y] = P[i];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); B.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); B.push(y);
    });
    const n = 8;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      if (Math.abs(A[c][c]) < 1e-12) throw new Error('os pontos estão alinhados');
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        if (!f) continue;
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        B[r] -= f * B[c];
      }
    }
    return B.map((b, i) => b / A[i][i]);
  }

  // =====================================================================================
  // Imagens (canvas)
  // =====================================================================================
  /** Correção de perspectiva (igual ao docDesentorta do antigo): a área entre os 4 pontos vira um
   *  retângulo reto. Modo documento: cinza com o contraste esticado (mais legível e mais leve). */
  function desentorta(src, P, MAXL, modo) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let W = Math.max(d(P[0], P[1]), d(P[3], P[2])), H = Math.max(d(P[0], P[3]), d(P[1], P[2]));
    if (W < 20 || H < 20) throw new Error('a área marcada é pequena demais');
    const k = Math.min(1, MAXL / Math.max(W, H));
    W = Math.round(W * k); H = Math.round(H * k);
    const h = homografia(P, W, H), sw = src.width, sh = src.height;
    const si = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), od = g.createImageData(W, H), o = od.data, cinza = modo ? new Uint8Array(W * H) : null;
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
      const den = h[6] * u + h[7] * v + 1, x = (h[0] * u + h[1] * v + h[2]) / den, y = (h[3] * u + h[4] * v + h[5]) / den;
      const x0 = Math.max(0, Math.min(sw - 2, Math.floor(x))), y0 = Math.max(0, Math.min(sh - 2, Math.floor(y)));
      const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, j = (v * W + u) * 4;
      for (let ch = 0; ch < 3; ch++) o[j + ch] = (si[i00 + ch] * (1 - fx) + si[i10 + ch] * fx) * (1 - fy) + (si[i01 + ch] * (1 - fx) + si[i11 + ch] * fx) * fy;
      o[j + 3] = 255;
      if (cinza) cinza[v * W + u] = (o[j] * 299 + o[j + 1] * 587 + o[j + 2] * 114) / 1000;
    }
    if (cinza) {
      // o mais escuro (2%) vira preto e o fundo (acima de 92%) vira branco
      const his = new Uint32Array(256); cinza.forEach(x => his[x]++);
      let ac = 0, lo = 0, hi = 255; const n = cinza.length;
      for (let i = 0; i < 256; i++) { ac += his[i]; if (ac < n * .02) lo = i; if (ac < n * .92) hi = i; }
      if (hi <= lo + 10) { lo = 0; hi = 255; }
      const f = 255 / (hi - lo);
      for (let i = 0, j = 0; i < cinza.length; i++, j += 4) { const y = Math.max(0, Math.min(255, (cinza[i] - lo) * f)); o[j] = o[j + 1] = o[j + 2] = y; }
    }
    g.putImageData(od, 0, 0);
    return c;
  }

  /** O canvas (diminuído pela escala k) em JPEG com a qualidade q → bytes. */
  function jpeg(c, k, q) {
    let s = c;
    if (k < 1) {
      s = document.createElement('canvas');
      s.width = Math.max(1, Math.round(c.width * k)); s.height = Math.max(1, Math.round(c.height * k));
      const g = s.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, s.width, s.height); g.drawImage(c, 0, 0, s.width, s.height);
    }
    return bytesDeB64(s.toDataURL('image/jpeg', q).split(',')[1]);
  }

  /** O PDF das fotos, já dentro dos 2 MB (tenta os PASSOS até caber). */
  function pdfDasFotos(fotos) {
    for (const [k, q] of PASSOS) {
      const js = fotos.map(f => (!q ? f.b : jpeg(f.c, k, Math.min(q, f.q))));
      const pdf = pdfDeJpegs(js);
      if (pdf.length <= MAX) return pdf;
    }
    throw new Error('Mesmo comprimidas, as fotos passam de 2 MB. Tire as fotos de novo, mais de perto.');
  }

  // =====================================================================================
  // A janela
  // =====================================================================================
  function fecha() { if (J) J.fechar(); J = null; D = null; }
  function janela() {
    if (J && J.el.isConnected) return J.el;
    J = App.janela('', true, true);   // fixa: o clique fora não perde as fotos tiradas
    J.el.classList.add('docJ');
    J.el.addEventListener('click', clique);
    J.el.addEventListener('change', mudou);
    J.el.addEventListener('input', digitou);
    return J.el;
  }
  const q = s => J && J.el.querySelector(s);
  const cab = t => '<div class="row"><h2 style="margin:0;flex:1">' + t + '</h2><button type="button" class="ghost" data-fecha title="Fechar">✕</button></div>';

  /** Abre os documentos de um CPF. Sem CPF válido, pede o CPF primeiro. */
  function abre(cpf, nome) {
    const d = soDig(cpf);
    if (d.length !== 11) return pede(d);
    D = { cpf: d, nome: String(nome || '').trim(), fotos: [], pdf: null, pdfNome: '', tit: 'TERMO', outro: '', lista: null, ed: null, modoDoc: false };   // 09/12 (Irving): sempre colorido, o modo cinza saiu
    janela();
    desenha();
    lista();
    if (!D.nome) {
      const E = D;
      BD.rpc('pessoa_por_cpf', { p_cpf: d }).then(p => {
        if (D === E && p && p.nome && !E.nome) { E.nome = p.nome; const h = q('h2'); if (h && !E.ed) h.textContent = '📎 Documentos · ' + E.nome; }
      }).catch(() => { });
    }
  }

  // 1º passo, sem CPF: campo grande (teclado numérico no celular); o nome vem sozinho.
  let pedeNome = '';
  function pede(ini) {
    D = null; pedeNome = '';
    const el = janela();
    el.innerHTML = cab('📎 Documentos') +
      '<p class="sub" style="margin:2px 0 10px">De quem é o documento? Digite o CPF: o documento fica ligado a ele.</p>' +
      '<label for="docCpf">CPF</label><input id="docCpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" class="docCpf">' +
      '<div id="docNm" class="sub" style="min-height:24px;margin:8px 0;font-size:15px"></div>' +
      '<div class="row fim"><button type="button" class="ok" id="docOk" data-pedeok disabled>Continuar</button></div>';
    const i = q('#docCpf');
    if (ini) { i.value = maskCpf(ini); pedeCpf(); }
    i.addEventListener('keydown', ev => { if (ev.key === 'Enter') pedeOk(); });
    setTimeout(() => i.focus(), 50);
  }
  async function pedeCpf() {
    const i = q('#docCpf'); if (!i) return;
    const d = soDig(i.value), nm = q('#docNm');
    q('#docOk').disabled = d.length !== 11;
    pedeNome = '';
    if (d.length !== 11) { nm.innerHTML = ''; return; }
    nm.innerHTML = '<span class="spin"></span>procurando o nome…';
    const p = await BD.rpc('pessoa_por_cpf', { p_cpf: d }).catch(() => null);
    if (!q('#docCpf') || soDig(q('#docCpf').value) !== d) return;
    pedeNome = (p && p.nome) || '';
    nm.innerHTML = pedeNome ? '👤 <b>' + e(pedeNome) + '</b>' : 'Nenhum nome achado para este CPF (pode continuar mesmo assim).';
  }
  function pedeOk() {
    const i = q('#docCpf'), d = i ? soDig(i.value) : '';
    if (d.length !== 11) return App.aviso('O CPF deve ter 11 números.', 'err');
    abre(d, pedeNome);
  }

  function totalAtual() {
    if (D.pdf) return D.pdf.length;
    if (!D.fotos.length) return 0;
    return D.fotos.reduce((n, f) => n + f.b.length, 0) + 1500 * D.fotos.length;
  }

  function desenha() {
    if (!D || !J) return;
    const cheio = !!D.pdf || D.fotos.length >= MAX_FOTOS, tot = totalAtual();
    J.el.innerHTML = cab('📎 Documentos' + (D.nome ? ' · ' + e(D.nome) : '')) +
      '<p class="sub" style="margin:2px 0 8px">CPF ' + e(maskCpf(D.cpf)) + ' · Cada documento fica guardado <b>30 dias</b> e depois é apagado sozinho. ' +
        'Para apagar antes, use 🗑 (pede a sua senha). Não guarde foto de documento no seu celular.</p>' +
      '<div id="docL" class="docL"><p class="sub"><span class="spin"></span>Carregando…</p></div>' +
      '<h3>Salvar novo documento</h3>' +
      '<div class="chips-f">' + TITULOS.map(t => '<button type="button" class="sec sm' + (D.tit === t[0] ? ' on' : '') + '" data-tit="' + e(t[0]) + '">' + t[1] + '</button>').join('') +
        '<button type="button" class="sec sm' + (D.tit === 'OUTRO' ? ' on' : '') + '" data-tit="OUTRO">Outro (escrever)</button></div>' +
      (D.tit === 'OUTRO' ? '<input id="docOu" placeholder="Título do documento (ex.: comprovante de endereço)" maxlength="60" value="' + e(D.outro) + '">' : '') +
      '<div class="row docBts">' +
        // "capture" abre a câmera direto no celular; no computador vira um "escolher arquivo".
        '<label class="docBt' + (cheio ? ' off' : '') + '">📷 Tirar foto<input type="file" accept="image/*" capture="environment" hidden data-arq></label>' +
        '<label class="docBt' + (cheio ? ' off' : '') + '">📁 Escolher foto ou PDF<input type="file" accept="image/*,application/pdf" hidden data-arq></label>' +
        '<small class="sub" style="flex:1;min-width:180px">Até 2 fotos (frente e verso) viram <b>um PDF só</b>. Ou um PDF já escaneado. ' +
          'Limite: <b>2 MB</b> (o máximo do DATAPREV).</small>' +
      '</div>' +
      '<div class="docTh">' +
        D.fotos.map((f, i) => '<div><img src="data:image/jpeg;base64,' + b64DeBytes(f.b) + '" alt="Foto ' + (i + 1) + '">' +
          '<button type="button" class="ghost sm" data-tirafoto="' + i + '" title="Tirar esta foto">✕</button><small>Foto ' + (i + 1) + ' · ' + tamanho(f.b.length) + '</small></div>').join('') +
        (D.pdf ? '<div class="docPdf">📄 ' + e(D.pdfNome) + ' · ' + tamanho(D.pdf.length) + ' <button type="button" class="ghost sm" data-tirapdf>✕</button></div>' : '') +
      '</div>' +
      (tot ? '<p class="sub docTot' + (tot > MAX ? ' docV' : '') + '">Tamanho: <b>' + tamanho(tot) + '</b> de 2 MB' +
        (tot > MAX && !D.pdf ? ' — ao salvar, as fotos são comprimidas até caber.' : '') + '</p>' : '') +
      '<div class="row fim"><button type="button" class="ok" data-salva' + (D.fotos.length || D.pdf ? '' : ' disabled') + '><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg> Salvar documento</button></div>';
    desenhaLista();
  }

  /** A lista dos guardados (soDesenha = usa a última lista, sem ir ao banco). */
  async function lista() {
    const E = D;
    try {
      const r = await BD.rpc('documentos_listar', { p_cpf: E.cpf });
      if (D !== E) return;
      E.lista = (r && r.itens) || [];
    } catch (x) {
      if (D !== E) return;
      const l = q('#docL'); if (l) l.innerHTML = '<p class="sub">' + e(x.message || String(x)) + '</p>';
      return;
    }
    desenhaLista();
  }
  function desenhaLista() {
    const l = q('#docL');
    if (!l || !D || !D.lista) return;
    l.innerHTML = D.lista.length ? D.lista.map(x =>
      '<div class="docI"><div style="flex:1;min-width:0"><b>' + e(x.titulo) + '</b>' +
        '<small class="sub">' + e(x.data) + ' · ' + e(x.por) + ' · ' + e(x.kb) + ' KB · ' + e(x.origem) + '</small></div>' +
      '<span class="tg' + (x.dias <= 5 ? ' docV' : '') + '" title="Apagado sozinho depois de 30 dias">apaga em ' + x.dias + ' dia' + (x.dias === 1 ? '' : 's') + '</span>' +
      '<button type="button" class="sec sm" data-ver="' + x.id + '">👁 Abrir</button>' +
      '<button type="button" class="ghost sm" data-apaga="' + x.id + '" title="Apagar agora (pede a sua senha)">🗑</button></div>').join('')
      : '<p class="sub" style="margin:4px 0">Nenhum documento guardado para este CPF.</p>';
  }

  // ---------- cliques e campos (um ouvinte só, na janela) ----------
  function clique(ev) {
    const t = ev.target;
    if (t.closest('[data-fecha]')) return D && D.ed ? edCancela() : fecha();
    if (t.closest('[data-pedeok]')) return pedeOk();
    if (!D) return;
    const b = s => t.closest(s);
    let x;
    if ((x = b('[data-tit]'))) { D.tit = x.dataset.tit; desenha(); if (D.tit === 'OUTRO') setTimeout(() => { const o = q('#docOu'); if (o) o.focus(); }, 0); return; }
    if ((x = b('[data-tirafoto]'))) { D.fotos.splice(Number(x.dataset.tirafoto), 1); return desenha(); }
    if (b('[data-tirapdf]')) { D.pdf = null; D.pdfNome = ''; return desenha(); }
    if ((x = b('[data-salva]'))) return salvar(x);
    if ((x = b('[data-ver]'))) return ver(Number(x.dataset.ver), x);
    if ((x = b('[data-apaga]'))) return apaga(Number(x.dataset.apaga));
    if (b('[data-gira]')) return edGira();
    if (b('[data-inteira]')) { edPontos(0); return edDesenha(); }
    if ((x = b('[data-edok]'))) return edOk(x);
    if (b('[data-edcancela]')) return edCancela();
  }
  function mudou(ev) {
    const t = ev.target;
    if (t.matches('[data-arq]')) return arquivo(t);
    if (t.matches('[data-modo]') && D && D.ed) { D.ed.modo = t.checked; D.modoDoc = t.checked; }
  }
  function digitou(ev) {
    const t = ev.target;
    if (t.id === 'docCpf') { t.value = maskCpf(t.value); return pedeCpf(); }
    if (t.id === 'docOu' && D) D.outro = t.value;
  }

  /** Foto: vai para o ajuste. PDF: confere o tamanho (2 MB) e se é PDF mesmo. */
  async function arquivo(inp) {
    const f = inp.files && inp.files[0];
    inp.value = '';
    if (!f || !D) return;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      if (D.fotos.length) return App.aviso('Ou fotos, ou um PDF: tire as fotos antes de escolher o PDF.', 'err');
      if (f.size > MAX) return App.aviso('O PDF tem ' + tamanho(f.size) + ' e o limite do DATAPREV é 2 MB. Escaneie de novo em qualidade menor (150 dpi, tons de cinza) ou use 📷 Tirar foto.', 'err');
      const u8 = new Uint8Array(await f.arrayBuffer());
      if (!ehPdf(u8)) return App.aviso('Este arquivo não é um PDF.', 'err');
      D.pdf = u8; D.pdfNome = f.name;
      return desenha();
    }
    if (!/^image\//.test(f.type)) return App.aviso('Escolha uma foto ou um PDF.', 'err');
    if (D.pdf) return App.aviso('Já tem um PDF escolhido: tire o PDF para usar fotos.', 'err');
    if (D.fotos.length >= MAX_FOTOS) return App.aviso('No máximo 2 fotos (frente e verso).', 'err');
    try { await editor(f); } catch (x) { App.aviso('Não consegui ler a foto. Tente de novo.', 'err'); }
  }

  // =====================================================================================
  // Ajuste da foto (como o "cortar" do WhatsApp): 4 pontos nos cantos do documento
  // =====================================================================================
  async function editor(f) {
    const url = URL.createObjectURL(f);
    let img;
    try {
      img = await new Promise((ok, er) => { const i = new Image(); i.onload = () => ok(i); i.onerror = er; i.src = url; });
    } finally { URL.revokeObjectURL(url); }
    // no máximo 2200 px no lado maior: a foto do celular (4000 px) pesaria demais no aparelho
    const M = 2200, k = Math.min(1, M / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    D.ed = { src: c, pts: null, modo: false };   // 09/12: sempre colorido
    edPontos(0.06);
    edTela();
  }
  function edPontos(m) {
    const E = D.ed, w = E.src.width, h = E.src.height;
    E.pts = [[w * m, h * m], [w * (1 - m), h * m], [w * (1 - m), h * (1 - m)], [w * m, h * (1 - m)]];
  }
  function edGira() {
    const E = D.ed, s = E.src, c = document.createElement('canvas');
    c.width = s.height; c.height = s.width;
    const g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(s, 0, 0);
    E.src = c; edPontos(0.06); edDesenha();
  }
  function edCancela() { D.ed = null; desenha(); }
  function edTela() {
    const E = D.ed;
    J.el.innerHTML = cab('✂️ Ajustar a foto') +
      '<p class="sub" style="margin:2px 0 8px">Arraste as 4 bolinhas até os <b>cantos do documento</b>. A parte de dentro vira um retângulo reto.</p>' +
      '<div class="docEdW"><canvas id="docEdC"></canvas></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">' +
        '<button type="button" class="sec sm" data-gira>↻ Girar 90°</button>' +
        '<button type="button" class="sec sm" data-inteira>⛶ Foto inteira</button>' +
      '</div>' +
      '<div class="row fim"><button type="button" class="sec" data-edcancela>Cancelar</button><button type="button" class="ok" data-edok>✔ Usar esta foto</button></div>';
    const cv = q('#docEdC');
    let pega = -1;
    const pos = ev => { const r = cv.getBoundingClientRect(), z = D.ed.src.width / r.width; return [(ev.clientX - r.left) * z, (ev.clientY - r.top) * z, z]; };
    cv.addEventListener('pointerdown', ev => {
      const [x, y, z] = pos(ev);
      let mel = -1, md = 1e9;
      D.ed.pts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < md) { md = d; mel = i; } });
      if (md < 48 * z) { pega = mel; cv.setPointerCapture(ev.pointerId); ev.preventDefault(); }
    });
    cv.addEventListener('pointermove', ev => {
      if (pega < 0 || !D || !D.ed) return;
      const [x, y] = pos(ev);
      D.ed.pts[pega] = [Math.max(0, Math.min(D.ed.src.width, x)), Math.max(0, Math.min(D.ed.src.height, y))];
      edDesenha();
    });
    const solta = () => { pega = -1; };
    cv.addEventListener('pointerup', solta); cv.addEventListener('pointercancel', solta);
    edDesenha();
  }
  function edDesenha() {
    const E = D && D.ed, cv = q('#docEdC');
    if (!E || !cv) return;
    cv.width = E.src.width; cv.height = E.src.height;
    const g = cv.getContext('2d'), z = E.src.width / (cv.getBoundingClientRect().width || E.src.width), P = E.pts;
    g.drawImage(E.src, 0, 0);
    g.save();
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.beginPath(); g.rect(0, 0, cv.width, cv.height);
    g.moveTo(P[0][0], P[0][1]); for (let i = 3; i >= 0; i--) g.lineTo(P[i][0], P[i][1]);
    g.closePath(); g.fill('evenodd');
    g.strokeStyle = '#4f8fe6'; g.lineWidth = 3 * z;
    g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke();
    P.forEach(p => {
      g.beginPath(); g.arc(p[0], p[1], 14 * z, 0, 7); g.fillStyle = 'rgba(79,143,230,.35)'; g.fill();
      g.lineWidth = 3 * z; g.strokeStyle = '#fff'; g.stroke();
      g.beginPath(); g.arc(p[0], p[1], 4 * z, 0, 7); g.fillStyle = '#fff'; g.fill();
    });
    g.restore();
  }
  async function edOk(b) {
    const E = D.ed;
    if (!E) return;
    b.disabled = true; b.textContent = 'Ajustando…';
    await new Promise(r => setTimeout(r, 30));   // deixa a tela mostrar o "Ajustando…"
    try {
      const out = desentorta(E.src, E.pts, 1600, E.modo), qual = E.modo ? .55 : .6;
      D.fotos.push({ c: out, q: qual, b: jpeg(out, 1, qual) });
      D.ed = null;
      desenha();
    } catch (x) {
      b.disabled = false; b.textContent = '✔ Usar esta foto';
      App.aviso('Não consegui ajustar a foto: ' + (x.message || x), 'err');
    }
  }

  // =====================================================================================
  // Salvar, abrir e apagar (ajudante)
  // =====================================================================================
  async function salvar(b) {
    const tit = D.tit === 'OUTRO' ? String(D.outro || '').trim() : D.tit;
    if (!tit) return App.aviso('Escreva o título do documento.', 'err');
    const E = D, txt = b.innerHTML;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>Salvando…';
    try {
      let pdf = E.pdf, origem = 'PDF';
      if (!pdf) {
        origem = 'FOTO';
        await new Promise(r => setTimeout(r, 30));
        pdf = pdfDasFotos(E.fotos);
      }
      if (pdf.length > MAX) throw new Error('O documento passa de 2 MB (limite do DATAPREV).');
      const opId = 'doc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      const pedido = { cpf: E.cpf, nome: E.nome, titulo: tit, pdf64: b64DeBytes(pdf), origem: origem, opId: opId };
      let r;
      try {
        r = await BD.ajudante('docSalvar', pedido);
      } catch (x) {
        // 09/12 (Irving: "salvar offline se tiver sem internet"): sem internet, o documento fica
        // guardado neste aparelho e vai sozinho quando a internet voltar (Offline, abaixo).
        if (!semRede(x)) throw x;
        await Offline.guardar(pedido);
        r = { mensagem: 'Sem internet: o documento ficou guardado neste aparelho e vai ser enviado sozinho quando a internet voltar. Não feche o navegador até lá.' };
      }
      App.aviso((r && r.mensagem) || 'Documento salvo.', 'ok');
      if (D !== E) return;
      E.fotos = []; E.pdf = null; E.pdfNome = ''; E.outro = '';
      desenha();
      lista();
    } catch (x) {
      App.aviso(x.message || String(x), 'err');
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  // =====================================================================================
  // OFFLINE (09/12): documentos salvos sem internet
  // Ficam no IndexedDB DESTE navegador (não vão para o celular de ninguém nem para a nuvem) só
  // até serem enviados; enviados, são apagados daqui. Cada um guarda o login de quem salvou e
  // só é enviado com essa pessoa logada (o ajudante registra quem mandou). O opId é o mesmo do
  // primeiro clique: se o envio cair no meio, mandar de novo não duplica.
  // Limite: 20 documentos esperando. Só funciona com a página já aberta quando a internet cai
  // (abrir o sistema sem internet não dá: o login precisa do banco).
  // =====================================================================================
  function semRede(x) {
    const m = String((x && x.message) || x || '');
    return (typeof navigator !== 'undefined' && navigator.onLine === false) || /não respondeu|sem conexão|failed to fetch|networkerror|load failed/i.test(m);
  }
  const Offline = (() => {
    const BANCO = 'cras-docs-offline', LOJA = 'docs', MAXF = 20;
    function abrirBd() {
      return new Promise((ok, falha) => {
        if (typeof indexedDB === 'undefined') return falha(new Error('Este navegador não guarda documentos sem internet.'));
        const r = indexedDB.open(BANCO, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore(LOJA, { keyPath: 'opId' }); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => falha(r.error || new Error('Não deu para guardar no aparelho.'));
      });
    }
    // fn recebe a "loja" e devolve o pedido (getAll, put, delete); a resposta vem no fim.
    async function op(modo, fn) {
      const bd = await abrirBd();
      return new Promise((ok, falha) => {
        const t = bd.transaction(LOJA, modo);
        const r = fn(t.objectStore(LOJA));
        t.oncomplete = () => { bd.close(); ok(r ? r.result : undefined); };
        t.onerror = () => { bd.close(); falha(t.error || new Error('Erro no armazenamento do aparelho.')); };
      });
    }
    const todos = () => op('readonly', l => l.getAll()).then(x => x || []).catch(() => []);
    async function guardar(p) {
      const ja = await todos();
      if (ja.length >= MAXF) throw new Error('Já há ' + MAXF + ' documentos esperando internet neste aparelho. Espere a internet voltar.');
      const u = (App.ctx() && App.ctx().usuario) || {};
      await op('readwrite', l => l.put(Object.assign({}, p, { login: u.login || '', quando: Date.now() })));
      avisa();
    }
    let enviando = false;
    /** Manda o que estiver guardado (só os de quem está logado). Devolve quantos foram. */
    async function enviar(mostrar) {
      if (enviando || !App.ctx() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
      enviando = true;
      let n = 0, erro = '';
      try {
        const u = App.ctx().usuario || {};
        for (const d of await todos()) {
          if (d.login && d.login !== u.login) continue;
          try {
            const p = Object.assign({}, d); delete p.login; delete p.quando;
            await BD.ajudante('docSalvar', p);
            await op('readwrite', l => l.delete(d.opId));
            n++;
          } catch (x) {
            if (semRede(x)) break;              // a internet caiu de novo: tenta depois
            erro = x.message || String(x);      // o ajudante recusou: fica guardado e avisa
          }
        }
      } finally { enviando = false; }
      if (n) App.aviso(n + ' documento(s) salvo(s) sem internet foram enviados.', 'ok');
      else if (erro && mostrar) App.aviso('Não deu para enviar: ' + erro, 'err');
      avisa();
      return n;
    }
    async function quantos() {
      const u = (App.ctx() && App.ctx().usuario) || {};
      return (await todos()).filter(d => !d.login || d.login === u.login).length;
    }
    // Avisa quem quiser saber (a aba Documentos do Fim do dia mostra o número).
    const ouvintes = [];
    function avisa() { quantos().then(n => ouvintes.forEach(f => { try { f(n); } catch (e) { } })); }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => setTimeout(() => enviar(false), 2000));
      setInterval(() => enviar(false), 60000);
    }
    return { guardar, enviar, quantos, ouvir: f => ouvintes.push(f) };
  })();

  async function ver(id, b) {
    const txt = b.innerHTML, nome = D && D.nome;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await BD.ajudante('docBaixar', { id: id });
      Form.mostrarPdf(r, (nome ? nome + ' · ' : '') + ((r && r.titulo) || 'documento'));
    } catch (x) {
      App.aviso(x.message || String(x), 'err');
    } finally {
      if (b.isConnected) { b.disabled = false; b.innerHTML = txt; }
    }
  }

  async function apaga(id) {
    const x = (D.lista || []).find(y => y.id === id);
    if (!x) return;
    const ok = await Conta.pedirSenha('Apagar documento', 'Para apagar "' + x.titulo + '", digite a sua senha. Não dá para desfazer.');
    if (!ok) return;
    const E = D;
    const r = await App.tarefa(() => BD.ajudante('docExcluir', { id: id }));
    if (r) App.aviso(r.mensagem || 'Documento apagado.', 'ok');
    if (D === E) lista();
  }

  return { abre, Offline, semRede, maskCpf, tamanho, b64DeBytes, bytesDeB64, ehPdf, jpegInfo, pdfDeJpegs, homografia, MAX };
})();
