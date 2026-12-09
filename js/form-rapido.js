/* =====================================================================================
   form-rapido.js — o MODO RÁPIDO dos formulários (pedido do Irving, 07/12/2026).

   O modo normal (o de sempre) pede o PDF ao ajudante: o Google copia o modelo do Docs, troca
   os campos e exporta o PDF (de 10 a 50 s, e gasta a cota do Google da conta do CRAS).
   O modo rápido monta o MESMO formulário em HTML, aqui no navegador, em 1 ou 2 segundos:
     • os valores dos campos saem da mesma conta do Script (js/form-rapido-dados.js, que é uma
       cópia GERADA do psi_dados_ do Formularios.gs — ver simulado-html/conversor/copiar-psi.js);
     • o texto sai do modelo da Prefeitura convertido do Google Docs (pasta rapido/modelos);
     • as folhas são montadas pelo rapido/motor.js (o mesmo do simulador aprovado pelo Irving).
   Pode ter pequenas diferenças de desenho em relação ao Google: por isso cada usuário escolhe
   na Minha área, e o normal continua sendo o padrão.

   A escolha fica nas preferências do usuário no banco (a mesma coluna do tema e do som), então
   vale em qualquer computador. Começa desligada para todos.

   07/12: reimprimir pelo histórico ("ver de novo", "Imprimir de novo") também segue a escolha
   (prepararSalvo + Form.verDeNovo). Formulário importado da base antiga, sem a assinatura
   guardada, continua saindo no modo normal.
   ===================================================================================== */
