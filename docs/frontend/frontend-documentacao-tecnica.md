# DaskClinic · documentação técnica do frontend

> Atualizada em 21/12/2026. Cobre a pasta `frontend/`. Esta doc cresce junto com o código: cada mudança no front atualiza a seção da área que mudou.

## 1. Visão geral

O front da DaskClinic é uma aplicação React, servida pelo Vite. Hoje ele tem a moldura das telas (menu lateral, barra do topo e a versão de celular) para os 5 perfis, os temas claro e escuro, os componentes comuns (tabela, campos, janelas, avisos e estados), as rotas, a CSP e os outros cabeçalhos de segurança, e a checagem e os testes prontos. As telas de dentro mostram "Esta tela está em construção.". Ainda não há login nem chamadas à API.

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
| lucide-react | 1 | ícones |
| Vitest + Testing Library + jsdom | 5 + 16 + 31 | testes unitários |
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
│   ├── App.tsx              # providers: CSP do Base UI, tema e sessão
│   ├── routes.tsx           # as rotas
│   ├── index.css            # Tailwind, shadcn e os raios
│   ├── styles/              # theme-colors.css (cores dos dois temas) e fonts.css
│   ├── components/          # ícone, marca e avatar
│   │   ├── layout/          # a moldura: menu, barra do topo, celular e painéis
│   │   ├── ui/              # botão, janela, confirmação, avisos, etiquetas e estados
│   │   ├── form/            # o formulário e os campos
│   │   └── data-table/      # a tabela, os cartões e a ordenação
│   ├── pages/               # entrada provisória e tela em construção
│   ├── hooks/               # largura da tela, painel aberto, confirmação e aviso curto
│   ├── lib/
│   │   ├── format/          # dinheiro, data, máscaras, CPF e CNPJ
│   │   ├── forms/           # as regras dos campos e o useZodForm()
│   │   ├── navigation/      # o menu de cada perfil
│   │   ├── session/         # quem está usando e em qual clínica
│   │   ├── theme/           # o tema
│   │   ├── storage.ts       # localStorage que não derruba a tela
│   │   └── utils.ts         # cn()
│   ├── dev/                 # pessoas fictícias e página de componentes, só em desenvolvimento
│   └── test/                # setup, largura da janela e renderApp()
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
- **Tema:** claro por padrão. A escolha fica no aparelho, em `daskclinic:theme`, e o `theme-init.js` a aplica antes da primeira pintura.
- **Fontes:** Sora nos títulos e Roboto no texto, declaradas em `src/styles/fonts.css`. Nada vem de fora.
- **Raios:** fixos no `index.css`: sm 6, md 8, lg 10, xl 12, 2xl 14, 3xl 20 e 4xl 24 px.

### Moldura das telas

| Largura | O que aparece |
|---|---|
| até 767 px | título no topo e barra de baixo com até 5 itens; o resto fica em "Mais" |
| 768 a 1023 px | menu lateral, que começa recolhido |
| 1024 px ou mais | menu lateral aberto |

- **Menu de cada perfil:** `src/lib/navigation/profile-menus.ts`. Um item novo entra ali e aparece no computador e no celular.
- **Rotas:** `/app/...` para a clínica e `/plataforma/...` para a plataforma, para não colidirem com o endereço público `/nome-da-clinica`. Quem abre a área errada volta para o seu início. Uma tela nova entra em `src/routes.tsx`, antes do `*`.
- **Menu recolhido:** a escolha fica no aparelho, por pessoa, em `daskclinic:menu:<id>`. Só o botão muda o menu: trocar de tela não o abre nem o recolhe. Numa janela baixa, a lista rola até a tela atual.
- **Painéis** (sino, conta, clínica, ajuda e "Mais"): usam o `usePanelOpen()`, que deixa só um aberto por vez e os fecha quando a tela muda.
- **Trocar de clínica:** só para quem tem mais de uma. No computador, na barra do topo; no celular, na lista do avatar.
- **Sem login ainda:** em desenvolvimento, a página `/` lista uma pessoa fictícia de cada perfil, e "Sair" volta para ela. O `main.tsx` as carrega com um import dinâmico, que as deixa fora do build.

### Componentes comuns

| Preciso de | Uso |
|---|---|
| lista em tabela | `DataTable` |
| formulário | `useZodForm(schema, valores)` com `Form` e os campos |
| janela, painel lateral ou folha | `Modal`, com `placement="side"` no painel, e `ModalCancel` no botão "Cancelar" |
| pergunta antes de uma ação | `useConfirm()` |
| "Dados salvos." | `useNotify()` |
| faixa dentro de um cartão | `Notice` |
| situação | `StatusTag`, ou `AppointmentTag` na agenda |
| carregando, vazio e erro | `Skeleton`, `FormSkeleton`, `TextSkeleton`, `EmptyState` e `ErrorState` |

