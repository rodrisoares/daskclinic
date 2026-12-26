# DaskClinic · documentação técnica do frontend

> Atualizada em 22/12/2026. Cobre a pasta `frontend/`. Esta doc cresce junto com o código: cada mudança no front atualiza a seção da área que mudou.

## 1. Visão geral

O front da DaskClinic é uma aplicação React, servida pelo Vite. Hoje ele tem a moldura das telas (menu lateral, barra do topo e a versão de celular) para os 5 perfis, os temas claro e escuro, os componentes comuns (tabela, campos, janelas, avisos e estados), as rotas, a CSP e os outros cabeçalhos de segurança, e a checagem e os testes prontos. A raiz (`/`) é o site de vendas. As telas de entrada estão prontas e falam com a API: login, código do 2FA, senha esquecida, redefinida e temporária, 2FA obrigatório da equipe e escolha da clínica. Por dentro, estão prontos o Início, os avisos, o Meu perfil, Usuários, Meu plano, a titularidade, as Configurações (Dados da clínica, Horários e feriados, Serviços, Parâmetros e avisos) e, na plataforma, clínicas, preços, documentos e o acesso de suporte. As outras telas mostram "Esta tela está em construção.".

## 2. Tecnologias

| Peça | Versão | Observação |
|---|---|---|
| Node.js | 22.22.2 ou mais novo | campo `engines` do `package.json` |
| React | 19 | |
| Vite | 8 | com `@vitejs/plugin-react` 6 |
| TypeScript | 6.0 | o 7 ainda não funciona com o typescript-eslint |
| Tailwind CSS | 4 | pelo plugin `@tailwindcss/vite`, sem PostCSS |
| shadcn/ui | 4 | estilo `base-nova`, com componentes feitos sobre o **Base UI** (`@base-ui/react`), como no DaskFinances |
| `cn` | 0.5 | junta classes e resolve conflitos do Tailwind; pacote oficial do shadcn, no lugar de `clsx` + `tailwind-merge` |
| React Router | 8 | rotas (`react-router`) |
| @fontsource/sora e @fontsource/roboto | 5 | arquivos das fontes, servidos pelo próprio front |
| React Hook Form + Zod | 7 + 4 | formulários e regras dos campos, ligados pelo `@hookform/resolvers` 7 |
| axios + TanStack Query | 1 + 5 | pedidos à API e os dados em cache |
| lucide-react | 1 | ícones |
| Vitest + Testing Library + jsdom | 5 + 16 + 31 | testes unitários |
| MSW | 3 | a API de mentira dos testes. No 3, a opção de pedido sem resposta é `onUnhandledFrame` |
| ESLint + typescript-eslint | 10 + 8 | com React Hooks e React Refresh |
| Prettier | 3 | aspas simples e vírgula no fim, como no backend |

## 3. Estrutura de pastas

```
frontend/
├── .env.example             # modelo do .env, que é opcional (VITE_API_URL)
├── config/
│   └── security-headers.ts  # a CSP e os cabeçalhos da página
├── index.html               # lang pt-BR, título e favicon
├── public/
│   ├── favicon.svg          # o "D" branco no quadrado azul #1976D2, como no menu das telas
│   └── theme-init.js        # aplica o tema guardado antes de a página aparecer
├── src/
│   ├── main.tsx             # monta o React no #root
│   ├── App.tsx              # providers: CSP do Base UI, tema, sessão, dados da API e avisos
│   ├── routes.tsx           # as rotas
│   ├── index.css            # Tailwind, shadcn e os raios
│   ├── styles/              # theme-colors.css (cores dos dois temas), site-colors.css (as do site) e fonts.css
│   ├── components/          # ícone, marca e avatar
│   │   ├── layout/          # a moldura: menu, barra do topo, celular e painéis
│   │   ├── ui/              # botão, janela, confirmação, avisos, etiquetas e estados
│   │   ├── errors/          # o aviso de tela quebrada, na moldura e na página inteira
│   │   ├── form/            # o formulário e os campos
│   │   ├── entry/           # a moldura e as peças das telas de entrada, com o captcha
│   │   ├── notifications/   # as peças do sino e da central de avisos
│   │   ├── patients/        # as janelas do cadastro de pacientes, a busca com sugestões e as etiquetas
│   │   ├── settings/        # a base das telas de Configurações e a barra de salvar
│   │   ├── subscription/    # o quadro da assinatura, a faixa e os botões com cadeado
│   │   ├── two-factor/      # as etapas e os códigos de recuperação do 2FA
│   │   └── data-table/      # a tabela, os cartões e a ordenação
│   ├── pages/               # site/ (o site de vendas), entry/ (as telas de entrada), legal/ (os textos públicos), notifications/ (a central), profile/ (o Meu perfil), team/ (Usuários), ownership/ (a titularidade), onboarding/ (o passo a passo inicial), plan/ (Meu plano), home/ (o Início), settings/ (as Configurações), services/ (os serviços), platform/ (clínicas, preços e documentos) e a tela em construção
│   ├── hooks/               # largura da tela, painel aberto, confirmação e aviso curto
│   ├── lib/
│   │   ├── account/         # a conta: pedidos, tema, menu recolhido e textos dos aparelhos
│   │   ├── api/             # o cliente da API, os erros dela e o cache
│   │   ├── clinic-settings/ # as Configurações: pedidos, cor, nome no link, horários e o que muda
│   │   ├── professionals/   # quem atende: pedidos, textos, grade e o que muda
│   │   ├── services/        # os serviços: pedidos, textos, protocolo e o que muda
│   │   ├── errors/          # o envio dos erros do front à API
│   │   ├── format/          # dinheiro, data, máscaras, CPF e CNPJ
│   │   ├── forms/           # as regras dos campos, o useZodForm() e o setFormApiError()
│   │   ├── images/          # confere e reduz as imagens antes do envio, e o endereço das fotos
│   │   ├── legal/           # os documentos: nomes, endereços, datas e pedidos
│   │   ├── navigation/      # o menu de cada perfil e as seções do Meu perfil
│   │   ├── notifications/   # os avisos: pedidos, datas, tipos, ações e tempo real
│   │   ├── onboarding/      # o passo a passo inicial: pedidos, rascunhos, erros por linha e vagas
│   │   ├── patients/        # os pacientes: pedidos, textos, filtros, regras do cadastro e o que muda
│   │   ├── platform/        # o painel: pedidos, textos, filtros e dias no horário de Brasília
│   │   ├── plan/            # os preços por quantidade de vagas e ciclo, e as vagas de uma equipe
│   │   ├── session/         # a sessão da API: quem está usando e em qual clínica
│   │   ├── subscription/    # a assinatura: pedidos, textos do quadro, datas e a conta das vagas
│   │   ├── team/            # a equipe: pedidos, quem pode o quê e as contas das vagas
│   │   ├── theme/           # o tema
│   │   ├── storage.ts       # localStorage que não derruba a tela
│   │   └── utils.ts         # cn()
│   ├── dev/                 # página de componentes, só em desenvolvimento
│   └── test/                # setup, largura da janela, renderApp(), sessions.ts (uma sessão por papel) e msw/ (a API dos testes)
├── components.json          # configuração do shadcn
├── eslint.config.js
├── vite.config.ts           # plugins, alias @/, porta 5173 e cabeçalhos
├── vitest.config.ts         # jsdom, setup e cobertura
├── tsconfig.json            # referências e o alias @/ (o shadcn lê daqui)
├── tsconfig.app.json        # código de src/
└── tsconfig.node.json       # vite.config.ts, vitest.config.ts e config/
```

