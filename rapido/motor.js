/* =====================================================================================
   formulario.js — monta um formulário em HTML a partir do modelo convertido do Google Docs
   (modelos/*.js) e dos valores dos campos (dados/*.js), e divide em folhas A4 para imprimir.

   Por que assim: o texto do modelo vem do próprio Docs da Prefeitura (convertido, não
   redigitado), então fica idêntico ao oficial. Os campos {{X}} viram <span data-ph="X">, e a
   regra de preenchimento é a MESMA do Script (psi_phValor_ em Formularios.gs): o que o sistema
   escreve sai em negrito; campo vazio usa o texto padrão do modelo ({{X|padrão}}), sem negrito.

   Folhas: cada folha tem o tamanho e as margens do modelo. A primeira usa o cabeçalho "first"
   (se o modelo tiver "primeira página diferente"), as outras o "default". O texto vai entrando
   folha por folha; parágrafo que não cabe passa inteiro para a próxima; tabela que não cabe
   é dividida por linhas.

   Regras de quebra (as mesmas do Script, mais a da frente e verso):
     - DSF: o recibo começa sempre numa folha nova;
     - certidão: o Anexo II começa sempre numa folha ÍMPAR (folha 3), e a folha 2 sai em branco,
       sem cabeçalho (Irving, 06/12/2026: a equipe imprime frente e verso).
   ===================================================================================== */