- **Tabela:**
  - toda coluna de dado precisa do `sortValue`, e o TypeScript recusa sem ele. As de botões usam `kind: 'actions'`, `'detail'` ou `'choose'`, e o título vem pronto.
  - abaixo de 768 px de tela, ou de `minWidth` (640) de largura própria, vira cartões. A primeira coluna de dado é o título do cartão, e um dado vazio não aparece nele.
  - lista que vem da API em partes: passar `sort` e `onSortChange`, e a API ordena. Tabela de ordem fixa: `fixedOrder`.
- **Campos:** `TextField` (também e-mail, data e hora), `TextareaField`, `PasswordField`, `MaskedField`, `MoneyField`, `SelectField`, `RadioField`, `CheckboxField` e `SwitchField`.
  - As regras prontas estão em `lib/forms/schemas.ts`. O campo guarda o texto com máscara, e o que chega ao `onSubmit` já sai limpo: CPF só com números, data em "aaaa-mm-dd", dinheiro em centavos e vazio como `null`.
  - O CNPJ aceita letras nas 12 primeiras posições, como nos emitidos desde julho de 2026.
- **"Cancelar" da janela:** usar o `ModalCancel`, com o mesmo `busy`. Um botão comum que chama o `onClose` fecharia sem perguntar.
- **Janela:** passar `dirty={formState.isDirty}` e `busy={formState.isSubmitting}`. Com `dirty`, fechar e o Voltar perguntam antes. O botão de salvar fica no `footer`, ligado pelo `form="id"`.
  - Para salvar e trocar de tela, chamar o `navigate()` dentro do `onSubmit`: depois dele, a proteção perguntaria.
  - O `confirmation` do `useConfirm()` vai dentro do `Modal` quando a pergunta nasce nele.

### Página de componentes

Em `/dev/componentes`, com um link na página de entrada: todas as peças comuns, em todos os estados, para comparar com as telas do canvas nos dois temas e no celular.

- Cada seção diz com quais telas comparar, no tema que está na tela.
- **Peça nova:** um arquivo em `src/dev/components-page/` e uma entrada no `catalog.ts`, que monta o índice.
- **Outra página de desenvolvimento:** entra em `src/dev/dev-routes.ts`. O `main.tsx` carrega esse arquivo com um import dinâmico, que o deixa fora do build, e um teste acusa quem importar `src/dev/` do jeito comum.

## 4. Segurança da página

O `config/security-headers.ts` monta os cabeçalhos, e o Vite os manda no `npm run dev` e no `npm run preview`. O servidor da hospedagem precisa mandar os mesmos do build.

- **CSP:** a página só carrega o que é do próprio front, mais a API (chamadas e imagens) e imagens `data:` e `blob:`. Nada de `unsafe-inline` nem `eval`.
  - Um `<script>` ou `<style>` embutido é bloqueado. O `style={...}` do React funciona.
  - Uma biblioteca que injeta `<style>` precisa de outro caminho. No Base UI, é o `CSPProvider` com `disableStyleElements`.
  - Um serviço de fora (captcha, mapa) entra na diretiva dele, no `contentSecurityPolicy()`.
- **No `npm run dev`,** a única folga é o nonce fixo `vite-dev`, que o Vite põe nos scripts e estilos que ele embute. Um bloqueio aparece já no desenvolvimento.
- **Avisos:** o navegador manda cada bloqueio para `POST /api/csp-report`, na API.
- **`VITE_API_URL`:** o endereço da API, sem caminho. Sem ela, vale `http://localhost:3002`. Um valor inválido derruba a subida. O endereço do front precisa estar no `CORS_ORIGIN` da API.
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
- **Moldura:** o `renderApp(rota, { as: 'ana' })` monta o sistema com uma pessoa fictícia e as rotas de desenvolvimento, e o `setViewportWidth(390)` muda a largura da janela.
- **Peça solta:** o `renderInRouter(<Peca />)` a monta com os providers, numa rota própria.
- **Hoje:** 379 testes em 17 arquivos.
  - `config/security-headers.test.ts`: o endereço da API, a CSP do build, a folga do dev e os outros cabeçalhos.
  - `App.test.tsx`: a entrada provisória, as rotas e a área de cada perfil.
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
