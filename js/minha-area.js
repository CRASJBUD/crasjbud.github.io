/* =====================================================================================
   minha-area.js — PARTE 6b: a "Minha área" (menu da conta → Minha área).
   É o rEu/euPrev/euAss do sistema antigo (Index.html antigo ~1902–1907, 1920–1921):
     • nome · login · perfil e o atalho "📊 Ver minha estatística do mês";
     • "Assinatura e senha": a função (cargo) e o registro que saem nos formulários.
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
        '<button type="button" class="sec sm" id="euEst">📊 Ver minha estatística do mês</button>' +
      '</div>' +
      '<div class="card">' +
        '<div class="row">' +
          '<div style="flex:1"><h2 style="margin:0">Assinatura e senha</h2>' +
            '<p class="sub" style="margin:4px 0 0">Assinatura nos formulários: <b id="euAssAtual">' + e(assinatura(u.nome, u.cargo, u.registro)) + '</b></p></div>' +
          '<button type="button" class="ghost" id="euEditar" title="Editar assinatura ou trocar senha">' + LAPIS + '<span>Editar</span></button>' +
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
          '<div class="card" style="box-shadow:none;border:1px solid var(--bd);margin-bottom:0">' +
            '<h3 style="margin-top:0">Trocar senha</h3>' +
            '<button type="button" class="sec" id="euSenha">Trocar a minha senha</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const q = s => el.querySelector(s);
    const prev = () => { q('#euP').textContent = 'Fica assim: ' + assinatura(u.nome, q('#euF').value, q('#euR').value); };
    q('#euEst').onclick = () => App.ir('estatistica');
    q('#euEditar').onclick = () => q('#euEd').classList.toggle('hide');
    q('#euF').addEventListener('input', prev);
    q('#euR').addEventListener('input', prev);
    q('#euSenha').onclick = () => Conta.trocarSenha();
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