- **Alias:** `@/` aponta para `src/`, no Vite, no TypeScript e no `components.json`.
- **Componentes do shadcn:** entram com `npx shadcn@latest add <nome>` e vão para `src/components/ui/`.

### Temas e fontes

- **Cores:** `src/styles/theme-colors.css`, com as variáveis da seção 8 da especificação em `:root` (claro) e `.dark` (escuro). Cada uma vira classe do Tailwind, como `bg-surface-nav`. As variáveis do shadcn, no `index.css`, apontam para elas.
- **Tema:** claro por padrão, e guardado na conta.
  - Dentro do sistema vale sempre o da conta: o `useFollowAccountTheme()`, na moldura, o aplica. O último também fica no aparelho, em `daskclinic:theme`, para as telas de entrada e para o `theme-init.js`, que o põe antes da primeira pintura.
  - O botão do topo e a seção Tema usam o `useAccountTheme()`: muda na hora e grava. Se a API recusar, volta e avisa.
- **Fontes:** Sora nos títulos e Roboto no texto, declaradas em `src/styles/fonts.css`. Nada vem de fora. O `main.tsx` pede os pesos dos títulos e dos botões já na abertura: trocados depois, eles mudariam a tela de lugar.
- **Raios:** fixos no `index.css`: sm 6, md 8, lg 10, xl 12, 2xl 14, 3xl 20 e 4xl 24 px.

### Moldura das telas

| Largura | O que aparece |
|---|---|
| até 767 px | título no topo e barra de baixo com até 5 itens; o resto fica em "Mais" |
| 768 a 1023 px | menu lateral, que começa recolhido |
| 1024 px ou mais | menu lateral aberto |

- **Menu de cada perfil:** `src/lib/navigation/profile-menus.ts`. Um item novo entra ali e aparece no computador e no celular.
- **Rotas:** `/app/...` para a clínica e `/plataforma/...` para a plataforma, para não colidirem com o endereço público `/nome-da-clinica`. Quem abre a área errada volta para o seu início. Uma tela nova entra em `src/routes.tsx`, na lista de telas da área dela.
- **Menu recolhido:** a escolha fica na conta (`sidebarCollapsed`). Sem ela, vale a largura. Se a API recusar, volta e avisa. Só o botão muda o menu: trocar de tela não o abre nem o recolhe. Numa janela baixa, a lista rola até a tela atual.
- **Painéis** (sino, conta, clínica, ajuda e "Mais"): usam o `usePanelOpen()`, que deixa só um aberto por vez e os fecha quando a tela muda.
- **Trocar de clínica:** só para quem tem mais de uma. No computador, na barra do topo; no celular, na lista do avatar. O `useClinicSwitch()` vai ao Início antes de trocar, para uma janela preenchida perguntar primeiro.
- **Rolagem:** o `useScreenTop()` abre cada tela nova no topo. No Voltar, quem repõe o ponto é o navegador; trocar a aba ou o filtro não mexe na rolagem.

### Site de vendas

Fica em `src/pages/site/` e abre em `/`, fora do `SessionGate`: aparece na hora, também com a API fora.

- **Arquivo à parte:** o `SiteRoute` carrega a página com `lazy()`, então ela não pesa em quem abre só o sistema.
- **Sempre claro:** o `SiteRoute` usa o `holdLight()` do `useTheme()`, que prende o claro sem mudar a escolha guardada. O `theme-init.js` faz o mesmo antes da primeira pintura.
- **Quem está conectado:** o `useSiteAccess()` troca "Entrar" e o teste grátis por "Ir para o sistema". Sem resposta da API, vale a marca `dc_signed_in`. Botão novo do site: `TrialLink` e `EnterLink`.
- **Preços:** o `useSitePrices()` lê o `GET /prices`. Depois de uma falha, busca de novo a cada 10 segundos, e a tela mostra "Os preços aparecem aqui em instantes.". Uma resposta sem os valores conta como falha. Quando os preços chegam e a sessão tinha falhado, ela é lida de novo.
- **Lugar guardado:** carregando, pronto e com falha têm a mesma altura (`Value`, em `price-panel.tsx`).
- **Simulador:** as contas da equipe estão em `lib/plan/team-seats.ts`, e o botão leva ao `/cadastro?vagas=N`. O cadastro aceita de 1 a 999 e, ao voltar para corrigir, mantém o que foi digitado.
- **Rolagem:** o `useSiteScroll()` abre na seção do endereço (`/#precos`), volta ao mesmo ponto no Voltar e deixa a tela seguinte no alto.
- **Miniaturas:** `miniatures/`, uma por funcionalidade, com a versão de computador a partir de 768 px e a de celular abaixo. São desenho: um `role="img"` com a descrição, sem nada clicável dentro.
- **Larguras:** menu num botão até 1024 px, e texto e imagem lado a lado a partir de 1280 px.

### Entrada e sessão

| Endereço | Tela |
|---|---|
| `/entrar` | o login e o aviso de bloqueio |
| `/cadastro` | o cadastro da clínica, com as vagas e o preço nos três ciclos |
| `/confirmar-email` | o código do cadastro. Sem um cadastro nesta aba, volta ao `/cadastro` |
| `/confirmar-email#token=...` | o link do e-mail, que pede a senha do cadastro |
| `/verificacao` | o código do 2FA. O vale fica no estado da navegação; sem ele, volta ao login |
| `/esqueci-a-senha` e `/redefinir-senha#token=...` | pedir o link e criar a senha nova. Abrem sem esperar a sessão |
| `/nao-fui-eu#token=...` | o link dos e-mails de aparelho novo e de troca do e-mail de acesso. Só o botão age, porque um antivírus também abre os links |
| `/convite#token=...` | o convite da clínica: criar a conta, ou entrar com a que já existe. Abre sem esperar a sessão. O de titular aceita também o Contrato |
| `/confirmar-novo-email#token=...` | a troca de e-mail feita pelo suporte: um clique em "Confirmar", sem senha |
| `/trocar-senha` | a senha temporária, e o aviso de que ela venceu |
| `/configurar-verificacao` | o 2FA obrigatório: da equipe da plataforma, ou exigido pela clínica. Quem reabriu a página digita a senha antes do QR code |
| `/escolher-clinica` | para quem tem mais de uma |
| `/passo-a-passo` | os 7 passos da clínica nova, só para quem é titular. O passo fica no endereço (`?passo=3`). Pronta, em somente leitura ou no suporte, vai ao Início |
| `/aceitar-termos` | "Os termos mudaram" e o primeiro aceite, um documento por vez |
| `/termos-de-uso`, `/politica-de-privacidade` e `/contrato-de-tratamento-de-dados` | os textos em vigor, abertos a todos, sem esperar a sessão |

