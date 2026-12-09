# Gerador de formulários (versão para outras unidades)

## 09/12/2026 · 3ª entrega: configurações na conta
- O **Salvar** de ⚙ Configurações grava neste navegador **e na conta do usuário** (aba nova **Configuracoes** da planilha, criada sozinha). Vai tudo: nome do CRAS, endereço, CEP, telefone, e-mail, logo, quem assina e critérios.
- Ao **entrar em outra máquina**, as configurações já vêm carregadas.
- A abertura continua **sem espera**: vale o que está no navegador. Se a conta tiver uma versão salva em outra máquina, a conferência por trás troca a deste navegador (vale a partir do próximo formulário).
- Sem internet na hora de salvar: fica só no navegador e aparece o aviso para salvar de novo depois.
- **O Apps Script mudou** (`apps-script/Acesso.gs`): ações novas `salvarConfig`, e `entrar`/`conferir` passaram a devolver as configurações. Para atualizar sem trocar o endereço /exec:
  1. Cole o `Acesso.gs` novo inteiro no editor do Apps Script e salve.
  2. **Implantar → Gerenciar implantações** → lápis (editar) → Versão: **Nova versão** → **Implantar**.
  3. O endereço /exec continua o mesmo; o `js/config.js` não muda.
- Versão `2026-12-09.6`.

## 09/12/2026 · 2ª entrega
- **Duas logos no cabeçalho:** a da Prefeitura (fixa) e, ao lado, a da unidade, enviada em ⚙ Configurações e salva no navegador. Sem a logo da unidade, o espaço dela fica em branco. As duas cabem no mesmo lugar do logo do modelo (a da Prefeitura fica um pouco menor), então nenhum formulário mudou de folha.
- **Lista suspensa no topo** para navegar entre os formulários.
- Linha de dica no formulário e na escolha: perguntar como funciona o Colar do DATAPREV.
- **Guia rápido do Colar do DATAPREV** (`guia-dataprev.html`, com os prints tarjados): aberto pela dica, pelo "Como usar?" da caixa de colar e pelo Sobre. Explica que colar o quadro da família de novo não muda a data nem a renda da última atualização, e que no cadastro novo a renda já vai para a renda per capita atual.
- Versão `2026-12-09.5` (troque também no GitHub: o `sw.js` mudou de versão, então quem já abriu recebe a atualização sozinho).


Site estático (só HTML, CSS e JS) com os 18 modelos de formulário do sistema de atendimento, para preencher à mão, com as mesmas regras e o **📋 Colar do DATAPREV**. Não tem Supabase, planilha de atendimento nem SQL. Os dados das pessoas atendidas **não são salvos**: ficam na memória da página e somem ao sair do formulário ou fechar.

## O que tem
- **Formulários:** Consulta, Consulta Unipessoal, DSF Cesta e Fralda, Certidão (nascimento e casamento, matrícula ou termo), Comparecimento, RG, DMAE, Pró-Pão, Cancelamento DMAE, Exclusão de família e de pessoa, Desligamento, Transferência e Formulário de Campo.
- **Mesmas regras do sistema:** máscaras de CPF, data, telefone e dinheiro; campos que aparecem conforme a escolha; renda familiar e per capita calculadas; quebras de folha (certidão com a folha 2 em branco, recibo do DSF na folha 3 etc.).
- **Folha em branco:** o modelo vazio, para preencher à caneta.
- **Imprimir** e **Salvar PDF** (o PDF sai pronto, sem a janela de impressão).
- **Lista suspensa no topo** ("Ir para o formulário…") para trocar de formulário a qualquer momento. Cada formulário começa do zero (pergunta antes, se tiver algo digitado).
- **⚙ Configurações** (salvas no navegador e, com login, na conta de quem usa): nome do CRAS, endereço, CEP, telefone, e-mail, **logo da unidade**, quem assina e os critérios de renda do DSF. O que não for preenchido sai **em branco**. O **logo da Prefeitura** fica sempre, ao lado da logo da unidade. No primeiro login, nome, cargo e unidade do cadastro já entram aqui.
- **Sem internet:** depois de aberto uma vez pelo GitHub Pages, abre sem internet.
- **Acesso:** cadastro com nome, unidade, cargo, **quem indicou (obrigatório)**, usuário e senha, e aceite dos termos. O cadastro cai numa planilha sua como **PENDENTE**; você troca para **APROVADO**. Ao abrir, a página entra na hora com o passe guardado (30 dias), sem esperar a planilha; a conferência roda por trás, e quem foi **BLOQUEADO** cai na tela de entrar na próxima vez que abrir.
- **Sobre** e **termos de uso**.