const FormRapido = (() => {
  const e = App.esc;

  // ---------- a escolha do usuário ----------
  // Fica nas preferências do usuário no banco (minhas_preferencias, chave form_rapido), como o
  // tema e o som: vale em qualquer computador. Começa DESLIGADA (Irving, 07/12/2026: ele
  // explica para cada um antes de ligar).
  const pref = () => { const c = App.ctx(); return (c && c.usuario && c.usuario.preferencias) || {}; };
  /** true = este usuário escolheu o modo rápido. */
  function ligado() { return pref().form_rapido === true; }
  /** Grava a escolha no banco. Devolve true se gravou. */
  async function ligar(sim) {
    const o = { form_rapido: !!sim };
    try { await BD.rpc('minhas_preferencias', { p: o }); }
    catch (err) { return false; }
    const c = App.ctx();
    if (c && c.usuario) c.usuario.preferencias = Object.assign({}, c.usuario.preferencias || {}, o);
    return true;
  }
  /** O formulário tem modelo convertido? (os 18 formulários de pessoa; o resto fica no normal) */
  function serve(form) {
    return !!(typeof PsiDados !== 'undefined' && (PsiDados.nomes[form] || form === 'CERT'));
  }
  /** Vai no modo rápido? (escolha do usuário + formulário que tem modelo) */
  function usar(form) { return ligado() && serve(form); }

  // ---------- os valores do formulário ----------
  /** O nome do CRAS da config pública (igual ao aj_formCras_ do ajudante). */
  function crasNome() {
    const v = ((App.ctx() || {}).config || {}).CRAS_NOME;
    const s = typeof v === 'string' ? v : (v && typeof v === 'object' && v.v !== undefined ? String(v.v) : String(v || ''));
    return s.trim() || 'CRAS Jardim Brasília';
  }

  /** "dd-MM-yyyy HH.mm" no fuso de Brasília (o mesmo carimbo do nome do PDF do ajudante). */
  function carimbo() {
    const p = {};
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
    return p.day + '-' + p.month + '-' + p.year + ' ' + p.hour + '.' + p.minute;
  }

  /**
   * Monta os valores do formulário que acabou de ser salvo (id = P0.salvoId).
   * Lê do banco o que foi GRAVADO (pessoa, campos, composição), como o ajudante faz, para os
   * dois modos saírem iguais. Assinatura, data e critérios vêm do que a tela já recebeu ao
   * abrir o formulário (formulario_dados), que é o mesmo que o banco grava junto.
   * Devolve { chave, dados, nomeArq }.
   */
  async function preparar(P0) {
    const s = await BD.rpc('formulario_carregar', { p_id: P0.salvoId });
    if (!s) throw new Error('o formulário salvo não voltou do banco');
    const d = P0.d || {};
    const ctx = {
      form: String(P0.form || s.tipo || '').toUpperCase(),
      p: s.p && Object.keys(s.p).length ? s.p : { nome: s.nome, cpf: s.cpf },
      comp: s.comp || { membros: [] },
      f: s.f || {},
      ass: d.assinatura || {},
      hoje: d.hoje || '',
      cras: crasNome(),
      crit: d.criterios || []
    };
    // Na certidão, mãe e pai ficam separados no banco e o papel usa a filiação junta (igual ao ajudante)
    if (ctx.form === 'CERT') PsiDados.certFil(ctx.f);
    const chave = PsiDados.modeloChave(ctx.form, ctx.f);
    if (!chave) throw new Error('este formulário não tem modelo no modo rápido');
    const dados = PsiDados.dados(ctx);
    const nomeArq = String(ctx.p.nome || s.nome || '').trim().toUpperCase() + ' - ' + (PsiDados.nomes[chave] || chave) + ' - ' + carimbo();
    return { chave, dados, nomeArq };
  }

  /**
   * 07/12 (Irving: "ver de novo e imprimir pelo histórico não vai pelo modo selecionado"):
   * refaz um formulário JÁ SALVO no modo rápido, com a assinatura e a data guardadas nele
   * (formulario_reimprimir, sql/38), igual ao que o ajudante faz no modo normal.
   * Devolve { chave, dados, nomeArq } ou null quando este formulário não dá para o modo
   * rápido (importado da base antiga, sem assinatura guardada, ou tipo sem modelo): aí quem
   * chamou usa o modo normal.
   */
  async function prepararSalvo(id) {
    const s = await BD.rpc('formulario_reimprimir', { p_id: id });
    if (!s || !s.tipo) return null;
    const form = String(s.tipo || '').toUpperCase();
    if (!serve(form) || !s.ass || typeof s.ass !== 'object') return null;
    const ctx = {
      form: form,
      p: s.p && Object.keys(s.p).length ? s.p : { nome: s.nome, cpf: s.cpf },
      comp: s.comp || { membros: [] },
      f: s.f || {},
      ass: s.ass || {},
      hoje: s.hoje || '',
      cras: crasNome(),
      crit: s.criterios || []
    };
    if (ctx.form === 'CERT') PsiDados.certFil(ctx.f);
    const chave = PsiDados.modeloChave(ctx.form, ctx.f);
    if (!chave) return null;
    const dados = PsiDados.dados(ctx);
    const nomeArq = String(ctx.p.nome || s.nome || '').trim().toUpperCase() + ' - ' + (PsiDados.nomes[chave] || chave) + ' - ' + carimbo();
    return { chave, dados, nomeArq };
  }

  /** Baixa um arquivo (Blob) com o nome dado. Tira do nome os caracteres que o Windows não aceita. */
  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = String(nome).replace(/[\\/:*?"<>|]+/g, '-').trim();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // ---------- a janela com as folhas ----------
  /**
   * Mostra o formulário montado. r = o que preparar() devolveu.
   * normal = função que gera o mesmo formulário no modo normal (o botão "Gerar no modo normal").
   */
  function mostrar(r, titulo, normal) {
    const j = App.janela('', true);
    // 07/12 (Irving: "isso tá estranho"): o título ficava espremido em 5 linhas ao lado dos 4
    // botões. Agora o título ocupa a linha inteira e os botões vão embaixo dele.
    j.el.innerHTML = '<div class="verTopo"><h2 style="margin:0 0 8px">✔ ' + e(titulo || 'Formulário') + ' pronto <small class="sub">· modo rápido</small></h2>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="ok" id="rImp" disabled><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg> Imprimir</button>' +
      '<button type="button" class="sec" id="rSalvar" disabled title="Baixa o formulário em PDF, pronto, na pasta Downloads"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg> Salvar PDF</button>' +
      (normal ? '<button type="button" class="sec" id="rNormal" title="Gera de novo pelo Google (modo normal)">Gerar no modo normal</button>' : '') +
      '<button type="button" class="sec" id="rFechar">Fechar e seguir</button></div></div>' +
      '<p class="sub" id="rAviso" style="margin:6px 0 0">Montando as folhas…</p>' +
      '<iframe id="rF" title="Formulário" style="width:100%;height:72vh;border:1px solid var(--bd,#e3e6ec);border-radius:12px;margin-top:10px;background:#525659"></iframe>';
    const q = s => j.el.querySelector(s), f = q('#rF');
    q('#rFechar').onclick = j.fechar;
    if (normal) q('#rNormal').onclick = () => { j.fechar(); normal(); };
    q('#rImp').onclick = () => {
      try { f.contentWindow.focus(); f.contentWindow.print(); }
      catch (err) { App.aviso('Não consegui abrir a impressão. Tente de novo.', 'err'); }
    };
    // 07/12 (pedido do Irving): botão Salvar.
    // 08/12 (Irving: "não tem como deixar pronto pra baixar"): antes abria a janela de impressão
    // para a pessoa escolher "Salvar como PDF". Agora a página das folhas gera o PDF sozinha
    // (rapido/folhas.html, gerarPdf) e o arquivo cai direto em Downloads, já com o nome certo.
    // Se o gerador falhar (navegador muito antigo, sem internet na hora de carregar), cai no
    // jeito antigo, para a pessoa nunca ficar sem o arquivo.
    q('#rSalvar').onclick = async () => {
      const b = q('#rSalvar'), w = f.contentWindow, txt = b.innerHTML;
      b.disabled = true; q('#rImp').disabled = true;
      try {
        if (!w || typeof w.gerarPdf !== 'function') throw new Error('gerador indisponível');
        const blob = await w.gerarPdf((n, t) => {
          b.innerHTML = 'Gerando PDF… ' + (t > 1 ? n + '/' + t : '');
        });
        baixar(blob, r.nomeArq + '.pdf');
        App.aviso('PDF salvo em Downloads.', 'ok');
      } catch (err) {
        App.logErro('form-rapido:pdf', r.chave + ': ' + (err && err.message || err));
        App.aviso('Não consegui gerar o PDF direto. Na janela que abrir, em "Destino", escolha "Salvar como PDF".', 'err');
        setTimeout(() => {
          try { f.contentWindow.focus(); f.contentWindow.print(); }
          catch (e2) { App.aviso('Não consegui abrir a janela de salvar. Tente de novo.', 'err'); }
        }, 400);
      } finally {
        if (j.el.isConnected) { b.innerHTML = txt; b.disabled = false; q('#rImp').disabled = false; }
      }
    };
    f.onload = async () => {
      try {
        const w = f.contentWindow;
        if (!w || typeof w.montar !== 'function') throw new Error('a página das folhas não abriu');
        // o título vira o nome sugerido quando a pessoa escolhe "Salvar como PDF"
        w.document.title = r.nomeArq;
        const res = await w.montar(r.chave, r.dados);
        if (!j.el.isConnected) return; // fechou a janela no meio
        q('#rImp').disabled = false;
        q('#rSalvar').disabled = false;
        q('#rAviso').textContent = res.folhas + ' folha(s). Na impressão: margens "Nenhuma" e escala 100% (ou "Ajustar à largura").' +
          (res.avisos && res.avisos.length ? ' Atenção: ' + res.avisos.join(' · ') : '');
        if (res.avisos && res.avisos.length) App.logErro('form-rapido:avisos', r.chave + ': ' + res.avisos.join(' | '));
      } catch (err) {
        if (!j.el.isConnected) return;
        q('#rAviso').textContent = 'O modo rápido não conseguiu montar este formulário (' + (err && err.message || err) + ').' +
          (normal ? ' Use "Gerar no modo normal".' : '');
        App.logErro('form-rapido:montar', r.chave + ': ' + (err && err.message || err));
      }
    };
    f.src = 'rapido/folhas.html';
  }

  return { ligado, ligar, serve, usar, preparar, prepararSalvo, mostrar };
})();