- **`useSession()`** (`lib/session/`) traz o `status`, a sessão da API, a pessoa, a clínica e o `destination`: o passo que falta, a tela de antes ou o Início. As telas de entrada e um endereço que não existe só mandam para ele. Nas telas de dentro, `usePerson()`.
- **A conta mudou aqui:** `refreshed(sessão)`, quando a API devolve a sessão inteira (nome, e-mail), que avisa as outras abas; `patchUser({ ... })`, para uma preferência já gravada.
- **Cadastro:** o comprovante fica no `sessionStorage`, então o F5 continua na confirmação só naquela aba. O que foi digitado fica na memória (`signup-memory.ts`), sem a senha nem o aceite, para o "Corrija aqui".
  - Os preços vêm da API, e as contas dos ciclos estão em `lib/plan/plan-prices.ts`. Com a API fora, o quadro some, sem aviso, e a tela tenta de novo a cada 10 segundos. O erro só aparece depois do clique no botão, como no login. No carregando, o quadro já tem a altura final, para o que está embaixo não fugir do toque.
  - O painel azul (`SignupPromo`) tem as próprias cores (`--promo-*`), iguais nos dois temas. Abaixo de 1024 px, fica só o alto dele.
- **Aceite dos documentos:** a página diz à API que abriu (`opening=1`) só na primeira leitura da sessão, e nunca nas páginas dos textos. As leituras seguintes não pedem aceite novo a quem já está dentro.
  - Depois de cada aceite a lista é buscada de novo. Vazia, o `legalAccepted()` lê a sessão e avisa as outras abas.
  - Link para um texto: `LegalLink`, que abre em outra aba.
- **Ao abrir a página,** o `SessionGate` espera o `GET /auth/session`. O que aparece até lá depende da marca `dc_signed_in`, um cookie que só diz se alguém estava conectado neste navegador (`lib/session/signed-in-mark.ts`):
  - sem a marca, o login aparece na hora, também com a API fora. O "Entrar" espera a leitura da abertura terminar;
  - com a marca e a API fora, o erro com nova tentativa;
  - a marca acaba junto com a sessão: ao fechar o navegador ou, com "Manter conectado", depois de 7 dias. Quem decide o acesso é a API.
- **Acesso vencido (15 min):** o cliente da API renova e repete o pedido, uma vez só para todos os que falharam juntos.
- **Sessão terminada com o sistema aberto:** vai a `/entrar` com o aviso. A mesma pessoa, na mesma clínica, volta à tela em que estava. Isso fica só na memória: um F5 o apaga.
- **Duas abas:** cada entrada, saída ou troca muda o `daskclinic:session-signal`, no `localStorage`. A outra aba confere a sessão, ou espera ficar visível, e vai ao Início se a clínica ou a pessoa mudou. De volta à aba depois de 1 minuto, também confere.
- **Cores e iniciais** da pessoa e da clínica saem do id e do nome, em `lib/session/person.ts`.
- **O QR code** é pedido uma vez, porque cada pedido troca a chave. Na etapa dos códigos de recuperação, recarregar, fechar e voltar perguntam antes.
- **Links sem destino ainda:** `SoonLink`, que avisa. Quando a tela existir, trocar por um `Link`.
- **Captcha:** o Turnstile aparece quando a API pede e a `VITE_TURNSTILE_SITE_KEY` está preenchida. Ela anda junto com a `TURNSTILE_SECRET_KEY` da API.

### Componentes comuns

| Preciso de | Uso |
|---|---|
| lista em tabela | `DataTable` |
| formulário | `useZodForm(schema, valores)` com `Form` e os campos |
| janela, painel lateral ou folha | `Modal`, com `placement="side"` no painel, e `ModalCancel` no botão "Cancelar". `eyebrow` põe "Passo 1 de 2" em cima do título, `closeLabel` muda o nome do X, e `titleAside` põe algo ao lado do título (o foco inicial vai ao primeiro campo) |
| pergunta antes de uma ação | `useConfirm()` |
| "Dados salvos." | `useNotify()`. O segundo argumento põe um botão, como "Desfazer" |
| barra presa embaixo da tela | `useToastLift()`, para os avisos curtos aparecerem acima dela |
| faixa dentro de um cartão | `Notice` |
| cartão com título, como os do Início e os de Meu plano | `SectionCard`. Com `soon`, ganha "Em breve"; o texto é o `SoonText` |
| escolha entre poucas opções lado a lado | `Segmented`. Com muitas, `wrap`, que passa para a linha de baixo |
| liga e desliga fora de um formulário | `Switch`. No formulário, `SwitchField`; com `switchFirst`, a chave fica à esquerda |
| escolher um paciente enquanto se digita | `PatientSearch`. Com `floating`, as sugestões flutuam, como na barra do topo |
| botões que ligam e desligam, numa fileira | `ChoiceGroup` com `ChoiceChip` |
| janela aberta por um item, que começa do zero a cada vez | `useDialog()`, com a `key` da abertura |
| campo com um texto colado, como "dias" ou "R$" | `AffixField`, ou `AffixBox` fora de um formulário |
| lista de escolha fora de um formulário | `SelectBox` |
| escolher uma imagem do aparelho | `ImagePicker`, com `prepareLogo()` ou `preparePhoto()` |
| foto de uma pessoa | `UserAvatar`, com `photo={photoUrl(...)}`. Sem foto, ou se ela não abrir, ficam as iniciais |
| salvar uma tela de Configurações | `SaveChanges` |
| abas dentro de uma tela | `TabList` com o `tabPanel()`. Com `scrolls`, ficam numa linha que rola para o lado |
| as cores da agenda, em bolinhas | `ColorDots` |
| situação | `StatusTag`, ou `AppointmentTag` na agenda |
| foto ou nome de quem atende, na cor da agenda | `ProfessionalAvatar` e `ProfessionalPill`, com `small` nas listas |
| um dia com horários, numa lista | `DayRow` |
| escrever os passos de um protocolo | `StepsEditor`, com o `useStepsEditor()` |
| campo de texto de um rascunho, sem o react-hook-form | `DraftTextField` |
| carregando, vazio e erro | `Skeleton`, `FormSkeleton`, `TextSkeleton`, `EmptyState` e `ErrorState` |

