/* =====================================================================================
   conta.js — coisas da própria conta: trocar a senha (menu da conta) e a confirmação com
   a senha antes de mexer em senha ou dados de usuário.
   A troca vai direto para o Supabase (não depende do Google).
   05/12 (pedido do Irving): "Alterar senha ou qualquer informação pedir senha. Principalmente
   nas dos ADMS." Por isso:
     • Trocar a minha senha pede a SENHA ATUAL;
     • Minha área → salvar a assinatura pede a senha;
     • Usuários (Adm): salvar, criar conta e redefinir senha pedem a senha DO ADM.
   A senha é conferida pelo Supabase (BD.conferirSenha), não pela tela.
   ===================================================================================== */
const Conta = (() => {
  const e = s => App.esc(s);
  const login = () => ((App.ctx() || {}).usuario || {}).login || '';

  /** Pede a senha de quem está logado e confere no Supabase. Devolve true (confirmou) ou
   *  false (cancelou). Senha errada: avisa e deixa tentar de novo na mesma janela. */
  function pedirSenha(titulo, texto) {
    return new Promise(ok => {
      let feito = false;
      const j = App.janela('<h2>' + e(titulo || 'Confirme com a sua senha') + '</h2>' +
        '<p class="sub">' + e(texto || 'Para salvar, digite a SUA senha (a que você usa para entrar).') + '</p>' +
        '<label for="cfSenha">Sua senha</label><input id="cfSenha" type="password" autocomplete="current-password">' +
        '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button><button type="button" data-s>Confirmar</button></div>',
        false, true);   // fixa: o Esc e o clique fora não fecham (abre por cima de outra janela)
      const q = s => j.el.querySelector(s);
      const fim = v => { if (feito) return; feito = true; j.fechar(); ok(v); };
      q('[data-n]').onclick = () => fim(false);
      const vai = async () => {
        const b = q('[data-s]');
        b.disabled = true;
        try {
          await BD.conferirSenha(login(), q('#cfSenha').value);
          fim(true);
        } catch (x) {
          App.aviso(x.message || String(x), 'err');
          q('#cfSenha').select();
        } finally {
          if (b.isConnected) b.disabled = false;
        }
      };
      q('[data-s]').onclick = vai;
      q('#cfSenha').addEventListener('keydown', ev => { if (ev.key === 'Enter') vai(); });
      setTimeout(() => { const i = q('#cfSenha'); if (i) i.focus(); }, 50);
      // Se a janela for fechada pelo Esc ou clicando fora, conta como "cancelou".
      const obs = setInterval(() => { if (!j.el.isConnected) { clearInterval(obs); fim(false); } }, 400);
    });
  }

  function trocarSenha() {
    const j = App.janela(
      '<h2>Trocar a minha senha</h2>' +
      '<label for="cAtual">Senha atual</label><input id="cAtual" type="password" autocomplete="current-password">' +
      '<label for="cNova1">Senha nova</label><input id="cNova1" type="password" autocomplete="new-password">' +
      '<label for="cNova2">Repita a senha nova</label><input id="cNova2" type="password" autocomplete="new-password">' +
      '<div class="dica">Pelo menos 6 caracteres. As outras abas e computadores continuam abertos.</div>' +
      '<div class="row fim"><button type="button" class="sec" data-n>Cancelar</button><button type="button" data-s>Salvar</button></div>');
    const q = s => j.el.querySelector(s);
    q('[data-n]').onclick = j.fechar;
    q('[data-s]').onclick = async () => {
      const at = q('#cAtual').value, a = q('#cNova1').value, b = q('#cNova2').value;
      if (!at) return App.aviso('Digite a sua senha atual.', 'err');
      if (a.length < 6) return App.aviso('A senha precisa ter pelo menos 6 caracteres.', 'err');
      if (a !== b) return App.aviso('As duas senhas não são iguais.', 'err');
      q('[data-s]').disabled = true;
      // 07/12: a tela fica travada com "carregando" até o Supabase responder (antes dava para
      // clicar de novo ou fechar a janela no meio). Destrava no finally, dê certo ou errado.
      const solta = App.bloquear('Trocando a sua senha…');
      let ok;
      try {
        // Primeiro confere a senha atual; só então troca.
        ok = await App.tarefa(() => BD.conferirSenha(login(), at).then(() => BD.trocarSenha(a)).then(() => true), 'Senha trocada.');
      } finally { solta(); }
      if (q('[data-s]')) q('[data-s]').disabled = false;
      if (ok) j.fechar();
    };
  }
  return { trocarSenha, pedirSenha };
})();
