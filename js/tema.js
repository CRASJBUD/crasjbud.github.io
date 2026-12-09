/* =====================================================================================
   tema.js — os temas (igual ao de hoje) e a barrinha de escolha do menu da conta.
   As classes ficam em css/temas.css (html.dark, html.t-noite, html.t-dracula, html.t-latte, html.t-descanso);
   o "claro" é o padrão (sem classe). Aqui o tema é guardado por uma CHAVE
   (claro/latte/descanso/escuro/noite/dracula) e mapeado para a classe na hora de aplicar.
   A chave fica no localStorage 'cras_tema' (o index.html aplica antes de desenhar a tela)
   e também nas preferências do usuário (BD.rpc('minhas_preferencias')).
   ===================================================================================== */
const Tema = (() => {
  // [chave, rótulo] — a chave é o que vai para o banco e para o localStorage.
  // 07/12: o Escuro foi refeito (sem inverter a página) e entrou o Noite (Catppuccin Mocha).
  // Ordem: os claros, depois os escuros.
  // 07/12 (noite): Sépia e Rosé saíram; entraram Latte (Catppuccin claro) e Dracula (escuro).
  const TEMAS = [['claro', 'Claro'], ['latte', 'Latte'], ['descanso', 'Descanso'], ['escuro', 'Escuro'], ['noite', 'Noite'], ['dracula', 'Dracula']];
  // Cor do contorno de cada botão da barrinha.
  const COR = { claro: '#4f8fe6', escuro: '#57606a', latte: '#8839ef', descanso: '#5b8668', noite: '#8a6fe0', dracula: '#ff79c6' };
  // Chave → classe do <html>.
  const CLASSE = { claro: '', escuro: 'dark', latte: 't-latte', descanso: 't-descanso', noite: 't-noite', dracula: 't-dracula' };
  // De classe → chave (aceita valores antigos, por segurança).
  const DE_CLASSE = { dark: 'escuro', 't-latte': 'latte', 't-descanso': 'descanso', 't-noite': 'noite', 't-dracula': 'dracula' };
  // Temas que saíram: quem tinha escolhido cai no mais parecido (os dois eram claros e quentes).
  const ANTIGOS = { sepia: 'latte', rose: 'latte', 't-sepia': 'latte', 't-rose': 'latte' };

  function normaliza(k) { return CLASSE[k] !== undefined ? k : (DE_CLASSE[k] || ANTIGOS[k] || 'claro'); }
  function atual() { try { return normaliza(localStorage.getItem('cras_tema') || 'claro'); } catch (e) { return 'claro'; } }

  // Aplica a chave: troca a classe do <html> e guarda no localStorage. Devolve a chave normalizada.
  function aplica(k) {
    k = normaliza(k);
    // Tira só as classes de tema (outras classes do <html>, se existirem, ficam) e põe a nova.
    const h = document.documentElement.classList;
    Object.keys(DE_CLASSE).concat(['t-sepia', 't-rose']).forEach(c => h.remove(c));
    if (CLASSE[k]) h.add(CLASSE[k]);
    try { localStorage.setItem('cras_tema', k); } catch (e) { }
    return k;
  }

  // Aplica e grava nas preferências. Se o banco falhar, fica só neste navegador (não é grave).
  async function escolhe(k) {
    k = aplica(k);
    try { await BD.rpc('minhas_preferencias', { p: { tema: k } }); } catch (e) { }
    return k;
  }

  // A barrinha de botões: sem fundo; o contorno de cada um é a cor do tema; o escolhido fica grosso.
  function btnHtml() {
    const cur = atual();
    return '<div class="temaRot">Tema</div><div class="temaBar">' +
      TEMAS.map(x => '<button type="button" class="' + (x[0] === cur ? 'on' : '') + '" style="--tc:' + COR[x[0]] + '" data-tema="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
  }

  return { TEMAS, atual, aplica, escolhe, btnHtml };
})();