- **Tabela:**
  - toda coluna de dado precisa do `sortValue`, e o TypeScript recusa sem ele. As de botões usam `kind: 'actions'`, `'detail'` ou `'choose'`, e o título vem pronto.
  - abaixo de 768 px de tela, ou de `minWidth` (640) de largura própria, vira cartões. A primeira coluna de dado é o título do cartão, e um dado vazio não aparece nele.
  - `dense`: para muitas colunas, com letra e espaços menores. `dash` numa coluna põe "—" na tabela quando o dado falta.
  - lista que vem da API em partes: passar `sort` e `onSortChange`, e a API ordena. Tabela de ordem fixa: `fixedOrder`.
- **Campos:** `TextField` (também e-mail, data e hora), `TextareaField`, `PasswordField`, `MaskedField`, `MoneyField`, `SelectField`, `RadioField`, `CheckboxField`, `SwitchField` e `NumberStepperField` (uma quantidade, com menos e mais).
- **Erro do formulário todo:** aparece em cima, e o `Form` rola até ele quando está fora da vista.
  - As regras prontas estão em `lib/forms/schemas.ts`. O campo guarda o texto com máscara, e o que chega ao `onSubmit` já sai limpo: CPF só com números, data em "aaaa-mm-dd", dinheiro em centavos e vazio como `null`.
  - O CNPJ aceita letras nas 12 primeiras posições, como nos emitidos desde julho de 2026.
- **"Cancelar" da janela:** usar o `ModalCancel`, com o mesmo `busy`. Um botão comum que chama o `onClose` fecharia sem perguntar.
- **Janela:** passar `dirty={formState.isDirty}` e `busy={formState.isSubmitting}`. Com `dirty`, fechar e o Voltar perguntam antes. O botão de salvar fica no `footer`, ligado pelo `form="id"`.
  - Para salvar e trocar de tela, chamar o `navigate()` dentro do `onSubmit`: depois dele, a proteção perguntaria.
  - O `confirmation` do `useConfirm()` vai dentro do `Modal` quando a pergunta nasce nele.

### Meu perfil

- **Endereço:** `/app/meu-perfil/<seção>` e `/plataforma/meu-perfil/<seção>`. Sem seção, o computador vai a Dados pessoais, e o celular mostra a lista. Uma seção que não existe, ou que não é do papel, mostra "Página não encontrada" (`useCurrentPage()`).
- **Seções de cada papel:** `lib/navigation/profile-sections.ts`. As que têm `soon` mostram "Em breve". Para abrir uma: tirar o `soon` e pôr o componente no `READY` de `pages/profile/profile-page.tsx`.
- **Foto da conta:** o `AccountPhoto` corta em quadrado pelo centro, reduz para até 512 px em JPG e envia. Ela vale na hora, e a sessão nova troca a foto em todas as telas.
- **Pedidos da conta:** `lib/account/account-api.ts`.
- **Preferência nova:** `useSavePreference(nome, aoTerminar)`. Os cliques seguidos vão em ordem, um de cada vez, e a sessão só muda quando a API confirma.
- **Troca do e-mail:** o `useEmailChange()` guarda a troca que aguarda. A janela abre no passo 2 quando já há uma.
- **Verificação em duas etapas:** as etapas são as mesmas da entrada (`components/two-factor/`), com outra disposição. O `ConfirmIdentityDialog` pede a senha e, se preciso, o código do aplicativo ou um de recuperação.
- **Duas abas ou dois aparelhos:** em Dados pessoais, o campo não mexido acompanha o que foi salvo na outra aba, e o que a pessoa digita fica. Só vai para a API o que ela mudou, para nada ser desfeito.
- **Dados sem salvar:** sair da seção pergunta antes. Com a janela do e-mail aberta e preenchida, quem pergunta é ela, porque só cabe um `useBlocker` por vez.

### Usuários

- **Endereço:** `/app/administracao/usuarios`, só para donos. Os cartões e a tabela mostram as mesmas pessoas e ações.
- **Quem pode o quê:** `lib/team/person-actions.ts`. O `actionsOf()` diz as ações de cada pessoa, e o `lockOf()`, por que uma está travada. Ação nova entra ali, e não na tela.
- **Cancelar um convite** pergunta antes, no `CancelInviteDialog`. Reenviar age com um clique.
- **O nome da clínica numa frase:** `inClinic()`, `ofClinic()`, `theClinic()` e `clinicArticle()`, de `lib/session/person.ts`. Na API, `common/utils/clinic-text.ts`.
- **Dados:** `useTeam()` busca a equipe. Cada ação passa pelo `useTeamAction()`, que troca a lista pela resposta da API e busca de novo quando ela mudou em outro lugar.
- **Vagas:** o `SeatBlock` mostra a conta e o "Aumentar para N vagas" dentro das janelas. Sem vaga, quem não é titular vê "Peça ao titular".
- **Convite:** a página lê o link uma vez e mostra a tela certa: conta nova, conta que já existe, vencido ou sem valor. As etapas da senha e do código usam as peças do login (`CodeStep` e `LoginFailureNotice`).
- **Exigir o 2FA:** a chave de cada papel abre o `RequireTwoFactorDialog`, em dois passos. Os textos e as contas estão em `lib/team/two-factor-rules.ts`, usados também pela entrada e pelo Meu perfil.
- **Em breve:** "Permissões" aparece desligado.

### Titularidade

- **Endereço:** `/app/administracao/titularidade`, só para donos. A API diz o que cada um vê, e o `stageOf()` escolhe o quadro: escolher, aguardando, recebido, passado ou só quem é titular.
- **Ações:** `useOwnershipAction()` põe na tela a resposta da API e busca de novo quando o pedido mudou do outro lado. A tela também se atualiza ao voltar para a aba.
- **Depois do aceite,** a tela percebe que a titularidade mudou e recarrega a sessão, de onde vêm o menu e as permissões.

### Passo a passo inicial

Fica em `src/pages/onboarding/`, fora da moldura das telas, com o tema da conta.

- **Rascunhos:** o que foi preenchido e não foi salvo fica no `Wizard`, e não em cada passo. Assim, ir e voltar não perde nada. Ao salvar, a tela passa a mostrar a resposta da API.
- **Continuar:** um passo já salvo e sem mudança só avança, sem gravar.
- **Contas e textos:** em `lib/onboarding/onboarding-drafts.ts`: os dias que mudaram, a lista de serviços, os erros por linha e as vagas.
- **Vagas:** o `seatsWith()` conta como a API, e o `SeatsShort` aumenta ali mesmo.
- **Prévia do link:** o `LinkPreview` mostra o que está na tela, salvo ou não, sempre claro. A partir de 1024 px fica ao lado; abaixo, abre pelo botão.
- **Sair:** o `UnsavedGuard` com `allowsSamePath` pergunta ao sair da tela, e não ao trocar de passo.
- **Quando existir a página de agendamento:** ligar os três botões do `LinkStep`.