(function () {
  'use strict';

  const QUEBRAS = {
    // encolher: o pedido da certidão tem que caber na folha 1 (diminui as linhas em branco)
    CERT: { re: /^(1\.\s*)?IDENTIFICA[ÇC][ÃA]O DO\(A\) REQUERENTE/i, impar: true, encolher: true },
    // DSF (Irving, 06/12/2026): o recibo sai numa folha separada, na 3; se o parecer passar da
    // folha 2, o recibo vai para a próxima ímpar (5, 7...). O parecer pode ocupar a folha 2.
    DSF: { re: /^DIRETORIA DE BENEF[IÍ]CIOS SOCIOASSISTENCIAIS/i, impar: true, encolher: false },
    // DMAE (Irving, 06/12/2026): as assinaturas e a data ficam na folha 1. No Google elas caem
    // no alto da folha 2; aqui as linhas em branco da folha 1 diminuem até elas caberem.
    // O recibo do DMAE começa sempre numa folha nova (não deixa o título sozinho no pé da folha 2).
    // Exclusão de pessoa: com o cabeçalho novo (mais alto) passava um pouco da folha; cabe numa só
    EXCPES: { folha1: /^\(A ROGO/ },
    DMAE: { folha1: /^Data:\s*\{\{DATA\}\}/, re: /^RECIBO\s*$/, impar: false }
  };

  /** Ajustes de modelo pedidos pelo Irving (06/12/2026) que o Google não faz: rodam depois de
   *  preencher os campos e antes de dividir em folhas. O modelo do Google continua igual. */
  const AJUSTES = {
    // Pró-Pão (Irving, 07/12/2026): o cabeçalho da folha 1 fica igual ao da folha 2 (no modelo a
    // caixa da folha 1 encosta no logo e na borda da moldura). Copia a posição do logo e da caixa.
    PROPAO(raiz) {
      const logos = raiz.querySelectorAll('img[src*="img-f5c5f36072"]');
      const caixas = Array.from(raiz.querySelectorAll('.txbx')).filter(t => /PROTE[ÇC]/.test(t.textContent));
      if (logos.length < 2 || caixas.length < 2) return;
      logos[0].style.marginLeft = logos[1].style.marginLeft; logos[0].style.marginTop = logos[1].style.marginTop;
      ['x', 'y'].forEach(k => { caixas[0].dataset[k] = caixas[caixas.length - 1].dataset[k]; });
    },
    UNICONS(raiz) {
      const ps = Array.from(raiz.querySelectorAll('.p'));
      // 1) "Declaro ter clareza de que:" (Termo de Declaração): no modelo os tópicos estão
      //    tortos (cada um com um recuo, frases partidas em parágrafos soltos). Vira uma lista
      //    com marcador: parágrafo que começa com "-" abre um tópico; o resto continua o anterior.
      const ini = ps.findIndex(p => /^Declaro ter clareza de que:/.test(p.dataset.txt || '') && !p.closest('td'));
      // o marcador da lista do modelo é um caractere da fonte Symbol (aparece como um quadradinho)
      const semRotulo = p => { p.querySelectorAll('span[style*="min-width"]').forEach(x => { if (!/[0-9A-Za-zÀ-ú]/.test(x.textContent)) x.remove(); }); return p; };
      const ehTermoDeclaracao = ini >= 0 && ps.slice(ini + 1, ini + 3).some(p => /^\s*-\s*As fam/.test(semRotulo(p).textContent));
      if (ehTermoDeclaracao) {
        let atual = null;
        for (let j = ini + 1; j < ps.length; j++) {
          const p = ps[j];
          if (/^Assumo o compromisso/.test(p.dataset.txt || '') || p.closest('td') || j > ini + 12) break;
          if (!/\S/.test(p.textContent.replace(/​/g, ''))) { p.remove(); continue; }
          semRotulo(p);
          // tira os espaços (e o "-") do começo do texto
          const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          const novo = /^\s*-/.test(p.textContent);
          for (let n = tw.nextNode(); n; n = tw.nextNode()) {
            const antes = n.data;
            n.data = novo ? antes.replace(/^\s*-?\s*/, '') : antes.replace(/^\s+/, '');
            if (n.data) break;
          }
          p.querySelectorAll('span.tab').forEach(t => t.remove());
          if (novo || !atual) {
            atual = p;
            p.style.marginLeft = '53.85pt'; p.style.textIndent = '-14pt'; p.style.marginTop = '0';
            const m = document.createElement('span');
            m.textContent = '•'; m.style.cssText = 'display:inline-block;min-width:14pt;text-indent:0';
            p.insertBefore(m, p.firstChild);
          } else {
            // continuação: o texto entra no tópico anterior, separado por um espaço
            const z = Array.from(atual.childNodes).reverse().find(n => n.nodeType === 3 && n.data === '​');
            if (z) z.remove();
            atual.appendChild(document.createTextNode(' '));
            while (p.firstChild) atual.appendChild(p.firstChild);
            p.remove();
          }
        }
      }
      // 2) cabeçalho federal do Termo de Declaração: brasão centralizado e, embaixo, o nome do
      //    Ministério centralizado (no modelo o texto fica justificado e partido ao lado do brasão)
      const bras = raiz.querySelector('img[src*="img-81116a1def"]');
      if (bras) {
        bras.style.float = 'none'; bras.style.display = 'block'; bras.style.margin = '0 auto 2pt';
        const pb = bras.closest('.p'); pb.style.marginLeft = '0'; pb.style.textAlign = 'center'; pb.style.lineHeight = '0';
        ps.filter(p => /^(Minist[ée]rio do Desenvolvimento|Fam[íi]lia e Combate)/.test(p.dataset.txt || '')).forEach(p => {
          p.style.textAlign = 'center'; p.style.marginLeft = '0'; p.style.marginRight = '0'; p.style.textIndent = '0';
          // vazios entre o brasão e o texto somem, para o nome ficar logo abaixo dele
          for (let v = p.previousElementSibling; v && v !== pb && vazio(v); v = p.previousElementSibling) v.remove();
        });
      }
      // 3) Termo de Responsabilidade: o último tópico ("A prestação de informações falsas...") não
      //    tem a tabulação depois do marcador que os outros têm, e ficava desalinhado
      ps.filter(p => /^A presta[çc][ãa]o de informa[çc][õo]es falsas/.test(p.dataset.txt || '') && !p.querySelector('span.tab')).forEach(p => {
        const rot = p.querySelector('span[style*="min-width"]');
        const tab = document.createElement('span'); tab.className = 'tab';
        if (rot) rot.after(tab); else p.insertBefore(tab, p.firstChild);
      });
      // 4) datas de nascimento centralizadas na tabela de moradores
      raiz.querySelectorAll('table').forEach(t => {
        if (!/RELAÇÃO DOS COMPONENTES/i.test(t.textContent)) return;
        t.querySelectorAll('td').forEach(td => {
          if (/^\s*\d{2}\/\d{2}\/\d{4}\s*$/.test(td.textContent.replace(/​/g, '')) || /Data de\s*Nascimento/i.test(td.textContent))
            td.querySelectorAll('.p').forEach(p => { p.style.textAlign = 'center'; p.style.marginLeft = '0'; p.style.textIndent = '0'; });
        });
      });
    }
  };

  /** A regra do psi_phValor_: valor do sistema (negrito) ou o padrão do modelo (normal). */
  function valorDoCampo(dados, k, padrao) {
    let v, conhecido = Object.prototype.hasOwnProperty.call(dados, k);
    v = conhecido ? String(dados[k] == null ? '' : dados[k]) : '';
    let negrito = true;
    if (!/\S/.test(v) && !/^X_/.test(k)) { v = padrao || ''; negrito = false; }
    if (/^X_/.test(k) && !/\S/.test(v)) negrito = false;
    return { v: v.replace(/\r\n?/g, '\n'), negrito, conhecido };
  }

  function preencher(raiz, dados, desconhecidos) {
    raiz.querySelectorAll('span[data-ph]').forEach(sp => {
      const k = sp.dataset.ph, r = valorDoCampo(dados, k, sp.dataset.padrao);
      if (!r.conhecido) desconhecidos.add(k);
      sp.textContent = r.v;
      if (r.negrito && r.v) sp.style.fontWeight = 'bold';
    });
  }

  /** Tabulação: o Docs mede a partir da margem (ou da borda da célula). Cada tab anda até a
   *  próxima parada do parágrafo (data-tabs) ou até o próximo múltiplo de 0,5 polegada. */
  function ajustarTabs(area) {
    area.querySelectorAll('.p').forEach(p => {
      const tabs = p.querySelectorAll('span.tab');
      if (!tabs.length) return;
      // parágrafo centralizado: o Docs centraliza o texto e as tabs da frente não empurram nada
      // ("Uberlândia, ___ de ___" do Cadastro Único)
      if (getComputedStyle(p).textAlign === 'center') { tabs.forEach(t => { t.style.display = 'none'; }); return; }
      const paradas = (p.dataset.tabs ? JSON.parse(p.dataset.tabs) : []).map(t => t[1]).filter(x => x > 0).sort((a, b) => a - b);
      const caixa = p.closest('td') || area;
      const cs = getComputedStyle(caixa);
      const origem = caixa.getBoundingClientRect().left + parseFloat(cs.paddingLeft || 0) + parseFloat(cs.borderLeftWidth || 0);
      const pt = 96 / 72; // px por ponto
      tabs.forEach(t => {
        t.style.display = 'inline-block'; t.style.width = '0px';
        const x = (t.getBoundingClientRect().left - origem) / pt;
        let alvo = paradas.find(s => s > x + 0.5);
        if (alvo === undefined) alvo = (Math.floor(x / 36 + 0.0001) + 1) * 36;
        t.style.width = ((alvo - x) * pt) + 'px';
        // tab sublinhada (linha para preencher à mão): o sublinhado do texto não passa para uma
        // caixa vazia, então desenha a linha como borda de baixo
        for (let e = t.parentElement; e && e !== p.parentElement; e = e.parentElement) {
          if (getComputedStyle(e).textDecorationLine.includes('underline')) {
            t.style.borderBottom = '1px solid currentColor'; t.style.verticalAlign = '-0.15em'; break;
          }
        }
      });
      // Linha que começa só com tabs/espaços e por isso passa da margem direita (ex.: parentesco
      // da certidão de nascimento, recuo de 252pt + 5 tabs): o Docs joga o texto para o recuo
      // esquerdo. Aqui tira o espaço da frente e o recuo da 1ª linha, e o texto fica no mesmo lugar.
      if (p.scrollWidth > p.clientWidth + 1) {
        const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        const frente = [];
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          if (n.nodeType === 1) { if (n.classList.contains('tab')) frente.push(n); continue; }
          const m = n.data.match(/^[ \u00a0\u200b]*/)[0];
          if (m.length < n.data.length) { frente.push([n, m.length]); break; }
          frente.push([n, m.length]);
        }
        const ultimo = frente[frente.length - 1];
        if (Array.isArray(ultimo) && ultimo[0].data.length > ultimo[1]) {
          frente.forEach(x => {
            if (Array.isArray(x)) x[0].data = x[0].data.slice(x[1]);
            else x.style.display = 'none';
          });
          p.style.textIndent = '0';
        }
      }
      // Ainda passando da margem (ex.: "_____   Uberlândia, data" no Firefox, que mede a fonte um
      // pouco diferente): encolhe as tabs, da última para a primeira, até caber
      const vis = Array.from(tabs).filter(t => t.style.display !== 'none').reverse();
      for (const t of vis) {
        const sobra = p.scrollWidth - p.clientWidth;
        if (sobra <= 1) break;
        t.style.width = Math.max(0, parseFloat(t.style.width) - sobra - 1) + 'px';
      }
    });
  }

  /** Imagem/caixa "ancorada" (fora do texto): o Docs mede a posição a partir da página, da
   *  margem ou do parágrafo. Aqui ela está dentro do parágrafo; converte para a mesma medida. */
  function posicionarAncoras(folha) {
    const pt = 96 / 72, fr = folha.getBoundingClientRect();
    const grupos = new Map(); // moldura (td) -> itens, para empurrar todos juntos
    folha.querySelectorAll('[data-relx]').forEach(el => {
      const p = el.parentElement, pr = p.getBoundingClientRect();
      const caixa = p.closest('td, .area, .cab') || folha, cr = caixa.getBoundingClientRect();
      const x = parseFloat(el.dataset.x) * pt, y = parseFloat(el.dataset.y) * pt;
      const rx = el.dataset.relx, ry = el.dataset.rely;
      const baseX = rx === 'page' ? fr.left : (rx === 'margin' || rx === 'column') ? cr.left : pr.left;
      const baseY = ry === 'page' ? fr.top : ry === 'margin' ? cr.top : pr.top;
      const item = { el, pr, left: baseX + x, top: baseY + y, larg: el.getBoundingClientRect().width };
      if (caixa.tagName === 'TD') {
        if (!grupos.has(caixa)) grupos.set(caixa, []);
        grupos.get(caixa).push(item);
      }
      el.style.left = (item.left - pr.left) + 'px';
      el.style.top = (item.top - pr.top) + 'px';
    });
    // Dentro de uma moldura (célula de tabela) nada passa da borda (Irving, 06/12/2026: o
    // cabeçalho do Pró-Pão tem que ficar dentro do enquadramento). Se passar da direita, logo e
    // caixa andam juntos para a esquerda, para a caixa não cobrir o logo.
    grupos.forEach((itens, caixa) => {
      const cr = caixa.getBoundingClientRect(), cs = getComputedStyle(caixa);
      const esq = cr.left + parseFloat(cs.borderLeftWidth || 0) + 2;
      const dir = cr.right - parseFloat(cs.borderRightWidth || 0) - 2;
      const cima = cr.top + parseFloat(cs.borderTopWidth || 0) + 2;
      const passa = Math.max(0, ...itens.map(it => it.left + it.larg - dir));
      // logo "acima e abaixo do texto" (bloco com recuo) na mesma moldura também anda
      if (passa > 0) caixa.querySelectorAll('img:not([data-relx])').forEach(im => {
        if (getComputedStyle(im).display === 'block') im.style.marginLeft = Math.max(0, parseFloat(getComputedStyle(im).marginLeft) - passa) + 'px';
      });
      itens.forEach(it => {
        const left = Math.max(esq, it.left - passa), top = Math.max(cima, it.top);
        it.el.style.left = (left - it.pr.left) + 'px';
        it.el.style.top = (top - it.pr.top) + 'px';
      });
    });
  }

  function novaFolha(livro, modelo, tipo) {
    const pg = modelo.pagina;
    const f = document.createElement('div');
    f.className = 'folha';
    f.style.width = pg.w + 'pt'; f.style.height = pg.h + 'pt';
    livro.appendChild(f);
    const n = livro.children.length;
    if (tipo === 'branca') { f.classList.add('branca'); return { folha: f, area: null }; }
    const html = modelo.primeiraDiferente && n === 1 ? modelo.cabecalhos.first : modelo.cabecalhos['default'];
    let topo = pg.top;
    if (html) {
      const cab = document.createElement('div');
      cab.className = 'cab';
      cab.style.cssText = `position:absolute;left:${pg.left}pt;right:${pg.right}pt;top:${pg.header}pt`;
      cab.innerHTML = html;
      f.appendChild(cab);
      // como o Docs: se o texto do cabeçalho passar da margem de cima, o corpo desce
      topo = Math.max(topo, pg.header + cab.offsetHeight * 72 / 96);
    }
    const area = document.createElement('div');
    area.className = 'area';
    area.style.cssText = `position:absolute;left:${pg.left}pt;right:${pg.right}pt;top:${topo}pt;bottom:${pg.bottom}pt`;
    f.appendChild(area);
    return { folha: f, area };
  }

  const cabe = area => area.scrollHeight <= area.clientHeight + 1;

  /** Tabela com quebra à mão: devolve a continuação (outra tabela, com o que vem depois da
   *  quebra) ou null. Linha com várias células: as linhas seguintes vão para a continuação.
   *  Dentro da célula: os blocos depois do parágrafo da quebra vão para uma linha nova. */
  function partirNaQuebra(tabela) {
    const q = tabela.querySelector('.quebra-manual');
    const tr = q.closest('tr'), td = q.closest('td');
    if (!tr || tr.closest('table') !== tabela) return null;
    const resto = tabela.cloneNode(false), cg = tabela.querySelector(':scope > colgroup');
    if (cg) resto.appendChild(cg.cloneNode(true));
    const tb = document.createElement('tbody'); resto.appendChild(tb);
    let bloco = q.closest('.p');
    while (bloco && bloco.parentElement !== td) bloco = bloco.parentElement;
    q.remove();
    if (bloco && bloco.nextElementSibling) {
      const nova = tr.cloneNode(false); nova.removeAttribute('style');
      Array.from(tr.cells).forEach(c => {
        const c2 = c.cloneNode(false); nova.appendChild(c2);
        if (c === td) while (bloco.nextElementSibling) c2.appendChild(bloco.nextElementSibling);
      });
      tb.appendChild(nova);
    }
    let r = tr.nextElementSibling;
    while (r) { const prox = r.nextElementSibling; tb.appendChild(r); r = prox; }
    return tb.rows.length ? resto : null;
  }

  /** Parte uma linha de tabela: o fim do conteúdo de cada célula vai para uma linha nova no
   *  começo de "destino" (o tbody da continuação). Devolve false se não deu para caber. */
  function partirLinha(tr, area, destino) {
    const nova = tr.cloneNode(false);
    nova.removeAttribute('style'); // a altura mínima fica só na primeira parte
    const pares = Array.from(tr.cells).map(td => { const c = td.cloneNode(false); nova.appendChild(c); return { td, c, sub: null }; });
    const desfazer = [];
    let mexeu = false;
    while (!cabe(area)) {
      // escolhe a célula mais alta que ainda tem o que mandar para a próxima folha
      const pode = x => x.td.children.length > 1 || (x.td.lastElementChild && x.td.lastElementChild.tagName === 'TABLE' && x.td.lastElementChild.rows.length > 1);
      const alvo = pares.filter(pode).sort((x, y) => y.td.scrollHeight - x.td.scrollHeight)[0];
      if (!alvo) break;
      const ult = alvo.td.lastElementChild;
      if (ult.tagName === 'TABLE' && ult.rows.length > 1) {
        // tabela dentro da célula: manda a última linha dela (numa cópia da tabela, na próxima folha)
        if (!alvo.sub || alvo.sub.orig !== ult) {
          const t2 = ult.cloneNode(false), cg = ult.querySelector(':scope > colgroup');
          if (cg) t2.appendChild(cg.cloneNode(true));
          t2.appendChild(document.createElement('tbody'));
          alvo.c.insertBefore(t2, alvo.c.firstChild);
          alvo.sub = { orig: ult, copia: t2 };
        }
        const r = ult.rows[ult.rows.length - 1];
        alvo.sub.copia.tBodies[0].insertBefore(r, alvo.sub.copia.tBodies[0].firstChild);
        desfazer.push(() => ult.tBodies[0].appendChild(r));
      } else {
        alvo.c.insertBefore(ult, alvo.c.firstChild);
        alvo.sub = null;
        desfazer.push(() => alvo.td.appendChild(ult));
      }
      mexeu = true;
    }
    if (!cabe(area) || !mexeu) { // não deu: devolve tudo
      while (desfazer.length) desfazer.pop()();
      return false;
    }
    pares.forEach(x => x.c.querySelectorAll('table').forEach(t => { if (!t.rows.length) t.remove(); }));
    destino.insertBefore(nova, destino.firstChild);
    return true;
  }
  /** Parágrafo comprido no pé da folha (ex.: o parecer do DSF): o Docs parte o parágrafo
   *  entre linhas, deixando nesta folha as linhas que cabem. Devolve o resto (outro parágrafo)
   *  ou null se nem a primeira linha cabe. */
  function partirParagrafo(p, area) {
    if (p.querySelector('img,.txbx,table')) return null;
    const fundo = area.getBoundingClientRect().top + area.clientHeight;
    const palavras = [];
    const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const re = /\S+/g; let m;
      while ((m = re.exec(n.data))) palavras.push([n, m.index]);
    }
    const r = document.createRange();
    const baixo = ([n, i]) => { r.setStart(n, i); r.setEnd(n, i + 1); return r.getBoundingClientRect().bottom; };
    // primeira palavra que passa do fundo: dali em diante vai para a próxima folha
    let k = palavras.findIndex(w => baixo(w) > fundo + 0.5);
    while (k > 0) {
      const [n, i] = palavras[k];
      r.setStart(n, i); r.setEnd(p, p.childNodes.length);
      const resto = p.cloneNode(false);
      resto.appendChild(r.extractContents());
      // linhas em branco que ficariam no pé da folha somem (no Docs elas não empurram nada)
      const textos = []; const t2 = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n2 = t2.nextNode(); n2; n2 = t2.nextNode()) textos.push(n2);
      const antes = [];
      for (let j = textos.length - 1; j >= 0; j--) {
        antes.push([textos[j], textos[j].data]);
        textos[j].data = textos[j].data.replace(/\s+$/, '');
        if (textos[j].data) break;
      }
      if (cabe(area) && /\S/.test(p.textContent.replace(/​/g, ''))) {
        resto.style.textIndent = '0'; resto.style.marginTop = '0'; p.style.marginBottom = '0';
        delete resto.dataset.quebra;
        return resto;
      }
      // não coube (a linha mudou de altura): devolve e tenta uma palavra antes
      antes.forEach(([n2, d2]) => { n2.data = d2; });
      while (resto.firstChild) p.appendChild(resto.firstChild);
      k--;
    }
    return null;
  }

  /** Campo numa célula estreita que quebrou a linha (ex.: "TERMO Nº.: 12345" na certidão de
   *  casamento por termo, "NIS: 123456789 01" na de matrícula) e a célula da direita está vazia:
   *  junta as duas, para o valor ficar na mesma linha. Isso vem do modelo (no Google também quebra). */
  function juntarCelulas(tabela) {
    tabela.querySelectorAll('td').forEach(td => {
      if (td.closest('table') !== tabela || !td.querySelector('[data-ph]')) return;
      const viz = td.nextElementSibling;
      if (!viz || viz.tagName !== 'TD' || /\S/.test(viz.textContent.replace(/​/g, '')) || viz.querySelector('img,.txbx,table')) return;
      const ps = td.querySelectorAll('.p');
      if (ps.length !== 1) return;
      const r = document.createRange(); r.selectNodeContents(ps[0]);
      const linhas = new Set(Array.from(r.getClientRects()).filter(x => x.width > 0).map(x => Math.round(x.top)));
      if (linhas.size < 2) return;
      td.colSpan = (td.colSpan || 1) + (viz.colSpan || 1);
      viz.remove();
    });
  }

  const vazio = el => el.classList.contains('p') && !/\S/.test(el.textContent.replace(/​/g, '')) && !el.querySelector('img,.txbx');

  /** Divide o corpo em folhas. Devolve a lista de avisos (folha que transbordou etc.). */
  function paginar(livro, modelo, blocos, regra) {
    const avisos = [];
    let atual = novaFolha(livro, modelo, 'normal');
    const temConteudo = () => atual.area.children.length > 0;
    const proxima = () => { atual = novaFolha(livro, modelo, 'normal'); };

    for (let i = 0; i < blocos.length; i++) {
      const b = blocos[i];
      const txt = (b.dataset && b.dataset.txt) || '';
      const quebraRegra = regra && regra.re && b.classList && b.classList.contains('p') && regra.re.test(txt);
      const depoisDeSecao = i > 0 && blocos[i - 1].dataset && blocos[i - 1].dataset.fimsecao;
      if (quebraRegra || b.dataset.quebra || depoisDeSecao) {
        if (quebraRegra && regra.impar) {
          // linhas vazias antes do Anexo não contam: elas só empurrariam o texto
          while (atual.area.lastElementChild && vazio(atual.area.lastElementChild)) atual.area.lastElementChild.remove();
          // O pedido tem que caber na folha 1 (a 2 é o verso em branco). Se transbordou um
          // pouco, traz de volta e diminui as linhas em branco até caber.
          if (regra.encolher && livro.children.length === 2 && livro.firstChild.querySelector('.area')) {
            const a1 = livro.firstChild.querySelector('.area');
            Array.from(atual.area.children).forEach(x => a1.appendChild(x));
            atual.folha.remove();
            atual = { folha: livro.firstChild, area: a1 };
            const brancas = Array.from(a1.children).filter(vazio);
            for (let passo = 0; passo < 12 && !cabe(a1) && brancas.length; passo++) {
              brancas.forEach(x => { x.style.fontSize = (parseFloat(getComputedStyle(x).fontSize) * 0.85) + 'px'; });
            }
            if (!cabe(a1)) avisos.push('O pedido não coube na folha 1 nem diminuindo as linhas em branco.');
          }
          if (temConteudo()) proxima();
          // a folha nova tem que ser ímpar: se não for, a anterior fica em branco
          if (livro.children.length % 2 === 0) {
            atual.folha.remove();
            novaFolha(livro, modelo, 'branca');
            proxima();
          }
        } else if (temConteudo()) proxima();
      }
      atual.area.appendChild(b);
      // palavra maior que a linha inteira (ex.: linha de "_____" para escrever à mão): o Docs
      // quebra no meio. Só nesses parágrafos, porque no resto a palavra que não cabe ao lado
      // de uma imagem tem que descer inteira (título do DMAE cancelamento)
      [b, ...(b.querySelectorAll ? b.querySelectorAll('.p') : [])].forEach(p => {
        if (p.classList && p.classList.contains('p') && p.scrollWidth > p.clientWidth + 1) p.style.overflowWrap = 'anywhere';
      });
      if (b.tagName === 'TABLE') juntarCelulas(b);
      // quebra de página "à mão" (Ctrl+Enter no Docs) dentro de uma tabela: parte ali, mesmo cabendo
      if (b.tagName === 'TABLE' && b.querySelector('.quebra-manual')) {
        const resto = partirNaQuebra(b);
        if (resto) { blocos.splice(i + 1, 0, resto); if (cabe(atual.area)) { proxima(); continue; } }
      }
      // quebra à mão num parágrafo solto: o que vem depois abre folha nova
      if (b.classList && b.classList.contains('p') && b.querySelector('.quebra-manual') && blocos[i + 1] && blocos[i + 1].dataset) blocos[i + 1].dataset.quebra = '1';
      if (cabe(atual.area)) continue;
      if (regra && regra.folha1 && livro.children.length === 1) {
        // tudo até o parágrafo marcado tem que ficar na folha 1: põe junto e diminui as linhas em branco
        const t = blocos.findIndex((x, j) => j >= i && x.dataset && regra.folha1.test(x.dataset.txt || ''));
        if (t >= i) {
          for (let j = i + 1; j <= t; j++) atual.area.appendChild(blocos[j]);
          const brancas = Array.from(atual.area.children).filter(vazio), orig = brancas.map(x => x.style.fontSize);
          for (let passo = 0; passo < 12 && !cabe(atual.area) && brancas.length; passo++) {
            brancas.forEach(x => { x.style.fontSize = (parseFloat(getComputedStyle(x).fontSize) * 0.8) + 'px'; });
          }
          if (cabe(atual.area)) { i = t; continue; }
          brancas.forEach((x, k) => { x.style.fontSize = orig[k]; });
          for (let j = t; j > i; j--) blocos[j].remove();
          avisos.push('As assinaturas não couberam na folha 1 nem diminuindo as linhas em branco.');
        }
      }
      if (b.tagName === 'TABLE' && b.rows.length >= 1) {
        // tabela: deixa nesta folha as linhas que cabem; o resto vai numa cópia na próxima
        const resto = b.cloneNode(false);
        const cg = b.querySelector('colgroup');
        if (cg) resto.appendChild(cg.cloneNode(true));
        const tb = document.createElement('tbody'); resto.appendChild(tb);
        while (!cabe(atual.area) && b.rows.length > 1) tb.insertBefore(b.rows[b.rows.length - 1], tb.firstChild);
        // título de seção (linha de uma célula só, centralizada, texto curto) não fica sozinho no pé da folha:
        // desce junto com o conteúdo dele (ex.: "5. CONCLUSÕES" do formulário de campo)
        const titulo = tr => tr && tr.cells.length === 1 && /\S/.test(tr.textContent.replace(/​/g, '')) && tr.textContent.length < 80 &&
          Array.from(tr.cells[0].querySelectorAll('.p')).filter(p => /\S/.test(p.textContent.replace(/​/g, ''))).every(p => !['left', 'start', 'justify'].includes(getComputedStyle(p).textAlign));
        while (b.rows.length > 2 && tb.rows.length && titulo(b.rows[b.rows.length - 1])) tb.insertBefore(b.rows[b.rows.length - 1], tb.firstChild);
        // como o Docs: não deixa só a 1ª linha (o título da tabela) sozinha no pé da folha
        const sozinha = atual.area.children.length === 1; // folha nova: aceita partir em qualquer linha
        if (cabe(atual.area) && (b.rows.length >= 2 || sozinha)) { blocos.splice(i + 1, 0, resto); proxima(); continue; }
        // linha maior que o espaço (ex.: a moldura do Pró-Pão, uma linha só com tudo dentro):
        // parte a própria linha, como o Docs faz, levando o fim de cada célula para a próxima folha
        if (b.rows.length === 1 && partirLinha(b.rows[0], atual.area, tb)) { blocos.splice(i + 1, 0, resto); proxima(); continue; }
        while (tb.rows.length) b.tBodies[0].appendChild(tb.rows[0]); // devolve as linhas: a tabela vai inteira
      }
      if (b.classList && b.classList.contains('p') && !vazio(b)) {
        const resto = partirParagrafo(b, atual.area);
        if (resto) { blocos.splice(i + 1, 0, resto); proxima(); continue; }
      }
      if (atual.area.children.length > 1) {
        b.remove();
        // linha vazia que sobrou no fim da folha some, como no Docs (não abre folha só para ela)
        if (vazio(b)) continue;
        const ant = atual.area;
        proxima();
        // imagem sozinha no pé da folha vai junto com o texto que abriu a folha nova (o brasão do
        // Termo de Declaração do Cadastro Único caía no fim da consulta, no Google também)
        let u = ant.lastElementChild;
        while (u && vazio(u)) u = u.previousElementSibling;
        if (u && u !== ant.firstElementChild && u.classList.contains('p') && u.querySelector('img') && !/\S/.test(u.textContent.replace(/​/g, ''))) atual.area.appendChild(u);
        i--; // tenta de novo na folha nova (uma tabela grande ainda pode ser dividida lá)
        continue;
      }
      avisos.push('Um bloco é maior que uma folha inteira (folha ' + livro.children.length + ').');
    }
    livro.querySelectorAll('.area').forEach(ajustarTabs);
    livro.querySelectorAll('.folha').forEach(posicionarAncoras);
    return avisos;
  }

  /**
   * Bordas das tabelas no modelo "separado" (cada célula desenha as próprias linhas).
   * Por quê: com border-collapse o navegador divide cada linha ao meio entre as duas células
   * vizinhas. Na impressão do Firefox com escala menor que 100% ("Ajustar à largura da
   * página"), essas meias-linhas de menos de 1 pixel eram arredondadas para zero e várias
   * bordas sumiam (contorno direito da consulta, quadro do Código familiar, tabela do DMAE).
   * Linha inteira numa célula só nunca some: o navegador garante pelo menos 1 ponto.
   * Para a linha não sair dobrada, onde as duas vizinhas têm borda no mesmo lado, uma delas
   * perde a sua (fica a mais grossa). Roda depois de paginar, em cada folha, para que a tabela
   * partida entre duas folhas continue com a linha de cima e a de baixo em cada pedaço.
   */
  function bordasSeparadas(raiz) {
    const LADO = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' };
    const larg = (td, lado) => {
      const st = td.style['border' + LADO[lado] + 'Style'];
      return st && st !== 'none' && st !== 'hidden' ? (parseFloat(td.style['border' + LADO[lado] + 'Width']) || 0.75) : 0;
    };
    raiz.querySelectorAll('table.tb').forEach(t => {
      // grade linha x coluna com a célula que ocupa cada posição (colspan e rowspan)
      const grade = [];
      Array.from(t.rows).forEach((tr, r) => {
        grade[r] = grade[r] || [];
        let c = 0;
        Array.from(tr.cells).forEach(td => {
          while (grade[r][c]) c++;
          for (let i = 0; i < (td.rowSpan || 1); i++) for (let j = 0; j < (td.colSpan || 1); j++) {
            grade[r + i] = grade[r + i] || [];
            grade[r + i][c + j] = td;
          }
          c += td.colSpan || 1;
        });
      });
      // vizinhas de cada célula: à direita e embaixo
      const dir = new Map(), esq = new Map(), baixo = new Map(), cima = new Map();
      const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
      grade.forEach((linha, r) => linha.forEach((a, c) => {
        if (!a) return;
        const b = linha[c + 1];
        if (b && b !== a) { add(dir, a, b); add(esq, b, a); }
        const d = grade[r + 1] && grade[r + 1][c];
        if (d && d !== a) { add(baixo, a, d); add(cima, d, a); }
      }));
      // guarda a linha original: se a tabela for partida entre duas folhas, o pedaço que ficou
      // sem a vizinha recebe a linha de volta (restaurarPontas)
      const tirar = (td, lado) => {
        const L = 'border' + LADO[lado];
        td.dataset['b' + lado] = [td.style[L + 'Width'], td.style[L + 'Style'], td.style[L + 'Color']].join(' ');
        td.style[L] = 'none';
      };
      // 1º: a célula da direita (ou de baixo) larga a dela quando todas as vizinhas já desenham
      // uma linha igual ou mais grossa naquele lado
      const passo = (antes, depois, ladoA, ladoB) => {
        antes.forEach((vizs, b) => {
          const w = larg(b, ladoB);
          if (w && Array.from(vizs).every(a => larg(a, ladoA) >= w)) tirar(b, ladoB);
        });
        // 2º: senão, a da esquerda (ou de cima) larga a dela, se todas as vizinhas cobrem
        depois.forEach((vizs, a) => {
          const w = larg(a, ladoA);
          if (w && Array.from(vizs).every(b => larg(b, ladoB) >= w)) tirar(a, ladoA);
        });
      };
      // as células que já passaram por aqui (o cabeçalho roda de novo no fim) não entram de novo
      const novas = new Set();
      grade.forEach(l => l.forEach(td => { if (td && !td.dataset.bsep) novas.add(td); }));
      const orig = new Map();
      novas.forEach(td => orig.set(td, Object.keys(LADO).map(l => larg(td, l))));
      passo(esq, dir, 'right', 'left');
      passo(cima, baixo, 'bottom', 'top');
      // No modelo "collapse" metade de cada linha fica dentro da célula; no "separate" a linha
      // inteira fica dentro de quem a desenha. Sem compensar, o texto perdia meio ponto de cada
      // lado e "R$ 1.518,00" do DMAE quebrava em duas linhas. Acerta o espaçamento interno:
      // lado que ficou com a linha: -metade; lado que largou a linha para a vizinha: +metade.
      novas.forEach(td => {
        td.dataset.bsep = '1';
        Object.keys(LADO).forEach((l, i) => {
          const w = orig.get(td)[i];
          if (!w) return;
          ajustarPad(td, l, larg(td, l) ? -w / 2 : w / 2);
        });
      });
    });
  }

  /** Soma "d" pontos ao espaçamento interno de um lado da célula (nunca menos que zero). */
  function ajustarPad(td, lado, d) {
    const L = 'padding' + lado[0].toUpperCase() + lado.slice(1);
    // sem espaçamento escrito no modelo vale o padrão do navegador para célula: 1px (0,75pt)
    const v = td.style[L] || '0.75pt';
    const pt = /px$/.test(v) ? parseFloat(v) * 0.75 : parseFloat(v) || 0;
    td.style[L] = Math.max(0, pt + d).toFixed(3) + 'pt';
  }

  /** Tabela partida entre folhas: a primeira linha de cada pedaço volta a ter a linha de cima, e a
   *  última a de baixo, quando bordasSeparadas() as tirou por causa da vizinha que foi para a outra folha. */
  function restaurarPontas(livro) {
    livro.querySelectorAll('table.tb').forEach(t => {
      const rs = t.rows;
      if (!rs.length) return;
      // a linha volta para dentro desta célula: o espaçamento que ganhou meia linha perde uma linha
      const volta = (td, lado) => {
        const k = 'b' + lado;
        if (!td.dataset[k] || td.style['border' + (lado === 'top' ? 'Top' : 'Bottom') + 'Style'] !== 'none') return;
        td.style['border' + (lado === 'top' ? 'Top' : 'Bottom')] = td.dataset[k];
        ajustarPad(td, lado, -(parseFloat(td.dataset[k]) || 0.75));
      };
      Array.from(rs[0].cells).forEach(td => volta(td, 'top'));
      Array.from(rs[rs.length - 1].cells).forEach(td => volta(td, 'bottom'));
    });
  }

  /** Monta o formulário dentro de "livro". chave = o nome do modelo (ex.: CERT_NASC_MAT). */
  window.montarFormulario = function (livro, chave, dados) {
    const modelo = (window.MODELOS || {})[chave];
    if (!modelo) throw new Error('Modelo não encontrado: ' + chave);
    livro.innerHTML = '';
    const tmp = document.createElement('div');
    tmp.innerHTML = modelo.corpo;
    const desconhecidos = new Set();
    preencher(tmp, dados, desconhecidos);
    if (AJUSTES[chave]) AJUSTES[chave](tmp);
    const regra = /^CERT_/.test(chave) ? QUEBRAS.CERT : /^DSF_/.test(chave) ? QUEBRAS.DSF : QUEBRAS[chave] && !/^(CERT|DSF)$/.test(chave) ? QUEBRAS[chave] : null;
    // Linha curta montada com tabulação (ex.: "_____    Uberlândia, data") fica no limite da
    // margem, igual ao Google. O Firefox mede o texto um tiquinho mais largo e quebrava a data
    // para a linha de baixo: nessas linhas a quebra automática fica desligada.
    tmp.querySelectorAll('.p').forEach(p => {
      if (p.querySelector('span.tab') && p.textContent.length < 120 && !p.closest('td')) p.style.whiteSpace = 'pre';
    });
    bordasSeparadas(tmp);
    const blocos = Array.from(tmp.children);
    const avisos = paginar(livro, modelo, blocos, regra);
    livro.querySelectorAll('.cab').forEach(c => preencher(c, dados, desconhecidos));
    bordasSeparadas(livro);
    restaurarPontas(livro);
    if (desconhecidos.size) avisos.push('Campos que o sistema não conhece (ficaram em branco): ' + Array.from(desconhecidos).join(', '));
    return { folhas: livro.children.length, avisos };
  };
})();
