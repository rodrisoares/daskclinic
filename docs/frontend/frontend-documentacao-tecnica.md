# DaskClinic · documentação técnica do frontend

> Atualizada em 21/12/2026. Cobre a pasta `frontend/`. Esta doc cresce junto com o código: cada mudança no front atualiza a seção da área que mudou.

## 1. Visão geral

O front da DaskClinic é uma aplicação React, servida pelo Vite. Hoje ele tem só a estrutura: uma página provisória ("DaskClinic · Sistema em construção."), o Tailwind e o shadcn/ui configurados, a CSP e os outros cabeçalhos de segurança, e a checagem e os testes prontos. Ainda não há rotas, temas da DaskClinic, menu nem chamadas à API.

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
│   └── favicon.svg          # o "D" branco no quadrado azul #1976D2, como no menu das telas
├── src/
│   ├── main.tsx             # monta o React no #root
│   ├── App.tsx              # página provisória
│   ├── index.css            # Tailwind, shadcn e as variáveis de cor (claro e .dark)
│   ├── lib/
│   │   └── utils.ts         # cn()
│   └── test/
│       └── setup.ts         # jest-dom e a limpeza depois de cada teste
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
- **Cores:** as variáveis do `index.css` ainda são as padrão do shadcn (neutras), com a versão escura na classe `.dark`. As cores e as fontes da DaskClinic (Sora e Roboto) ainda não entraram.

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
- **Hoje:** 18 testes em 3 arquivos.
  - `config/security-headers.test.ts`: o endereço da API, a CSP do build, a folga do dev e os outros cabeçalhos.
  - `App.test.tsx`: o título e o aviso da página provisória.
  - `lib/utils.test.ts`: o `cn` com valores falsos, objetos e classes do Tailwind que conflitam.

## 7. Convenções

- TypeScript estrito, sem variáveis nem parâmetros sem uso.
- Nomes em inglês; comentários e textos da tela em português.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).