### Início

- **Passo a passo pela metade:** o quadro "Continue de onde parou" aparece em cima, enquanto a sessão trouxer o `onboardingStep`.
- **Uma versão por papel:** `pages/home/home-page.tsx` escolhe entre dono, recepção e profissional. O super admin tem a visão geral da plataforma, à parte.
- **Ordem dos cartões:** em `home-cards.tsx`, uma para o computador e outra para o celular. Cada cartão ainda sem dados é um `SoonCard`: quando a função dele chega, o de verdade entra no mesmo lugar.
- **Números:** grade no computador e faixa que desliza no celular (`Numbers`). Na recepção, o celular tem dois a mais, no lugar do cartão "Filas".
- **"Sua agenda hoje":** só para o dono que também atende (`alsoAttends`).
- **Saudação, data e mês das metas:** `lib/home/greeting.ts`, no fuso da clínica. Mudam sozinhos com a tela aberta, pelo `useNow()`.
- **Quadro da assinatura:** só é buscado quando a clínica não está em dia. Os cartões esperam por ele, para a tela não pular.

### Configurações

- **Endereços:** `/app/configuracoes/clinica`, `/horarios` e `/parametros` (`SETTINGS_PATHS`), só para donos. Tela nova: `OwnersOnly` e `SettingsPage`, que trazem o caminho, o título, o carregando e o erro.
- **Dados:** `useClinicProfile()`, `useClinicHours()` e `useClinicParameters()`. Cada um devolve a busca e o `save()`, que põe na tela a resposta da API.
- **Salvar:** o `SaveChanges` cuida da barra, da janela com o antes e o depois e da pergunta de quem sai sem salvar. A tela passa as linhas (`changes`), os efeitos, o que bloqueia e a frase que precisa ser marcada, se houver.
- **O que muda:** `profileDraft()` e `hoursChanges()` comparam a tela com o salvo e devolvem as linhas e o envio, só com o que mudou. Campo novo entra ali.
- **Horários:** o rascunho guarda só as mudanças, e não uma cópia da tela. Assim, o que outra aba salva aparece no que a pessoa não mexeu.
- **Feriado e recesso:** o `holidayProblem()` e o `recessProblem()` recusam a data repetida, como a API. O que foi preenchido sem "Adicionar" segura a janela de salvar, pelo `hasLeftover()` de cada cartão.
- **Logo:** vale na hora, fora da barra. O `brandColorInfo()` escolhe o texto branco ou escuro sobre a cor e um tom mais escuro para o fundo branco.
- **Nome no link:** o `useSlugCheck()` confere ao parar de digitar. Se a conferência falhar, quem decide é a gravação.
- **CEP:** o `useAddressLookup()` preenche o endereço sem trocar o que a pessoa mudou durante a busca.
- **Imagem que pede login:** o `useImage()`. Se ela falhar com a sessão vencida, ele renova a sessão e tenta de novo.
- **Em breve:** os parâmetros das áreas que ainda não existem aparecem desligados, com o valor padrão.

### Serviços

- **Endereços:** `/app/configuracoes/servicos` (a lista), `/novo` e `/:id`, só para donos. As duas de dentro usam o `parent` do `SettingsPage`, que traz o "Voltar para Serviços".
- **Dados:** `useServices()` (categorias e serviços), `useService(id)` e `useServiceActions()`. As gravações põem a resposta na lista e na tela do serviço, sem esperar outra busca.
- **Lista:** Cartões e Tabela mostram os mesmos textos, de `lib/services/service-texts.ts`. Uma etiqueta nova entra no `extrasOf()`. A escolha entre os dois fica na conta (`servicesView`).
- **Categorias:** só mudam de nome, no próprio cartão. Quem recusa o nome repetido é a tela, antes, e a API, depois.
- **Um serviço:** o formulário é o mesmo para criar e editar. O `serviceDraft()` compara com o salvo, e o `newServiceDraft()`, com a tela vazia. O `serviceSchema` tem os limites, iguais aos da API, e o `missingText()` diz na barra o básico que falta.
- **Serviço novo:** a barra aparece desde o começo, pelo `creating` do `SaveChanges`, mas sair só pergunta se algo foi preenchido (`dirty`).
- **Link público:** num serviço novo, a avaliação liga a chave e os outros tipos a desligam, até a pessoa mexer nela. Inativo, ela fica desligada.
- **Protocolo:** é salvo na hora, pela janela, fora da barra. Num serviço novo, os passos vão junto com a criação. Com a janela aberta, o `SaveChanges` fica `paused`, porque só cabe uma pergunta de saída por vez.
- **Quem realiza:** o `performersDraft()` (`lib/services/performers.ts`) junta quem mudou, com o preço e a duração próprios. Ao desmarcar, eles ficam guardados na API e voltam ao marcar de novo.
- **Em breve:** termo, contraindicações, pós-atendimento e insumos aparecem no lugar, desligados (`SoonCards`).

### Profissionais

- **Endereços:** `/app/configuracoes/profissionais` e `/:id`, só para donos. Quem não tem agenda agora não tem tela: o endereço mostra "Página não encontrada".
- **Dados:** `useProfessionals()` traz todos, os serviços e o horário da clínica. O `useSaveProfessionals()` troca a tela pela resposta. As outras telas buscam de novo ao abrir.
- **Rascunho:** o `professionalDraft()` guarda só o que mudou, compara com o salvo e devolve as linhas, os efeitos e o envio.
- **Grade:** as contas estão em `lib/professionals/schedule.ts`. O `scheduleProblem()` confere um dia contra o horário da clínica, e o `scheduleCuts()` lista quem perde horários quando a clínica muda os dela (tela Horários).
- **Grupo Atendimento do Meu perfil:** Perfil profissional, Grade e Protocolos usam o `useMyProfessional()` e a moldura `MyProfessionalSection`. O selo "Conferir" do menu sai dos mesmos dados.
- **Versão própria do protocolo:** o `lib/services/protocol-diff.ts` compara os passos pelo id que a versão já viu (`seenSteps`). É usado no Meu perfil (`MyProtocolDialog`) e na tela do serviço (`VersionDialog`).
- **`seenAt`:** salvar ou conferir uma versão manda a data do protocolo que a janela mostra. Se a clínica o mudou depois, a conferência é recusada, e a janela troca para a mudança mais recente.
- **Janela que salva e fecha:** ela guarda a versão de quando abriu. Senão, a resposta nova trocaria o conteúdo enquanto ela some.
- **Em breve:** sala preferida e comissão.

### Pacientes