Nada do Jardim Brasília ficou nos arquivos: nome, endereço, CEP, telefone e e-mail viraram espaços que cada unidade preenche. O logo da Prefeitura continua, e cada unidade põe a sua ao lado.

## Instalação, passo a passo

### 1. A planilha do acesso (uns 10 minutos)
1. No Google Drive, crie uma planilha nova (ex.: "Gerador - acessos").
2. **Extensões → Apps Script**. Apague o que estiver lá e cole o arquivo inteiro `apps-script/Acesso.gs`. Salve.
3. **Implantar → Nova implantação** → engrenagem → **App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
4. Autorize (o Google vai avisar que o app não é verificado: **Avançado → Acessar**). Copie o endereço que termina em **/exec**.
5. As abas **Usuarios** e **Configuracoes** são criadas sozinhas (no primeiro cadastro e no primeiro Salvar das configurações). A Configuracoes guarda o texto em partes (uma célula do Google aceita até 50 mil caracteres e a logo pode passar disso): não edite essa aba à mão.
   A aba **Usuarios** é criada sozinha no primeiro cadastro. Para aprovar alguém, troque a coluna **Situação** para **APROVADO**. Para tirar, **BLOQUEADO**. A cada cadastro novo chega um e-mail para você (dá para desligar em `ACS.AVISAR_POR_EMAIL`).
   - Esqueceu a senha: no editor, abra `acsTrocarSenha`, troque usuário e senha nova e clique em Executar.

### 2. O site no GitHub Pages
1. Crie um repositório novo no GitHub (pode ser público; não tem dado de ninguém).
2. Envie **o conteúdo** da pasta `gerador-formularios/` (o `index.html` fica na raiz). A pasta `apps-script/` pode ir junto ou ficar de fora.
3. Antes de enviar, abra `js/config.js` e cole o endereço /exec em `ACESSO_URL`. Se quiser, coloque um contato em `CONTATO` (aparece em Sobre e no "esqueceu a senha").
4. No repositório: **Settings → Pages → Branch: main / (root) → Save**. Em 1 ou 2 minutos sai o endereço `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.
5. Mande esse endereço para a outra unidade.

Sem `ACESSO_URL` (vazio), o gerador funciona sem login: só pede o aceite dos termos uma vez.

### Quando mudar alguma coisa
- Mudou arquivo: troque `VERSAO` em `sw.js` (senão o navegador continua com a cópia guardada até a próxima atualização em segundo plano) e em `js/config.js`.
- Mudou o texto dos termos (em `js/app.js`, `TERMOS`): aumente `TERMOS_VERSAO` em `js/config.js`. Quem já tem cadastro aceita de novo ao abrir.

## Avisos importantes
- **A página do GitHub é pública.** O login controla quem usa e registra o aceite e a indicação, mas os arquivos (os modelos da Prefeitura) podem ser baixados por quem souber o endereço. Por isso nada sigiloso fica aqui.
- O **logo da Prefeitura** continua em todos os formulários e o **brasão da República** continua no Termo de Declaração do Cadastro Único (faz parte do modelo federal). A cidade **Uberlândia** continua nos textos dos modelos (é o modelo oficial do município).
- Os **critérios de renda** do DSF ("benefícios aos quais atende") começam vazios: os valores do sistema original ficam no banco e não vieram. Cada unidade cadastra os seus em Configurações.

## O que decidi sozinho
- "Data do formulário" no alto de cada formulário (começa com hoje), para dar para preencher um formulário de outro dia.
- Na Consulta Unipessoal, uma caixa "Averiguação" mostra a tabela de outros moradores (no sistema isso vinha da planilha).
- O nome digitado vai sozinho para a 1ª linha da composição familiar (o RF), enquanto ninguém mexer nela.
- Nas exclusões (família e pessoa) o nome não é exigido, porque o papel não usa.

## O que foi testado (Chrome, no computador do Claude)
- Os 15 formulários do menu e as 4 certidões (nascimento/casamento, matrícula/termo) gerados com a unidade de teste: mesmo número de folhas do sistema, sem nenhum texto do Jardim Brasília, nome e endereço da unidade nos cabeçalhos.
- Lista suspensa do topo trocando de formulário; logo da Prefeitura nos cabeçalhos e no PDF.
- Folha em branco, Salvar PDF, Colar do DATAPREV (linha da pessoa e quadro Dados da família).
- Acesso com o Apps Script simulado: cadastro sem indicação recusado, cadastro pendente, senha errada, aprovado entra, reabrir entra direto, bloqueado cai no login na abertura seguinte.
- Sem internet (depois de aberto uma vez) e abrindo o `index.html` direto com dois cliques.

## O que NÃO foi testado
- O Apps Script de verdade no Google (só simulado) e o e-mail de aviso.
- Publicação real no GitHub Pages.
- Firefox, Edge e impressão em papel.
