/* =====================================================================================
   minha-area.js — PARTE 6b: a "Minha área" (menu da conta → Minha área).
   É o rEu/euPrev/euAss do sistema antigo (Index.html antigo ~1902–1907, 1920–1921):
     • nome · login · perfil, Trocar a minha senha e "Consulta ↔ descrição" (07/12);
     • "Assinatura e senha": a função (cargo) e o registro que saem nos formulários;
     • "Como gerar os formulários": modo normal (Google) ou rápido (HTML), ver form-rapido.js.
   A senha usa a janela que já existe (Conta.trocarSenha): não há outro caminho de senha.
   Os formulários leem a assinatura do banco na hora de gerar, então o próximo formulário já
   sai com a assinatura nova, sem recarregar a página. Mesmo assim o contexto da tela
   (App.ctx().usuario) é atualizado, para o resto da tela mostrar o valor novo.
   ===================================================================================== */
const MinhaArea = (() => {
  const e = App.esc;
  const PERF_TXT = { OFICIAL: 'Oficial administrativo', PSICOSSOCIAL: 'Psicossocial', GERAL: 'Geral (recepção + administrativo + psicossocial)' };
  const LAPIS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

  /** "Nome - Função - Registro" (só o que estiver preenchido), como no antigo. Pura. */
  function assinatura(nome, cargo, registro) {
    return [nome, cargo, registro].map(x => String(x || '').trim()).filter(Boolean).join(' - ');
  }

  function abrir(el, ctx) {
    const u = (ctx && ctx.usuario) || {};
    el.innerHTML =
      '<div class="card"><h2>Minha área</h2>' +
        '<p class="sub">' + e(u.nome) + ' · ' + e(u.login) + ' · ' + e(PERF_TXT[u.perfil] || u.perfil) + '</p>' +
        // 07/12 (Irving): Trocar senha e "Consulta ↔ descrição" saíram do menu da conta e vieram para cá.
        // A estatística, os comunicados e as sugestões ficam na faixa do alto (app.js, MINHA).
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="sec sm" id="euSenhaR">Trocar a minha senha</button>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="row">' +
          '<div style="flex:1"><h2 style="margin:0">Assinatura</h2>' +
            '<p class="sub" style="margin:4px 0 0">Assinatura nos formulários: <b id="euAssAtual">' + e(assinatura(u.nome, u.cargo, u.registro)) + '</b></p></div>' +
          '<button type="button" class="ghost" id="euEditar" title="Editar a assinatura dos formulários">' + LAPIS + '<span>Editar</span></button>' +
        '</div>' +
        '<div id="euEd" class="hide" style="margin-top:12px">' +
          '<div class="card" style="box-shadow:none;border:1px solid var(--bd)">' +
            '<h3 style="margin-top:0">Assinatura dos formulários</h3>' +
            '<div class="g2">' +
              '<div><label for="euF">Função</label><input id="euF" value="' + e(u.cargo || '') + '" maxlength="120"></div>' +
              '<div><label for="euR">Registro (CRESS, CRP…)</label><input id="euR" value="' + e(u.registro || '') + '" maxlength="60"></div>' +
            '</div>' +
            '<p class="sub" id="euP"></p>' +
            '<button type="button" id="euSalvar">Salvar assinatura</button>' +
          '</div>' +
          // 08/12 (Irving: "trocar senha tem em 2 lugares"): ficou só o botão do alto.
        '</div>' +
      '</div>' +
      // 08/12 (Irving: "colocar seletor igual para consulta = obs"): o "Consulta ↔ descrição"
      // virou um seletor do mesmo jeito do "Como gerar os formulários" (antes era um botão).
      (typeof Topo !== 'undefined' && Topo.toggleElo ? '<div class="card"><h2 style="margin:0">Formulário de Consulta e descrição do atendimento</h2>' +
        '<p class="sub" style="margin:4px 0 8px">Quando você abre o Formulário de Consulta de dentro de um atendimento, o campo <b>Observação</b> do formulário ' +
          'pode andar junto com a <b>descrição</b> do atendimento. Vale para você, em qualquer computador.</p>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:normal"><input type="radio" name="euElo" value="sim" style="width:auto;margin-top:3px"' + (Topo.eloLigado() ? ' checked' : '') + '>' +
          '<span><b>Ligadas</b> (padrão) · a Observação já abre com o que está na descrição, e o que você escreve nela vai sozinho para a descrição. ' +
          'Você escreve uma vez só e os dois ficam iguais.</span></label>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:normal;margin-top:6px"><input type="radio" name="euElo" value="nao" style="width:auto;margin-top:3px"' + (Topo.eloLigado() ? '' : ' checked') + '>' +
          '<span><b>Separadas</b> · a Observação abre vazia e não mexe na descrição. Use quando o que vai impresso no formulário ' +
          'precisa ser diferente do que fica registrado no atendimento (como era no sistema antigo).</span></label>' +
        '<p class="sub" style="margin:8px 0 0">ℹ A troca vale para os próximos formulários. O que já foi escrito não muda.</p>' +
      '</div>' : '') +
      // Modo de gerar os formulários (07/12/2026): ver js/form-rapido.js
      (typeof FormRapido !== 'undefined' ? '<div class="card"><h2 style="margin:0">Como gerar os formulários</h2>' +
        '<p class="sub" style="margin:4px 0 8px">Vale para você, em qualquer computador.</p>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:normal"><input type="radio" name="euModo" value="normal" style="width:auto;margin-top:3px"' + (FormRapido.ligado() ? '' : ' checked') + '>' +
          '<span><b>Normal</b> · pelo Google, igual ao modelo oficial (pode demorar um pouco).</span></label>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:normal;margin-top:6px"><input type="radio" name="euModo" value="rapido" style="width:auto;margin-top:3px"' + (FormRapido.ligado() ? ' checked' : '') + '>' +
          '<span><b>Rápido</b> · montado aqui mesmo, sai na hora, sem esperar o Google.</span></label>' +
        '<p class="sub" style="margin:8px 0 0">⚠ Gerar no modo rápido pode ter algumas diferenças do modo normal. Se algum formulário sair estranho, use o botão "Gerar no modo normal" que aparece junto dele.</p>' +
      '</div>' : '');

    const q = s => el.querySelector(s);
    const prev = () => { q('#euP').textContent = 'Fica assim: ' + assinatura(u.nome, q('#euF').value, q('#euR').value); };
    q('#euSenhaR').onclick = () => Conta.trocarSenha();
    el.querySelectorAll('input[name="euElo"]').forEach(r => {
      r.onchange = () => { if ((r.value === 'sim') !== Topo.eloLigado()) Topo.toggleElo(); };
    });
    q('#euEditar').onclick = () => q('#euEd').classList.toggle('hide');
    q('#euF').addEventListener('input', prev);
    q('#euR').addEventListener('input', prev);
    el.querySelectorAll('input[name="euModo"]').forEach(r => {
      r.onchange = async () => {
        const rap = r.value === 'rapido';
        if (!(await FormRapido.ligar(rap))) {
          // não gravou: volta a marcação para o que está valendo
          el.querySelector('input[name="euModo"][value="' + (FormRapido.ligado() ? 'rapido' : 'normal') + '"]').checked = true;
          return App.aviso('Não consegui guardar a escolha. Tente de novo.', 'err');
        }
        App.aviso(rap ? 'Pronto: os seus formulários vão sair no modo rápido.' : 'Pronto: os seus formulários vão sair no modo normal.', 'ok');
      };
    });
    q('#euSalvar').onclick = async () => {
      const b = q('#euSalvar');
      // 05/12: mudar os próprios dados pede a senha (ver conta.js).
      if (!(await Conta.pedirSenha('Confirme com a sua senha', 'Para salvar a sua assinatura, digite a sua senha.'))) return;
      b.disabled = true;
      try {
        const r = await App.tarefa(() => BD.rpc('eu_assinatura', { p_cargo: q('#euF').value, p_registro: q('#euR').value }));
        if (!r) return;
        App.aviso(r.mensagem || 'Assinatura salva.', 'ok');
        // O banco devolve o valor já limpo (espaços repetidos tirados): a tela fica igual a ele.
        u.cargo = r.cargo || '';
        u.registro = r.registro || '';
        q('#euF').value = u.cargo;
        q('#euR').value = u.registro;
        q('#euAssAtual').textContent = assinatura(u.nome, u.cargo, u.registro);
        prev();
      } finally {
        if (b.isConnected) b.disabled = false;
      }
    };
    prev();
  }

  // Fora da barra de abas: abre pelo menu da conta (topo.js, #bMenuEu).
  App.registrar({ id: 'minha', titulo: 'Minha área', pode: () => true, abrir: abrir, menu: false });

  return { assinatura, abrir };
})();