- **Endereços:** `/app/pacientes`, `/incompletos` e `/:id`. O profissional abre a lista só para ver, e o endereço dos incompletos não existe para ele.
- **Quem pode o quê:** `usePatientAccess()`, com `canEdit` e `isOwner`.
- **Lista:** a API filtra, ordena e pagina (50 por vez). Tabela ou "Lista e prévia" fica na conta (`patientsView`); no celular, são sempre cartões.
- **Filtros:** ficam no `state` do endereço, e não nele, para o nome e o CPF de uma busca não irem ao histórico do navegador. O Voltar e o F5 trazem a mesma lista. Com uma janela aberta, a gravação espera: trocar o endereço fecharia a janela.
- **Busca do topo:** `PatientSearch`. O Enter sem escolher ninguém abre a lista com `state: { filters: { search } }`, e "Cadastrar novo paciente" usa `state: { newPatient: true }`.
- **Regras do cadastro:** `lib/patients/patient-form.ts`, com um só `patientSchema()` para o rápido, o completo e a edição. O `changesOf()` monta o envio só com o que mudou.
- **Avisos de repetido:** o `useOwners()` pergunta à API de quem já são o celular e o CPF. O celular só avisa; o CPF impede.
- **Janelas:** `NewPatientDialog` (rápido, ou completo em 4 etapas) e `EditPatientDialog` (3 seções, em qualquer ordem). A de editar guarda o cadastro de quando abriu.
- **Etiquetas:** o `TagPicker` cria ali mesmo. Os donos também renomeiam e apagam.
- **Acesso de suporte:** a saúde vem `null` da API, e a seção mostra que o conteúdo está oculto.
- **Página do paciente** (`patient-page.tsx`): o cabeçalho, a faixa das alergias (`HealthStrip`), os avisos (`PatientNotices`, os mesmos da prévia), os quadros e as abas de cada papel (`TABS`). A aba aberta fica no endereço (`?aba=dados`); uma que não é do papel abre a primeira.
  - Dono e recepção abrem no Resumo; quem só atende abre na Ficha e não tem quadros nem botões que gravam.
  - Cada parte que ainda não existe mostra "Em breve". Para ligar uma, trocar o cartão em `patient-cards.tsx` ou dar um conteúdo à aba em `patient-page.tsx`.
  - O carregando tem as alturas de cada papel, em `LOADING_SIZES`. Mudou o cabeçalho, medir de novo.
  - A orientação de cada alergia fica em `adviceText()`, de `lib/patients/patient-texts.ts`.
  - O `change()` do `usePatientActions()` grava e troca o cadastro aberto pela resposta.
- **Em breve:** última visita, próximo horário, saldo, pacote, Agendar, juntar duplicados e importar planilha.

### Assinatura e somente leitura

- **Situação:** vem na sessão (`clinic.situation`). As datas, os preços e as vagas vêm do `useSubscription()`, só para donos. Quando as duas discordam, a sessão é lida de novo.
- **Quadro do Início:** o `planNotice()` diz o título, o texto e a linha do tempo de cada situação, e o `PlanNoticeCard` desenha. Um texto novo entra ali, e não na tela.
- **Faixa:** o `ReadOnlyBanner` fica na moldura, em todas as telas. No Início dos donos ela não aparece, porque o quadro já diz.
- **Botão que grava na clínica:** `WriteButton` (ou `WriteSwitch`), no lugar do `Button`. Em somente leitura, ele ganha o cadeado, e o clique abre a janela que explica. O que é da conta da pessoa segue com o `Button`.
- **A clínica mudou com a tela aberta:** o cliente da API recarrega a sessão quando recebe `CLINIC_READ_ONLY` ou `CLINIC_BLOCKED`. A faixa e os cadeados aparecem, ou a pessoa vai para `/clinica-bloqueada`.
- **Meu plano:** `/app/administracao/plano`. As vagas funcionam. As partes da cobrança aparecem desligadas, com "Em breve", em `plan-parts.tsx`.
- **Vagas:** as contas e os textos do diálogo estão em `lib/subscription/seat-change.ts`.

### Plataforma

| Endereço | Tela | Quem vê |
|---|---|---|
| `/plataforma/clinicas` | a lista, com o "Para agir agora" | super admin e atendente (sem valores) |
| `/plataforma/clinicas/:id` | uma clínica, com as abas e as ações | os dois; as ações, só o super admin |
| `/plataforma/clinicas/:id/suporte` | entrar pelo acesso de suporte, em 3 etapas | super admin e atendente |
| `/plataforma/clinicas/nova` | a Nova clínica, em 4 etapas | super admin |
| `/plataforma/planos` | Planos e preços | super admin |
| `/plataforma/documentos` | Documentos | super admin |

- **Tela de outro papel:** "Página não encontrada", com o `missing` do `PlaceholderPage`.
- **Ações:** `useClinicAction(id)` e `useViewAction(chave)` trocam a tela pela resposta e a buscam de novo quando ela está velha.
- **Filtros da lista:** ficam no endereço. Na primeira carga, a área inteira espera, porque só os dados dizem se há algo para agir agora em cima dos filtros.
- **Parte sem dados:** "Em breve", como no Início e no Meu plano.
- **Textos e contas:** em `lib/platform/`. O dia dos preços e dos documentos é o de Brasília; o do teste, o da clínica.
- **Peças novas:** `FilterPills`, `SearchFilter` e `SelectFilter` (filtros) e `LegalText` (o texto de um documento).

### Acesso de suporte

- **Entrar:** `pages/platform/support-entry-page.tsx`. A sessão que a API devolve entra pelo `signedIn(sessão, endereço)`, e a clínica abre como a pessoa a vê.
- **A faixa e as janelas** (`components/support/`): o `SupportFrame` fica em volta da moldura. A altura da faixa vai para a variável `--shell-top`, que o topo, o menu e o que é fixo usam.
- **O tempo** é o da API. Quando acaba, a janela de renovar cobre a tela; quando o acesso termina, a tela volta à página da clínica com o motivo.
- **Botão que grava:** sem liberar, o `WriteButton` mostra o cadeado. O que nunca abre leva `closedInSupport`. O `OpenButton` funciona em somente leitura, mas fica fechado no suporte.
- **Preferências:** mudam só na tela, sem gravar na conta de ninguém.
- **Valores:** `useHidesPrices()` diz se quem vê é o atendente.
- **"Agora na plataforma":** a barra com os acessos em andamento, só nas telas do super admin.
- **Etapas:** o `useStepFocus()` leva o foco ao título da etapa nova. A Nova clínica também o usa.

### Avisos do sino

- **`useBell()`** traz o que o sino mostra e os não lidos de cada clínica. **`useNotificationActions()`** muda os avisos e mostra o "Desfazer". Clicar num aviso da tela que já está aberta busca os dados dela de novo.
- **Tempo real:** o `useLiveNotifications()`, ligado na moldura, abre o `EventSource` só com a aba à vista. Um "mudou" busca de novo o sino e as listas. Sem ele, a consulta é a cada 1 minuto.
- **Adiado que volta:** o banco não avisa a hora. O front busca de novo no `nextReturnAt`.
- **Datas:** no fuso da clínica (`clinic.timezone`); na plataforma, no de Brasília. O `<input>` manda o relógio, sem converter.
- **Tipos e avisos fixos de cada papel:** `lib/notifications/notification-categories.ts`. Um tipo novo entra ali, com o ícone e a cor.
- **`X-Idle`:** o cliente da API o manda depois de 1 minuto sem uso, para a consulta automática não segurar a sessão.

### Página de componentes

Em `/dev/componentes`, pelo endereço: todas as peças comuns, em todos os estados, para comparar com as telas do canvas nos dois temas e no celular.

- Cada seção diz com quais telas comparar, no tema que está na tela.
- A seção "Conversa com a API" faz uma busca de verdade e tem botões para cada tipo de erro.
- **Peça nova:** um arquivo em `src/dev/components-page/` e uma entrada no `catalog.ts`, que monta o índice.
- **Outra página de desenvolvimento:** entra em `src/dev/dev-routes.ts`. O `main.tsx` carrega esse arquivo com um import dinâmico, que o deixa fora do build, e um teste acusa quem importar `src/dev/` do jeito comum.

### Conversa com a API

- **Pedidos:** `api.get<Tipo>('/rota', { signal })`, `api.post`, `put`, `patch` e `delete`, de `lib/api/client.ts`. Devolvem só os dados. Nenhuma tela usa o axios direto.
- **Falha:** chega sempre como `ApiError`, com `code`, `status`, `message` em português, `details` e `requestId`.
  - Sem conexão: `NETWORK_ERROR`. Demora acima de 15 s: `TIMEOUT`. O `isConnectivity` cobre as duas.
  - O 429 diz quanto esperar ("Tente de novo em 42 segundos.").
  - Uma resposta que não veio da API (um proxy) tem código `UNKNOWN` e texto próprio.
  - Um pedido cancelado não vira `ApiError`.
- **Envio acima de 1 MB:** recusado antes de sair, com a mensagem do 413. A API fecharia a conexão no meio, e o Chrome mostraria só a queda. Uma imagem vai com `api.sendImage()`, só com os bytes, até 2 MB e com 60 s de espera.
- **Buscar numa tela:**

```tsx
const rooms = useQuery({
  queryKey: ['rooms'],
  queryFn: ({ signal }) => api.get<Room[]>('/rooms', { signal }),
});
```

  - Os dados valem por 1 minuto. Depois, abrir a tela, voltar à aba ou recuperar a internet busca de novo. Uma tela com outro ritmo passa o próprio `staleTime`.
  - Só a queda de conexão e o 5xx têm uma segunda tentativa sozinha.
  - **Conferir `data` antes de `isError`:** uma nova busca que falha deixa os dois, e o erro não pode tomar o lugar do dado.
  - Sem internet, buscar e salvar falham na hora. No padrão da biblioteca, um salvar ficaria guardado e sairia sozinho depois.
- **Trocar de clínica ou de pessoa:** o `QueryProvider` apaga tudo e larga as buscas em andamento. Fica só o que é igual para todos, marcado com `meta: { isPublic: true }`, como os preços do site.
- **Mostrar a falha:** `errorMessage(error)` no `ErrorState` e `notify.apiError(error)` no aviso curto, que se cala quando a sessão terminou, porque o login já explica. No formulário, `setFormApiError(form, error)` põe cada recusa no campo dela, e o resto em cima.

### Erros do front

- **Uma tela quebra:** o aviso "Algo deu errado" entra no lugar dela (`ScreenCrash`), e o menu e o topo continuam. Traz "Tentar de novo", "Ir para o início", o código e o horário.
- **A moldura, ou uma tela sem ela, quebra:** o mesmo aviso ocupa a página (`PageCrash`). O `AppCrashBoundary` cobre o que quebra por fora do roteador.
- **Rota nova:** entra dentro do grupo com `errorElement`, em `routes.tsx`.
- **Erro solto,** como um botão que falha sem avisar: o `watchLooseErrors()` o manda também. Ficam de fora os de extensões e antivírus, os sem origem conhecida, os pedidos cancelados e a falta de conexão.
- **Envio:** `POST /api/client-errors`, com o `fetch` puro. O código da tela vai no `X-Request-Id`, e por ele se acham o log e o registro.
  - O mesmo erro na mesma tela vai uma vez só, com o mesmo código. São até 10 erros diferentes de cada tipo por abertura da página. Passado o teto, a tela aparece sem código.
  - Sem internet, o envio se perde, e o código da tela não existe na API.
- **Em desenvolvimento** os erros também vão, para a API do `VITE_API_URL`.

## 4. Segurança da página

O `config/security-headers.ts` monta os cabeçalhos, e o Vite os manda no `npm run dev` e no `npm run preview`. O servidor da hospedagem precisa mandar os mesmos do build.

- **CSP:** a página só carrega o que é do próprio front, mais a API (chamadas e imagens) e imagens `data:` e `blob:`. Nada de `unsafe-inline` nem `eval`.
  - Um `<script>` ou `<style>` embutido é bloqueado. O `style={...}` do React funciona.
  - Uma biblioteca que injeta `<style>` precisa de outro caminho. No Base UI, é o `CSPProvider` com `disableStyleElements`.
  - Um serviço de fora entra na diretiva dele, no `contentSecurityPolicy()`. O do captcha só é liberado com a `VITE_TURNSTILE_SITE_KEY` preenchida.
- **No `npm run dev`,** há duas folgas, que não existem no build. Qualquer outro bloqueio aparece já no desenvolvimento:
  - o nonce fixo `vite-dev`, que o Vite põe nos scripts e estilos que ele embute;
  - o `worker-src blob:`, com que o Vite espera o servidor reiniciar e recarrega a aba sozinho.
- **zod:** ao montar um schema, ele testa o `eval`, e cada teste viraria um aviso. O `lib/forms/zod-setup.ts` desliga isso e precisa ser o primeiro import do `main.tsx`.
- **Avisos:** o navegador manda cada bloqueio para `POST /api/csp-report`, na API.
- **`VITE_API_URL`:** o endereço da API, sem caminho. Sem ela, vale `http://localhost:3002`. Um valor inválido derruba a subida. O código recebe o valor já conferido, em `import.meta.env.VITE_API_URL`. No `npm run preview`, usar o mesmo valor do build, senão a CSP bloqueia a API. O endereço do front precisa estar no `CORS_ORIGIN` da API.
- **Outros cabeçalhos:** `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy` e `Permissions-Policy`, que libera a câmera só para o próprio sistema.
- **Antivírus:** o Kaspersky injeta um script na página, e a CSP bloqueia os estilos dele. Aparecem 4 erros no console dessas máquinas, sem efeito na tela.

## 5. Comandos

Todos rodam dentro de `frontend/`.

| Comando | O que faz |
|---|---|
| `npm run dev` | sobe o front na porta 5173 (`strictPort`: falha se a porta estiver ocupada) |
| `npm run build` | checa os tipos e gera `dist/` |
| `npm run preview` | serve o que está em `dist/`, também na porta 5173, a que a API aceita |
| `npm run typecheck` | checa os tipos (`tsc -b`) |
| `npm run lint` | ESLint (`lint:fix` corrige o que der) |
| `npm run format` | Prettier em `src/`, `config/` e nos arquivos `.ts` da raiz |
| `npm run test:run` | testes unitários uma vez (`npm test` fica observando; `test:coverage` mede a cobertura) |
| `npm run audit` | `npm audit` só das dependências de produção, a partir de "high" |

Para subir numa porta de teste: `npm run dev -- --port 5183`. A API só aceita essa porta com `CORS_ORIGIN=http://localhost:5183`.

## 6. Testes

- **Onde ficam:** arquivos `*.test.ts(x)` ao lado do código, dentro de `src/` e de `config/`.
- **Como escrever:** importando de `vitest` (`describe`, `it`, `expect`), sem variáveis globais, como no DaskFinances. O `src/test/setup.ts` liga os matchers do jest-dom e desmonta o que cada teste renderizou.
- **Moldura:** o `renderApp(rota, { as: 'ana' })` monta o sistema com uma sessão do `src/test/sessions.ts` e as rotas de desenvolvimento, e o `setViewportWidth(390)` muda a largura da janela.
- **Peça solta:** o `renderInRouter(<Peca />)` a monta com os providers, numa rota própria.
- **API nos testes:** o MSW (`src/test/msw/server.ts`) responde no lugar dela. As respostas de uma tela entram no teste dela, com `server.use(...)`, e o `apiErrorResponse()` monta uma recusa no formato comum.
  - Um pedido sem resposta combinada falha o teste, mesmo que a tela trate o erro.
  - Nos testes, a API fica na origem da página (`http://localhost:3000`), porque o jsdom aplica o CORS.
- **Hoje:** 1333 testes em 85 arquivos.
  - `pages/onboarding/onboarding-page.test.tsx` e `lib/onboarding/onboarding-drafts.test.ts`: cada passo, os erros por linha, as vagas, a prévia, o Voltar e quem pode fazer.
  - `pages/patients/patients-pages.test.tsx`, `components/patients/patient-dialogs.test.tsx` e `lib/patients/*.test.ts`: a lista e a prévia de cada papel, os incompletos, as duas janelas, as etiquetas, a busca do topo e as regras do cadastro.
  - `pages/professionals/professionals-pages.test.tsx` e `lib/professionals/professionals.test.ts`: a lista, a tela de uma pessoa, a grade e quem perde horários.
  - `pages/profile/attending-sections.test.tsx`: o perfil profissional, a grade e a versão própria do protocolo, também com a clínica mudando no meio.
  - `lib/services/performers.test.ts`: quem realiza o serviço, com o preço e a duração próprios.
  - `pages/team/team-page.test.tsx` e `lib/team/people.test.ts`: a equipe em cartões e em tabela, cada ação, as vagas e quem pode o quê.
  - `pages/entry/invite-page.test.tsx`: o convite com conta nova, com a que já existe, com o 2FA, vencido e recusado.
  - `pages/ownership/ownership-page.test.tsx` e `lib/team/two-factor-rules.test.ts`: a titularidade para cada pessoa, e os textos de quem precisa do 2FA.
  - `pages/site/site-page.test.tsx`: o site com e sem alguém conectado, o tema, as abas, o simulador, as perguntas e os preços com cada falha.
  - `lib/plan/*.test.ts`: os preços de cada ciclo e as vagas da equipe.
  - `pages/profile/profile-page.test.tsx`: as seções de cada papel, o celular, os dados, a troca do e-mail, a senha, o 2FA, as sessões e o tema.
  - `lib/account/*.test.ts(x)`: o tema da conta, com a falha e os cliques seguidos, e os textos dos aparelhos.
  - `lib/session/*.test.ts(x)`: a abertura, a sessão que termina, as duas abas, os papéis e as cores.
  - `pages/entry/entry-pages.test.tsx`: cada tela de entrada, com os erros da API.
  - `pages/entry/not-me-page.test.tsx`: o "não fui eu" do aparelho e do e-mail, com o link vencido e o usado.
  - `pages/notifications/notifications-page.test.tsx`: a central de cada papel, com filtros, adiamento, seleção e páginas.
  - `lib/notifications/*.test.ts(x)`: as datas, o adiamento e o tempo real, com um `EventSource` falso.
  - `lib/subscription/*.test.ts`: os textos do quadro em cada dia, a faixa e as contas das vagas.
  - `pages/plan/subscription-screens.test.tsx`: o quadro, os cadeados, o Meu plano e a clínica bloqueada.
  - `lib/api/session-renewal.test.ts`: a renovação do acesso e o CSRF.
  - `lib/api/*.test.ts(x)`: os pedidos, cada tipo de falha, o envio grande, o tempo dos dados e a troca de clínica.
  - `lib/errors/errors.test.ts` e `components/errors/crash.test.tsx`: o envio dos erros e as telas quebradas.
  - `lib/forms/set-form-api-error.test.tsx` e `lib/forms/zod-setup.test.ts`: a recusa da API no formulário e o zod sem `eval`.
  - `config/security-headers.test.ts`: o endereço da API, a CSP do build, a folga do dev e os outros cabeçalhos.
  - `App.test.tsx`: o endereço que não existe, as rotas e a área de cada perfil.
  - `components/layout/*.test.tsx`: menu, painéis, celular, troca de clínica e sino.
  - `lib/navigation/menu.test.ts` e `lib/theme/theme.test.tsx`: o menu de cada perfil e o tema.
  - `components/ui/*.test.tsx`: a janela, a pergunta de descarte, a confirmação, os avisos e os estados.
  - `components/form/form.test.tsx` e `components/data-table/*.test.ts(x)`: os campos, o envio, a ordenação e os cartões.
  - `dev/components-page/components-page.test.tsx`: a página de componentes, e a pasta `dev/` fora do build.
  - `lib/format/*.test.ts` e `lib/forms/schemas.test.ts`: os formatos, as máscaras e as regras dos campos.
  - `styles/theme-colors.test.ts`: o contraste AA dos pares de cor, nos dois temas.
  - `lib/utils.test.ts`: o `cn` com valores falsos, objetos e classes do Tailwind que conflitam.

## 7. Convenções

- TypeScript estrito, sem variáveis nem parâmetros sem uso.
- Nomes em inglês; comentários e textos da tela em português.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).
