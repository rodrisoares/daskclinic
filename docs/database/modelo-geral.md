# DaskClinic: modelo geral do banco

**Situação:** modelo completo, com os 5 grupos aprovados em 17/12/2026

Este é o mapa do banco do sistema inteiro: as tabelas, as ligações, os campos principais, a clínica de cada registro e o RLS. Os campos menores, os índices e as constraints saem item a item, nas migrations. A partir daí, a referência passa a ser a `banco-de-dados-documentacao-tecnica.md`, nesta mesma pasta.

O modelo é revisado em 5 grupos, um de cada vez:

1. **Núcleo:** contas, clínicas, vínculos, convites, assinatura, faturas e documentos. *Aprovado em 17/12/2026.*
2. **Cadastros e agenda:** configurações, profissionais, serviços, pacientes, agenda e link público. *Aprovado em 17/12/2026.*
3. **Atendimento e ficha:** anamnese, avaliação, evolução, fotos, termos e PDFs. *Aprovado em 17/12/2026.*
4. **Dinheiro:** financeiro, caixa, vale-presente, pacotes, comissões, orçamentos e estoque. *Aprovado em 17/12/2026.*
5. **Plataforma:** auditoria, notificações, acesso de suporte, cupons, avisos, manutenção, suporte, indicações e saúde. *Aprovado em 17/12/2026.*

---

## Convenções (valem para todos os grupos)

- **Nomes em inglês:** modelos em PascalCase (`Clinic`) e campos em camelCase (`clinicId`), como no DaskFinances. Telas e mensagens ficam em português.
- **IDs em UUID** (`@default(uuid())`).
- **Datas:**
  - um momento é um `DateTime` em UTC, mostrado no fuso da clínica (`Clinic.timezone`, RNF-06). A coluna é `TIMESTAMP(3)`, sem fuso, e a API e a sessão do banco ficam em UTC (decidido em 21/12/2026, detalhes na `banco-de-dados-documentacao-tecnica.md`, seção 2);
  - um dia do calendário (aniversário, feriado) é um `@db.Date`.
- **Dinheiro em centavos inteiros:** campos `...Cents Int` (RNF-07). Aqui não se usa o `Decimal` do DaskFinances.
- **Percentuais em centésimos de ponto:** campos `...Bps Int` (1,99% = 199). As quantidades de estoque, que podem ser frações (0,1 bisnaga), usam `Decimal(12,3)`.
- **Nada se apaga** (RNF-08):
  - os registros são inativados (`isActive`, `deactivatedAt`, `canceledAt`);
  - as exceções são a anonimização do paciente e a eliminação dos dados 90 dias depois do cancelamento (RN-PLT-09);
  - a auditoria não aceita `UPDATE` nem `DELETE` (RN-AUD-01).
- **Clínica de cada registro:** toda tabela com dados de uma clínica tem `clinicId`, inclusive as tabelas filhas (por exemplo, o item da fatura). Assim, o RLS de cada tabela olha só para ela mesma.
- **Chave estrangeira com a clínica junto** (decidido em 21/12/2026): entre tabelas da clínica, a chave leva o `clinicId`: `("clinicId", "patientId")` aponta para `Patient ("clinicId", "id")`, e a tabela-mãe tem um único `("clinicId", "id")`. O Postgres confere a chave sem o RLS. Com ela só pelo id, uma clínica poderia apontar para o registro de outra. A ligação com a própria `Clinic` segue pelo `clinicId` → `Clinic.id`, e as chaves para tabelas de fora da clínica (como o `createdById` → `User`) seguem simples.
- **Quem fez:** as ações importantes guardam `createdById` ou `...ById` (um `User`). O histórico continua mostrando quem fez cada coisa, mesmo depois que a pessoa é desativada (RN-ACE-08).

### RLS

Vem do DaskFinances: Prisma com um proxy que grava os GUCs a cada transação, e um papel da aplicação sem `BYPASSRLS`, aqui o `daskclinic_app` (o DaskFinances usa o `dask_app` no mesmo servidor, e um papel vale para o servidor inteiro). O que muda aqui são o nome do papel, os GUCs e os tipos de tabela.

**GUCs gravados pela API em cada pedido:**

- `app.user_id`: quem está logado;
- `app.clinic_id`: a clínica ativa (a escolhida depois do login, RF-ACE-03, ou a do acesso de suporte);
- `app.platform_role`: `SUPER_ADMIN`, `ATTENDANT`, `SYSTEM` (tarefas agendadas) ou vazio;
- `app.support_access`: `true` quando a equipe da plataforma está em "ver como" (RF-ADM-06).

**Tipos de tabela e a regra de cada um:**

| Tipo | Regra de leitura e escrita | Exemplos |
|---|---|---|
| **C · da clínica** | `clinicId = app.clinic_id` | quase todas |
| **CC · conteúdo clínico** | a regra C, e também `app.support_access <> 'true'` | ficha, anamnese, avaliação, evolução, medidas, fotos e termos assinados (Grupo 3), e os arquivos clínicos do `StoredFile` |
| **CP · da clínica, lida pela plataforma** | a regra C; a plataforma lê todas, e só o `SUPER_ADMIN` e o `SYSTEM` gravam. O atendente fica de fora onde houver valores (RN-ADM-04) | `Clinic`, `ClinicMember`, `Subscription`, `Invoice` |
| **U · da conta** | `userId = app.user_id`. A plataforma também lê | `Session`, `UserTwoFactor` |
| **P · da plataforma** | leitura liberada a todos, até antes do login (o site mostra os preços e o cadastro mostra os termos); escrita só com `SUPER_ADMIN` | `PriceTable`, `LegalDocumentVersion` |
| **PO · só da plataforma** | leitura e escrita só com `app.platform_role` preenchido (inclusive `SYSTEM`). O atendente fica de fora onde a RN-ADM-04 manda | `PlatformAuditLog`, `Coupon`, `ClinicRiskFlag` |
| **T · por token, antes do login** | sem RLS e sem GUC, acessada só pelas rotas públicas, pelo hash do token | `PendingSignup` |

Decisões de 17/12/2026:
- **Tarefas agendadas:** cada uma lê a lista de clínicas como `SYSTEM` e processa uma clínica de cada vez, com o `app.clinic_id` daquela clínica e o `app.platform_role` vazio, vendo só ela, como alguém da clínica (decidido em 21/12/2026). Nenhum papel do banco tem `BYPASSRLS`.
- **Conteúdo clínico no acesso de suporte:** a trava fica no banco e na API (RN-ADM-03).
  - Nas tabelas do tipo CC, o banco responde vazio quando `app.support_access` é `true`. Assim, uma rota que esqueça a checagem não mostra dados de saúde.
  - A API mostra "conteúdo clínico oculto no acesso de suporte" no lugar do conteúdo.
  - Um teste automático tenta ler cada tabela CC no "ver como" e precisa voltar vazio.

A lista das tabelas fica num catálogo, o `RLS_CATALOG` (`backend/src/prisma/rls-catalog.ts`), com o tipo de cada uma. Ele faz o papel do `RLS_GUARDED_MODELS` do DaskFinances. Um teste automático confere que toda tabela com `clinicId` tem policy (RNF-01). Outro tenta ler os dados de outra clínica e precisa falhar.

Decisões de 21/12/2026, sobre as políticas de cada tipo:
- a política de cada tipo é criada pela função `enable_rls()` do banco, chamada na migration da tabela, e um teste automático confere no banco que cada tabela tem exatamente a do seu tipo (o SQL está na `banco-de-dados-documentacao-tecnica.md`, seção 6);
- **P:** todos leem, até antes do login, porque são dados públicos (preços, termos e feriados). Antes, era "quem estiver logado";
- **CP:** a plataforma lê com qualquer papel, mas só o `SUPER_ADMIN` e o `SYSTEM` gravam. O atendente só lê. Antes, qualquer papel da plataforma gravava;
- **T:** sem RLS. Sem GUC, não há o que comparar;
- **tabelas só de inclusão** (como a auditoria): a migration chama o `make_insert_only()`, e o papel da API fica só com `SELECT` e `INSERT`;
- **nada passa por cima do RLS:** toda visão leva `security_invoker`, e não se usam visão materializada nem função `SECURITY DEFINER` (a não ser com o motivo escrito). O teste automático aponta os três.

Decisões de 21/12/2026, sobre como a API grava os GUCs:
- o contexto nasce no começo de cada requisição, antes dos guards. Assim, o login já consulta a `Session` e o `ClinicMember` com o RLS valendo;
- o proxy grava os GUCs em todos os modelos, menos os do tipo T;
- uma consulta sem contexto (fora de uma requisição e sem `runAsSystem`, `runAsClinic` ou `runAsUser`) é recusada com erro;
- os ids que viram GUC precisam ser UUID em minúsculas.

Decisão de 21/12/2026, sobre o `clinicId` no tipo PO: a coluna é aceita. Só a plataforma lê, e ela só anota de qual clínica veio o caso (`ErrorLogUser`, `ClinicRiskFlag`, os acessos de suporte). Nos tipos U e P, a conferência automática segue recusando a coluna.

---

## Grupo 1 · Núcleo

### Diagrama

```mermaid
erDiagram
  User ||--o| UserTwoFactor : "2FA"
  User ||--o{ Session : "sessões"
  User ||--o{ EmailChangeRequest : "troca de e-mail"
  User ||--o{ ClinicMember : "vínculos"
  Clinic ||--o{ ClinicMember : "equipe"
  Clinic ||--o{ ClinicInvite : "convites"
  Clinic ||--o{ OwnershipTransfer : "titularidade"
  Clinic ||--o{ TwoFactorRequirement : "exige o 2FA"
  Clinic ||--|| Subscription : "assinatura"
  PriceTable ||--o{ Subscription : "preço aplicado"
  Clinic ||--o{ PriceChange : "mudança de preço"
  PriceTable ||--o{ PriceChange : "preço novo"
  Clinic ||--o{ SeatChange : "mudanças de vagas"
  Clinic ||--o{ StorageBlockChange : "mudanças de espaço extra"
  Clinic ||--o{ Invoice : "faturas"
  Invoice ||--o{ InvoiceItem : "itens"
  Invoice ||--o{ InvoicePayment : "pagamentos"
  LegalDocumentVersion ||--o{ LegalAcceptance : "aceites"
  User ||--o{ LegalAcceptance : "aceita"
  Clinic ||--o{ StoredFile : "arquivos"
  Session }o--o| Clinic : "clínica ativa"
```

O `PendingSignup` fica solto: ele vira `User`, `Clinic`, `ClinicMember`, `Subscription` e `LegalAcceptance` numa única transação, quando o e-mail é confirmado.

### Contas

**`User`** · tipo U. Os colegas de clínica e a plataforma também leem nome, e-mail e celular. É a conta: um login (e-mail) para todas as clínicas da pessoa (RN-ACE-01). A equipe da plataforma fica nesta mesma tabela (decidido em 17/12/2026).
- `name`, `email` (único, em minúsculas), `phone` (celular; é da conta e vale em todas as clínicas, RN-ACE-16), `passwordHash`
- `platformRole` (`SUPER_ADMIN` | `ATTENDANT` | vazio). A equipe da plataforma não tem vínculo com clínicas (RN-ACE-09).
- `theme` (`LIGHT` padrão | `DARK`, RF-ACE-12) e `sidebarCollapsed` (o menu lembra a escolha; vazio enquanto a pessoa não escolhe)
- `teamView`, `servicesView` e `clinicsView` (`CARDS` padrão | `TABLE`): como a pessoa vê a equipe em Usuários, o catálogo de serviços e, na plataforma, a lista de clínicas
- `patientsView` (`TABLE` padrão | `PREVIEW`): como a pessoa vê a lista de pacientes
- Segurança, como no DaskFinances:
  - `emailVerifiedAt`;
  - `mustChangePassword` e `tempPasswordExpiresAt` (senha temporária de 24 h, RF-ACE-05);
  - `passwordChangedAt`;
  - o bloqueio por 5 falhas (30 min) não fica nesta tabela: ele é por conta e IP, na memória da API (decidido em 22/12/2026);
  - `passwordResetTokenHash` e `passwordResetExpiresAt` (1 h, uso único).
- `photoVersion`, `photoMimeType` e `photoSizeBytes`: a foto da conta. Fica aqui, e não no `StoredFile`, porque o RLS da `User` já diz quem a vê, e ela não conta na cota
- `isActive` (usado na equipe da plataforma; na clínica, quem é desativado é o vínculo), `lastLoginAt`, `lastSeenAt`

**`UserTwoFactor`** · tipo U. Igual ao do DaskFinances: `secretEncrypted`, `enabledAt`, `lastUsedStep`, `recoveryCodeHashes` (10, de uso único), `recoveryCodesGeneratedAt`, e `resetById` e `resetReason`, para quando um dono desliga o 2FA de alguém da equipe (RF-ACE-07).

**`Session`** · tipo U. Igual à do DaskFinances (`tokenHash` com rotação, `persistent` para o "manter conectado", `expiresAt`, `lastActivity`, `revokedAt`, aparelho, IP e `notMeTokenHash`), mais:
- `activeClinicId`: a clínica escolhida depois do login, trocada sem sair (RF-ACE-03);
- `supportAccessId`: preenchido quando a sessão é de um "ver como" (Grupo 5);
- `twoFactorDue`: a clínica já exigia o 2FA quando a pessoa entrou ou abriu a página (RN-ACE-17);
- `signInMethod`, `passwordFailures` e `codeFailures`: como a pessoa entrou e quantas vezes errou, para a auditoria da clínica que ela abrir.

**`EmailChangeRequest`** · tipo U. Troca de e-mail com código (RN-ACE-12 e RN-ACE-16).
- `userId`, `previousEmail`, `newEmail`, `codeHash`, `attempts`, `expiresAt` (15 min), `sendCount`, `lastSentAt`
- `requestedById` e `requestedClinicId`: quem pediu e em qual clínica, quando foi um dono. Na troca feita pelo suporte, quem pediu é o super admin. Vazios, a própria pessoa pediu
- `confirmTokenHash`: o link de 24 horas da troca pelo suporte, no lugar do código. Cada troca tem um ou outro. O motivo e como a identidade foi confirmada ficam na auditoria da plataforma
- `confirmedAt`, `canceledAt`, `undoneAt`, `confirmedIp`, `confirmedBrowser`, `confirmedOs`, `notMeTokenHash`, `notMeExpiresAt`. Até a confirmação, a pessoa continua entrando com o e-mail antigo.

**`PendingSignup`** · tipo T. O cadastro pelo site antes da confirmação do e-mail (RF-PLT-01), numa tabela própria (decidido em 17/12/2026).
- `email`, `name`, `passwordHash`, `clinicName`, `seats`, `acceptedVersionIds` (os 3 documentos aceitos), `ip`, `userAgent`, `createdAt`. O `couponCode` e o `referralCode` entram com os cupons.
- `codeHash`, `codeAttempts`, `codeExpiresAt` (15 min, 5 tentativas), `linkTokenHash`, `linkExpiresAt` (24 h)
- `emailTaken`: o e-mail já tinha conta. A linha existe para a tela responder igual, mas não vira conta, e o e-mail enviado avisa que a conta existe.
- A linha é apagada ao confirmar ou quando o link vence. A contagem dos envios fica na memória da API (decidido em 22/12/2026).
- A tela segue igual, e o cadastro nunca revela quem tem conta.

### Clínica e equipe

**`Clinic`** · tipo CP. A clínica; os dados vêm do cadastro e de Configurações › Dados da clínica (RF-CFG-01).
- `name`, `slug` (o nome no link, único), `type` (`ClinicType`, vazio no cadastro pelo site: estética facial e corporal, harmonização facial, estética corporal, micropigmentação e sobrancelhas, depilação a laser, dermatologia estética, outro)
- `createdById`: o super admin que criou a clínica. Vazio, ela veio do cadastro pelo site
- `documentType` (`CPF` | `CNPJ`), `document` (o CNPJ pode ter letras), `phone` (um só, que é também o WhatsApp), `instagram` (só o nome de usuário, sem o `@`), endereço (`postalCode`, `street`, `number`, `complement`, `district`, `city`, `state`), `timezone` (padrão `America/Sao_Paulo`)
- `brandColor`, `logoFileId` (vai para `StoredFile`)
- `referralCode` (único, RF-PLT-20)
- `onboardingStep` (o primeiro passo que falta, de 1 a 7) e `onboardingCompletedAt`: o passo a passo inicial (RF-PLT-03)
- `isDemo` (RF-ADM-10 e RN-ADM-01)
- `blockedAt`, `blockedKind` (`FRAUD` | `ABUSE` | `COURT_ORDER`), `blockedReason`, `blockedById`. O bloqueio fica aqui, fora da assinatura, porque ao desbloquear a clínica volta à situação em que estava (RN-ADM-02).
- `storageUsedBytes` (somado a cada envio), `storageExtraBytes` (espaço dado pelo super admin, sem cobrança, RN-PLT-15). A cota é a das vagas, mais os blocos contratados (`Subscription.storageBlocks`), mais o `storageExtraBytes`.
- `lastActivityAt`, `purgedAt` (dados eliminados; a linha fica, por causa das faturas, RN-PLT-09)

**`ClinicSlugChange`** · tipo CP. Cada troca do nome no link: `fromSlug`, `toSlug`, `changedById`, `createdAt` e `reservedUntil`. O nome antigo fica 90 dias reservado para a própria clínica, e cabem 3 trocas em 90 dias (decidido em 25/12/2026).

**`ClinicMember`** · tipo CP. O vínculo de uma pessoa com uma clínica, com o papel (RN-ACE-01). Único por (`clinicId`, `userId`).
- `role` (`OWNER` | `RECEPTION` | `PROFESSIONAL`)
- `isHolder`: o titular. Um índice parcial garante um titular por clínica (RN-ACE-02).
- `alsoAttends`: "Eu também atendo", só do dono (RN-ACE-03)
- Ocupa vaga quem é `PROFESSIONAL` ou tem `alsoAttends`. Isso é calculado, não gravado (RN-PLT-02).
- `isActive`, `deactivatedAt`, `deactivatedById`. Desativar corta o acesso na hora (RN-ACE-08).
- `joinedAt`, `lastAccessAt` (último acesso nesta clínica, para a lista da equipe)
- `checklistDoneItems` e `checklistDismissedAt` (primeiros passos, RF-PLT-12)
- `trialNoticeDismissedUntil`: até quando a pessoa dispensou o quadro do teste (RF-PLT-07)
- O perfil profissional (foto, conselho, cor, grade e serviços) é uma tabela 1:1 com o vínculo, no Grupo 2.

**`MemberPermissionOverride`** · tipo C. Os ajustes de permissão de uma pessoa (RF-ACE-11, RN-ACE-18, decididos em 17/12/2026): `memberId`, `permissionKey` (uma linha da matriz 3.3), `level` (um dos níveis daquela linha), `updatedById`, `updatedAt`. Único por (`memberId`, `permissionKey`).
- Só existe para recepção e profissionais, e nunca para as linhas fixas. A API confere isso.
- Mudar o papel apaga os ajustes da pessoa.
- A permissão que vale é o padrão do papel, trocado pelo ajuste quando ele existe.

**`ClinicInvite`** · tipo CP (era C até 23/12/2026: o painel mostra o convite do titular). O convite por e-mail já com o papel (RF-ACE-04), 7 dias de validade.
- `email`, `name`, `role`, `alsoAttends`
- `becomesHolder`: o convite de dono feito pelo super admin, que cria o titular (RF-ADM-02). Um por clínica (índice parcial)
- Um convite aberto por e-mail em cada clínica (índice parcial)
- `tokenHash`, `status` (`PENDING` | `ACCEPTED` | `CANCELED`; "vencido" é calculado pelo `expiresAt`, e o recusado fica `CANCELED`), `expiresAt`, `sendCount`, `lastSentAt`, `newInviteRequestedAt` ("Pedir um convite novo", RN-ACE-11)
- `invitedById`, `acceptedAt`, `acceptedUserId`, `canceledAt`
- Um convite pendente de profissional ocupa vaga até ser aceito, cancelado ou vencer (RN-PLT-14).

**`UserTourView`** · tipo U. O tour visto, por pessoa e por papel (RN-PLT-11): `userId`, `role`, `seenAt`.

**`OwnershipTransfer`** · tipo C. O pedido de transferência da titularidade (RF-ACE-10), que não vence.
- `fromUserId`, `toUserId`, `status` (`PENDING` | `ACCEPTED` | `DECLINED` | `CANCELED`), `createdAt`, `respondedAt`
- Um pedido aberto por clínica (índice parcial). O último aceito diz desde quando a pessoa é titular.

**`TwoFactorRequirement`** · tipo CP. Um papel que precisa do 2FA para entrar na clínica (RF-ACE-13): `role`, `requiredById`, `createdAt`. Único por (`clinicId`, `role`).
- É uma tabela, e não uma lista na `Clinic`, porque a tela mostra desde quando e quem ligou (23/12/2026). Deixar de exigir apaga a linha, e o histórico fica na auditoria.

### Assinatura e cobrança

**`PriceTable`** · tipo P. Cada versão da tabela de preços (RF-ADM-04). Não é editada: uma tabela nova gera uma linha nova, e assim fica o histórico.
- `baseMonthlyCents` (7990), `seatMonthlyCents` (2290), `semiannualDiscountPct` (10), `annualDiscountPct` (25)
- `number`: o número que a tela mostra, na ordem de criação. `canceledAt` e `canceledById`: a mudança cancelada antes de começar
- Criadas até agora: o número, os preços, os descontos, as duas datas, o cancelamento, o `createdById` e o `createdAt`. As outras colunas entram com a cobrança e com a cota de fotos.
- `storageBaseGb` (2), `storagePerSeatGb` (1), `storageBlockGb` e `storageBlockPriceCents` (RN-PLT-15)
- `paymentInstructions` (chave PIX e texto que aparece em "Meu plano" e na fatura)
- `validFrom` (para as clínicas novas) e `existingClinicsFrom` (para as atuais, com aviso de 30 dias, RN-PLT-12)
- `createdById`, `createdAt`

**`PriceChange`** · tipo CP. A mudança de preço de cada clínica (RN-PLT-12, 23/12/2026): `priceTableId`, `appliesAt`, `notifiedAt`, `appliedAt`, `canceledAt`, `createdAt`. Única por (`clinicId`, `priceTableId`), para o aviso não sair duas vezes.

**`Subscription`** · tipo CP. A assinatura da clínica, uma por clínica.
- `status` (`TRIAL` | `ACTIVE` | `PAST_DUE` | `READ_ONLY` | `CANCELED`). A situação "Bloqueada" fica na `Clinic`.
- `priceTableId`, `cycle` e `nextCycle` (`MONTHLY` | `SEMIANNUAL` | `ANNUAL`; a troca vale na próxima fatura, RF-PLT-15), `seats` (vagas contratadas, no mínimo 1), `storageBlocks` (blocos de espaço extra contratados, RN-PLT-18)
- `trialStartedAt` e `trialEndsAt` (vazios até aceitarem o convite, na clínica criada pelo super admin), `currentPeriodStart`, `currentPeriodEnd`
- `pastDueSince` (tolerância de 7 dias, RN-PLT-05), `readOnlySince`, `proofGraceUntil` ("Já paguei" segura a clínica por até 2 dias úteis, RF-PLT-06)
- `billingDocumentType`, `billingDocument`, `billingEmail` (dados de cobrança, RF-PLT-14)
- `cancelRequestedAt`, `cancelReason`, `cancelReasonText`, `cancelEffectiveAt`, `canceledById`, `purgeAt` (90 dias depois, RN-PLT-09)
- `provider` (`MANUAL`; outro quando houver a integração, RF-PLT-08), `providerRef`
- Criadas até agora: `status`, `priceTableId`, `cycle`, `seats`, as datas do teste e as do período, `pastDueSince`, `readOnlySince`, `cancelEffectiveAt` e `purgeAt`. As outras colunas entram com a cobrança, o cancelamento e a cota de fotos.
- O desconto da clínica e o cupom ficam no Grupo 5 e são lidos na hora de gerar a fatura.

**`SubscriptionNotice`** · tipo C. Os avisos da assinatura já enviados, para nenhum sair duas vezes (23/12/2026): `kind` (`TRIAL_3_DAYS` | `TRIAL_1_DAY` | `READ_ONLY`), `reference` (o prazo a que o aviso se refere), `createdAt`. Único por (`clinicId`, `kind`, `reference`).

**`SeatChange`** · tipo CP. O histórico de cada mudança de vagas. A cobrança precisa dele: a vaga criada no meio do ciclo é cobrada pelo mês cheio, e uma vaga retirada e criada de novo no mesmo ciclo é cobrada uma vez só (RN-PLT-10).
- `fromSeats`, `toSeats`, `source` (`OWNER` | `PLATFORM`), `changedById`, `reason` (obrigatório quando é a plataforma), `createdAt`

**`StorageBlockChange`** · tipo CP. O histórico de cada mudança dos blocos de espaço extra (RF-PLT-17, RN-PLT-18, decidido em 17/12/2026). A cobrança segue a das vagas e usa este histórico do mesmo jeito: `fromBlocks`, `toBlocks`, `changedById`, `createdAt`.

**`Invoice`** · tipo CP, só para o super admin. Na clínica, só os donos veem.
- `number` (único), `kind` (`CYCLE` | `FIRST_TRIAL` | `ONE_OFF`), `status` (`OPEN` | `PAID` | `CANCELED`). "Vencida" é calculado pelo `dueAt`.
- `periodStart`, `periodEnd`, `issuedAt` (7 dias antes do vencimento), `dueAt`
- `subtotalCents`, `cycleDiscountCents`, `specialDiscountCents` (cupom ou desconto da clínica, vale o maior, RN-PLT-13), `creditCents` (indicações), `totalCents`, `amountPaidCents` (aceita pagamento parcial)
- `paidAt`, `canceledAt`, `cancelReason`, `proofSentAt` e `proofTicketId` ("Já paguei" abre um chamado, Grupo 5), `priceTableId`, `createdById`
- A fatura não é editada: o super admin cancela e gera outra (RF-ADM-05). A 1ª fatura da clínica em teste (`FIRST_TRIAL`) é a exceção: ela acompanha as mudanças de vagas e de ciclo até ser paga (RF-PLT-06).

**`InvoiceItem`** · tipo CP. `kind` (`BASE` | `SEAT` | `SEAT_PRORATED` | `ADDON` | `ADDON_PRORATED` | `ONE_OFF`). O bloco de espaço extra é um `ADDON`., `description`, `quantity`, `unitCents`, `totalCents`.

**`InvoicePayment`** · tipo CP. O pagamento de uma fatura da plataforma, registrado à mão pelo super admin: `amountCents`, `paidAt`, `method` (`PIX` | `BOLETO` | `TRANSFER` | `CARD`), `note`, `registeredById`.

### Documentos e arquivos

**`LegalDocumentVersion`** · tipo P. Cada versão de um documento (RF-ADM-14).
- `kind` (`TERMS_OF_USE` | `PRIVACY_POLICY` | `DATA_PROCESSING_AGREEMENT` | `LINK_PRIVACY_POLICY`), `version`, `body`, `changeSummary`, `changeItems` (a lista do que mudou, cada item com título e texto), `isProvisional` (mostra a faixa de texto provisório), `effectiveAt`, `createdById`, `updatedAt` e `updatedById` (a agendada editada)
- Uma versão nova é exigida no próximo acesso de quem precisa aceitá-la (RN-PLT-16). O acesso é a entrada ou a abertura da página, marcada no `Session.openedAt`.

**`LegalAcceptance`** · tipo CP. O aceite de uma pessoa (RF-PLT-19): `versionId`, `userId`, `clinicId` (a clínica em nome de quem aceitou; no contrato de tratamento de dados, é a do titular), `acceptedAt`, `ip`, `userAgent`. O aceite da política do link pela paciente fica no Grupo 2, junto com o paciente.

**`StoredFile`** · tipo C, e CC nos arquivos de conteúdo clínico (fotos de paciente, termos assinados). Todo arquivo enviado fica guardado em disco e só é entregue pela API. No "ver como", o banco não devolve os arquivos clínicos.
- `kind` (logo, capa, foto de paciente, termo assinado, anexo…), `storageKey`, `originalName`, `mimeType`, `sizeBytes`
- `countsTowardQuota`: os anexos de chamado e os ZIPs de exportação não contam (RN-PLT-15)
- `uploadedById`, `createdAt`, `deactivatedAt`
- Criadas até agora: `kind` (só o logo), `storageKey`, `mimeType`, `sizeBytes`, `countsTowardQuota`, `uploadedById` e `createdAt`. A foto da conta fica na `User`.

### Ficam em outros grupos, mas o núcleo depende deles

- **Grupo 2:** perfil profissional, configurações da clínica, aceite da política do link pela paciente.
- **Grupo 5:**
  - auditoria da clínica e da plataforma;
  - notificações do sino;
  - acesso de suporte (`SupportAccess`);
  - cupons e desconto da clínica;
  - indicações e créditos;
  - chamados (o "Já paguei");
  - equipe da plataforma (convites);
  - limites de tentativas (`RateLimitHit`, do DaskFinances).

---

## Grupo 2 · Cadastros e agenda

Cobre Configurações, Profissionais, Serviços, Pacientes, Agenda e Link público. Ficam em outros grupos:
- **Grupo 3:** os modelos de ficha e de termos (RF-CFG-09), as contraindicações do serviço (RF-SRV-11), o termo vinculado ao serviço (RF-SRV-08), a anamnese e o termo pelo link.
- **Grupo 4:** as formas de pagamento, as taxas, as comissões, as metas, os insumos e os pacotes no link.

### Diagrama

```mermaid
erDiagram
  Clinic ||--|| ClinicSettings : "configurações"
  Clinic ||--o{ BusinessHours : "funcionamento"
  Clinic ||--o{ ClinicClosure : "feriados e recessos"
  NationalHoliday ||--o{ ClinicClosure : "decisão da clínica"
  Clinic ||--o{ MessageTemplate : "modelos de mensagem"
  ClinicMember ||--o| ProfessionalProfile : "perfil profissional"
  ProfessionalProfile ||--o{ WorkSchedule : "grade"
  ProfessionalProfile ||--o{ ProfessionalService : "faz"
  Service ||--o{ ProfessionalService : "feito por"
  ServiceCategory ||--o{ Service : "categoria"
  Patient ||--o{ PatientGuardian : "responsáveis"
  Patient ||--o{ PatientTagAssignment : "etiquetas"
  PatientTag ||--o{ PatientTagAssignment : "usada em"
  Patient ||--o{ Appointment : "agendamentos"
  ProfessionalProfile ||--o{ Appointment : "atende"
  Appointment ||--o{ AppointmentService : "serviços"
  Service ||--o{ AppointmentService : "agendado em"
  Appointment ||--o{ AppointmentStatusChange : "situações"
  AppointmentSeries ||--o{ Appointment : "recorrência"
  Appointment ||--o{ AppointmentResource : "sala ou equipamento"
  Resource ||--o{ AppointmentResource : "reservado em"
  ProfessionalProfile ||--o{ ScheduleBlock : "bloqueios"
  Appointment ||--o| PostCareFollowUp : "pós-atendimento"
  Appointment ||--o| SatisfactionSurvey : "pesquisa"
  Patient ||--o{ WaitlistEntry : "lista de espera"
  Patient ||--o{ LinkPrivacyAcceptance : "aceite do link"
  Patient ||--o{ MessageLog : "mensagens enviadas"
  Patient ||--o{ PatientMerge : "junções"
  Clinic ||--o{ DataImport : "importações"
  Clinic ||--o{ PublicLinkToken : "links públicos"
```

### Configurações

**`ClinicSettings`** · tipo C, uma por clínica. Os parâmetros simples de Configurações, cada um com o padrão da especificação. Toda mudança vai para a auditoria, com o antes e o depois (RN-CFG-04). Criada até agora só com o `arrivalAlertMinutes`; cada parâmetro entra com a sua funcionalidade.
- **Atendimento:**
  - `evaluationCharged` e `evaluationDeductible` (RF-CFG-06);
  - `arrivalAlertMinutes` (15, de 5 a 60, RF-CFG-14).
- **Dinheiro:**
  - `receptionDiscountLimitPct` (RF-CFG-05);
  - `cashRegisterMode` (`SINGLE` | `PER_PROFESSIONAL`, RF-CFG-08);
  - `commissionBase` (`PAID` | `NET`) e `commissionPayDay` (5, RF-CFG-12 e 15);
  - `cashFlowOpeningBalanceCents`;
  - `giftCardValidityMonths` (12, RF-CFG-19).
- **Dinheiro parado** (RF-CFG-13):
  - `inactivePatientDays` (90);
  - `stalledPackageDays` (30);
  - `openQuoteReminderDays` (5).
- **Faltas** (RF-CFG-16):
  - `noShowThreshold` (2) e `noShowWindowMonths` (6);
  - `noShowFeeEnabled` (desligada) e `noShowFeeCents`.
- **Outros:**
  - `stockEnabled` (desligado, RN-ATD-06) e `stockExpiryAlertDays` (60);
  - `calendarFeedEnabled` (ligada, RF-CFG-18);
  - `deletionRequestDeadlineDays` (15, RN-PAC-08).
- **Link público** (RF-CFG-07, RN-LNK-02 a 04):
  - `onlineBookingMode` (`DIRECT` | `REQUEST`);
  - `minAdvanceMinutes` (120);
  - `maxDaysAhead` (60);
  - `maxFutureBookingsPerCpf` (12);
  - `cancelDeadlineHours` (24).
- **Textos e apresentação do link** (RF-LNK-07 e 08):
  - `cancellationPolicyText` e `afterBookingInstructions`;
  - `aboutText`, `coverFileId`, `googleReviewUrl`. O Instagram fica na `Clinic`.

**`BusinessHours`** · tipo C. O horário de funcionamento (RF-CFG-02), com uma linha por intervalo: `weekday`, `opensAt`, `closesAt` (horas locais, em texto `HH:MM`; o dia 1 é segunda). Até 2 linhas no mesmo dia permitem fechar no almoço. Uma clínica nova abre de segunda a sexta, das 08:00 às 18:00.

**`NationalHoliday`** · tipo P. A lista dos feriados nacionais (`date`, `name`), mantida pela plataforma e já cadastrada de 2026 a 2036.

**`ClinicClosure`** · tipo C. Os dias em que a clínica fecha (RF-CFG-03):
- `kind` (`NATIONAL_HOLIDAY` | `LOCAL_HOLIDAY` | `RECESS`), `name`, `startDate`, `endDate` (`@db.Date`), `isClosed`;
- `scope` (`MUNICIPAL` | `STATE`), só no feriado local;
- `nationalHolidayId`, quando é a decisão da clínica sobre um feriado nacional. Sem linha, a clínica fecha nele;
- antes de salvar, o sistema mostra os agendamentos que ficam de fora (RN-CFG-03).

**`MessageTemplate`** · tipo C. Os modelos de mensagem editáveis (RF-WPP-02), com as variáveis `{paciente}`, `{data}`, `{hora}`, `{profissional}` e `{link}`.
- `key`: o uso de cada modelo. Pode ser confirmação, lembrete, orientações, link do agendamento, orçamento, pós-atendimento, termo para assinar, horários livres, pesquisa, aniversário ou troca de profissional.
- `name`, `body`, `isActive`.
- Cada clínica começa com os modelos padrão.

### Profissionais

**`ProfessionalProfile`** · tipo C. O perfil de quem tem agenda (RF-PRO-01), ligado 1:1 ao `ClinicMember`. O agendamento aponta para este perfil.
- `memberId` (único), `displayName`, `specialty`, `council` (o registro no conselho, num texto só, como "CRBM 12345/SP"), `photoFileId`
- `color`: uma cor da paleta, com o par do tema escuro (RN-ACE-15). Duas pessoas podem ter a mesma
- `showOnline` (RF-PRO-04): começa desligado
- `preferredRoomId` (RF-PRO-06): a sala preferida, opcional (ainda não existe no banco: entra com as salas)
- `isActive`: segue o vínculo e a vaga. Se o dono desliga o "Eu também atendo", o perfil fica inativo, e o histórico continua apontando para ele. Ao voltar, o perfil volta como estava, também o link (decidido em 25/12/2026).

**`WorkSchedule`** · tipo C. A grade (RF-PRO-02), com uma linha por intervalo: `professionalId`, `weekday`, `opensAt`, `closesAt`. Ela fica sempre dentro do `BusinessHours`: quando o horário da clínica diminui, a parte de fora é cortada de vez.

**`ProfessionalService`** · tipo C. Os serviços que a profissional faz (RF-PRO-03, RN-PRO-01), com o preço e a duração dela, quando são diferentes dos do serviço (RN-SRV-04): `professionalId`, `serviceId`, `priceCents`, `durationMinutes`. A versão própria do protocolo (RN-SRV-05) fica em `protocolSteps` (JSON, vazio quando ela usa o da clínica), com `protocolUpdatedAt` e `protocolUpdatedById`. O `protocolSeenSteps` guarda o protocolo da clínica na última conferência. Desmarcar o serviço desliga o `isActive` e guarda os valores e a versão.

### Serviços

**`ServiceCategory`** · tipo C. As categorias (Facial, Corporal, Injetáveis, Capilar e Outros): `name` e `sortOrder`. Toda clínica tem sempre as 5, e só o nome muda (decidido em 25/12/2026). O nome é único na clínica.

**`Service`** · tipo C. O catálogo (RF-SRV-01 a 12). O serviço nunca é excluído, só inativado (RN-SRV-02).
- `kind` (`CONSULTATION` | `PROCEDURE`) e `consultationKind` (`EVALUATION` | `RETURN` | `OTHER`)
- `name` (único na clínica, contando os inativos e sem contar acentos nem maiúsculas), `categoryId`, `durationMinutes`, `priceCents`, `color`
- `prepMinutes`, `waitStartMinutes` e `waitDurationMinutes` (RF-SRV-03)
- `preInstructions` e `postInstructions` (RF-SRV-04)
- `protocolSteps` (JSON: a lista de passos em ordem, cada um com o seu texto e um id que não muda), `protocolUpdatedAt` e `protocolUpdatedById` (RF-SRV-10, decidido em 17/12/2026). O protocolo fica guardado quando o procedimento vira consulta
- `showOnline` e `showPriceOnline` (RF-SRV-05). Por padrão, só as avaliações aparecem no link (RN-LNK-01).
- `returnAfterDays` (RF-SRV-06), `suggestedSessions` (RF-SRV-07), `postCareAfterDays` (RF-SRV-12; vazio quando está desligado; ainda não existe no banco)
- `isActive` e `deactivatedAt`. O inativo sai do link, e reativar não o devolve

### Pacientes

**`Patient`** · tipo C. O cadastro (RF-PAC-01 a 14). A mesma pessoa em duas clínicas tem dois cadastros (RN-PAC-03).
- `number`: sequencial por clínica. É o "nº N" do "Paciente anonimizado nº N" (RN-PAC-04).
- `name` e `phone`: o celular próprio, obrigatório. Só o menor com responsável pode ficar sem, e o contato é o do responsável
- `searchName`: o nome sem acento e em minúsculas, para a busca e a ordem. O banco preenche
- `cpf`: opcional e válido. É único dentro da clínica, por um índice parcial (RN-PAC-01).
- `birthDate` (`@db.Date`), `sex` (`FEMALE` | `MALE` | `OTHER`), `email`, `zipCode` e `address`
- `origin` (`INSTAGRAM` | `REFERRAL` | `GOOGLE` | `WALK_IN` | `ONLINE_BOOKING` | `OTHER`), `notes`
- `allergies` e `contraindications` (listas de opções fixas) e `otherAllergies` (texto), mostradas em destaque
- `createdVia` (`QUICK` | `FULL`) e `createdById`
- `referredByPatientId` ou `referredByName` (RF-PAC-12)
- `noPromotions`, `noPromotionsAt` e `noPromotionsById` (vazio quando foi a paciente, pelo link; RN-PAC-10)
- `noPromotionsVia` (`IN_PERSON` | `WHATSAPP` | `PHONE`): como foi o pedido, se informado
- `notesEditedAt` e `notesEditedById`: a última edição das observações
- "Faltosa" é calculada pelas faltas no período (RN-AGE-10). `noShowTagClearedAt` e `noShowTagClearedReason` guardam quando a equipe tirou a etiqueta: só contam as faltas depois disso.
- `isPreRegistration` (pré-cadastro criado pelo link, RN-LNK-05)
- `isActive`, `deactivatedAt`, `anonymizedAt`, `deletionRequestedAt` (pedido de exclusão, RN-PAC-08)

**`PatientGuardian`** · tipo C. O responsável legal do menor (RF-PAC-03, RN-PAC-07).
- `patientId`, `name`, `cpf`, `phone`, `relationship` (`MOTHER` | `FATHER` | `GRANDPARENT` | `LEGAL_GUARDIAN` | `OTHER`)
- `guardianPatientId`, quando o responsável também é paciente. O nome, o CPF e o celular acompanham o cadastro dele
- `endedAt`: preenchido quando a pessoa troca de responsável ou quando a data de nascimento passa a ser a de um maior. Só um fica sem ela. Aos 18 anos, o responsável deixa de ser exigido, pela data, e continua no histórico

**`PatientTag`** e **`PatientTagAssignment`** · tipo C. As etiquetas livres da clínica (`name`) e a ligação delas com os pacientes. "Faltosa" e "Não quer promoções" não são etiquetas livres: são calculadas ou têm campo próprio.

**`PatientMerge`** · tipo C. A junção de duplicados (RN-PAC-06):
- `keptPatientId`, `mergedPatientId`, `mergedById`, `mergedAt`;
- `movedRecords`: a lista dos registros movidos, por tabela, que permite desfazer em até 7 dias;
- `undoneAt`, `undoneById`.

**`DataImport`** · tipo C. Cada importação por planilha (RF-PAC-10, RF-PCT-06):
- `kind` (`PATIENTS` | `SERVICES` | `PACKAGE_BALANCES`), `fileName`;
- `undoneAt` e `undoneById`: só nos saldos de pacotes, em até 7 dias (RN-PCT-08);
- `totalRows`, `importedRows`, `errorRows`, `errorReportFileId`;
- `importedById`.

**`LinkPrivacyAcceptance`** · tipo C. O aceite da política de privacidade do link pela paciente (RN-LNK-13): `patientId`, `versionId` (`LegalDocumentVersion`), `appointmentId`, `acceptedAt`, `ip`, `userAgent`.

A exportação dos dados de um paciente (RF-PAC-08) não tem tabela própria. Ela gera um ZIP temporário, e o registro fica na auditoria.

### Agenda

**`Appointment`** · tipo C. O agendamento (RF-AGE-03 a 11).
- `patientId`, `professionalId`, `startsAt` e `endsAt` (UTC), `occupiedUntil` (com o tempo de preparo, RN-AGE-01)
- `status` (`REQUESTED` | `SCHEDULED` | `CONFIRMED` | `ARRIVED` | `IN_PROGRESS` | `FINISHED` | `NO_SHOW` | `CANCELED`). As mudanças permitidas estão na RN-AGE-07.
- `source` (`STAFF` | `ONLINE` | `PACKAGE_LINK`), `notes`, `createdById`, `seriesId`
- Confirmações explícitas, registradas na auditoria (RN-AGE-02 e 03):
  - `isOverbooking` (encaixe);
  - `outsideHours` (fora da grade ou do horário de funcionamento);
  - `overBlock` (sobre um bloqueio).
- `confirmedAt` e `confirmedVia` (`STAFF` | `PATIENT_LINK`), `arrivedAt`, `startedAt`, `finishedAt`
- `canceledAt`, `canceledBy` (`CLINIC` | `PATIENT`), `cancelReason`, `canceledById`
- `attentionReason` (`OUTSIDE_HOURS` | `INACTIVE_PROFESSIONAL` | `CLOSURE`) e `attentionSince`: o destaque para remarcar (RN-CFG-03, RN-PRO-03, RF-AGE-11), gravado pela mudança que o causou
- A remarcação muda o mesmo registro. O horário anterior fica no `AppointmentStatusChange` e na auditoria.

**`AppointmentService`** · tipo C. Cada serviço do agendamento, em sequência (RN-AGE-01).
- `serviceId` e `sortOrder`
- `priceCents` e `durationMinutes`: já com o valor da profissional, e o preço pode mudar no atendimento (RN-SRV-01)
- `prepMinutes`, `waitStartMinutes` e `waitDurationMinutes`: copiados do serviço na hora de agendar, para uma mudança no serviço não mexer na agenda já marcada
- `returnOfId`: o procedimento de origem de um retorno, que pode ter valor zero (RN-SRV-03)
- `packageSessionId`: a sessão de pacote que esse serviço usa (Grupo 4)

**`AppointmentStatusChange`** · tipo C. O histórico das situações:
- `fromStatus`, `toStatus`;
- `via` (`STAFF` | `PATIENT_LINK` | `SYSTEM`), `changedById`, `reason`, `createdAt`;
- `previousStartsAt` e `previousProfessionalId`, quando foi uma remarcação.

As faltas da etiqueta "Faltosa", o "desfazer engano" e os relatórios de faltas saem daqui.

**`ScheduleBlock`** · tipo C. Os bloqueios (RF-AGE-06): `professionalId` (vazio quando é a clínica toda), `startsAt`, `endsAt`, `reason`, `createdById`, `canceledAt`.

**`AppointmentSeries`** · tipo C. A recorrência (RF-AGE-13): `frequency`, `interval`, `count` ou `until`, `createdById`. Os agendamentos da série apontam para ela.

**`Resource`**, **`ServiceResource`** e **`AppointmentResource`** · tipo C. As salas e os equipamentos (RF-AGE-12). O funcionamento foi decidido em 17/12/2026: o serviço diz o que usa, e a recepção pode trocar.
- `Resource`: `name`, `kind` (`ROOM` | `EQUIPMENT`), `quantity` (só nos equipamentos; nas salas é sempre 1), `isActive`. Fica em Configurações › Salas e equipamentos (RF-CFG-20).
- `ServiceResource`: o que cada serviço usa.
  - Quando o serviço lista salas, qualquer uma delas serve.
  - Quando lista equipamentos, todos são necessários.
- `AppointmentResource`: o que cada agendamento reserva.
  - Ao agendar, o sistema escolhe uma sala livre entre as do serviço, começando pela sala preferida da profissional, e reserva os equipamentos.
  - O dono, a recepção e a profissional, na própria agenda, podem trocar a sala.
  - `startsAt` e `endsAt` guardam quanto tempo o recurso fica ocupado: a sala inclui o tempo de preparo, e o equipamento não (RN-AGE-16).
  - Uma sala não pode ter dois agendamentos ao mesmo tempo, e um equipamento não pode passar da sua quantidade. Passar disso pede a confirmação do encaixe.
- As regras completas foram decididas em 17/12/2026 (RF-AGE-12, RN-AGE-16). As telas ainda não existem no mockup: Configurações › Salas e equipamentos, o campo "Usa" no serviço, a sala no agendamento e o filtro na agenda. O mockup espera a autorização do usuário.

**`WaitlistEntry`** · tipo C. A lista de espera (RF-AGE-14, RN-AGE-17, decidida em 17/12/2026).
- `patientId`, `serviceId`, `professionalId` (vazio quando é "qualquer uma")
- `weekdays` e `periods` (`MORNING` | `AFTERNOON` | `EVENING`): o que serve para ela
- `waitUntil` (opcional) e `expiresAt`: sem prazo, a linha vence em 60 dias
- `note`, `source` (`STAFF` | `PUBLIC_LINK`), `createdById` (vazio quando veio pelo link)
- `lastOfferedAt` e `lastOfferedById`: a última vez que alguém ofereceu uma vaga
- `resolvedAt`, `resolution` (`SCHEDULED` | `GAVE_UP` | `ELSEWHERE` | `EXPIRED` | `OTHER`), `resolutionNote`, `appointmentId` (quando foi agendada)

**`PostCareFollowUp`** · tipo C. A fila de pós-atendimento (RF-AGE-17, RN-AGE-15).
- `appointmentId`, `patientId`, `professionalId`, `dueDate`
- `sentAt`, `sentById`, `sentAutomatically`
- `outcome` (`OK` | `COMPLAINT`), `complaintNote`, `resolvedAt`
- `expiresAt`: a linha sai da fila depois de 3 dias

A fila de confirmações, a lista de faltas e as solicitações pendentes não têm tabela: são consultas sobre o `Appointment`.

### Link público e mensagens

**`PublicLinkToken`** · tipo T. Os links públicos secretos, de todos os grupos, numa tabela só.
- `tokenHash`, `clinicId`
- `kind`: `APPOINTMENT` (RN-LNK-08), `SURVEY`, `CONSENT` (Grupo 3), `QUOTE` (Grupo 4) ou `CALENDAR_FEED` (RN-AGE-14)
- `targetId`, `expiresAt`, `revokedAt`, `lastUsedAt`
- A rota pública acha o token aqui, sem saber a clínica, e só então grava o `app.clinic_id` daquela clínica para ler o resto. A página da clínica, aberta pelo nome no link, acha a clínica pelo `Clinic.slug`.

**`SatisfactionSurvey`** · tipo C. A pesquisa de satisfação (RF-LNK-10, RN-LNK-17), uma por atendimento:
- `appointmentId` (único), `patientId`, `professionalId`;
- `sentAt`, `sentById`;
- `rating` (1 a 5), `comment` (até 500 caracteres), `answeredAt`.

O link vale 7 dias, pelo `PublicLinkToken`.

**`MessageLog`** · tipo C. Cada mensagem enviada a uma paciente. As filas mostram, a partir dele, o que já foi enviado e por quem.
- `patientId`, `appointmentId`, `templateKey`
- `channel` (`WHATSAPP_MANUAL`, pelo botão `wa.me` | `WHATSAPP_API`, na fase das integrações | `EMAIL`)
- `sentById` (vazio quando foi automático), `sentAt`

**Limites do link** (RN-LNK-03, 07 e 11): o limite por CPF é uma contagem dos agendamentos futuros. As tentativas por IP e por celular e a pausa de 15 minutos usam o `RateLimitHit` (Grupo 5).

---

## Grupo 3 · Atendimento e ficha

Cobre os modelos de ficha e de termos, a ficha de saúde (anamnese), a avaliação, o plano, a evolução, as medidas, as fotos, os alertas de contraindicação e os termos assinados.

**O atendimento é o próprio agendamento.** Iniciar e finalizar mudam o `Appointment` (Grupo 2), e cada serviço do agendamento (`AppointmentService`) recebe a sua evolução. Finalizar gera a cobrança (Grupo 4) e dá baixa nos insumos quando o estoque está ligado (Grupo 4).

**Quem vê a ficha** (RN-ATD-01) é uma regra da API: o dono vê tudo; a profissional, só as pacientes que atendeu ou que têm horário com ela; a recepção, nunca. As tabelas de conteúdo clínico são do tipo **CC**, e no "ver como" o banco não devolve nada delas.

### Diagrama

```mermaid
erDiagram
  FormTemplate ||--o{ FormTemplateVersion : "versões"
  ServiceCategory ||--o{ FormTemplate : "modelo da categoria"
  Patient ||--o| Anamnesis : "ficha de saúde"
  Anamnesis ||--o{ AnamnesisRevision : "versões"
  FormTemplateVersion ||--o{ AnamnesisRevision : "respondida em"
  Patient ||--o{ ChartEntry : "avaliações e evoluções"
  AppointmentService ||--o{ ChartEntry : "evolução da sessão"
  ChartEntry ||--o{ ChartEntryRevision : "versões"
  FormTemplateVersion ||--o{ ChartEntry : "preenchida em"
  Patient ||--o{ TreatmentPlan : "planos"
  TreatmentPlan ||--o{ TreatmentPlanItem : "serviços e sessões"
  Patient ||--o{ BodyMeasurement : "medidas"
  Patient ||--o{ ClinicalPhoto : "fotos"
  StoredFile ||--o| ClinicalPhoto : "arquivo"
  Service ||--o{ ServiceContraindication : "contraindicações"
  Appointment ||--o{ ContraindicationOverride : "confirmações"
  ConsentTemplate ||--o{ ConsentTemplateVersion : "versões"
  Service ||--o{ ServiceConsent : "termos do serviço"
  ConsentTemplate ||--o{ ServiceConsent : "usado em"
  Patient ||--o{ ConsentRequest : "termos pedidos"
  ConsentRequest ||--o| ConsentSignature : "assinatura"
  ConsentTemplateVersion ||--o{ ConsentSignature : "texto assinado"
```

### Modelos

**`FormTemplate`** e **`FormTemplateVersion`** · tipo C. Os modelos de ficha (RF-ATD-09, RF-CFG-09).
- `FormTemplate`:
  - `kind` (`ANAMNESIS` | `EVALUATION` | `EVOLUTION`) e `name`;
  - `categoryId`: a avaliação e a evolução têm um modelo por categoria de serviço, escolhido sozinho pelo serviço do agendamento. A anamnese tem um só por clínica, sem categoria.
- `FormTemplateVersion`:
  - `version`, `fields` (JSON), `createdById`, `createdAt`;
  - cada campo do `fields` tem uma `key` estável, um rótulo, um tipo (texto, número, sim/não, opções, várias opções, áreas do corpo…), as opções e se é obrigatório;
  - editar um modelo cria uma versão nova, e a ficha já preenchida fica na versão em que foi feita (RN-CFG-04);
  - a `key` atravessa as versões. É por ela que funcionam o alerta de contraindicação e o "copiar da sessão anterior" (RN-ATD-07).
- Cada clínica começa com os modelos padrão do tipo dela.

**`ServiceContraindication`** · tipo C. As respostas da anamnese que geram alerta para um serviço (RF-SRV-11, RN-ATD-08).
- `serviceId`, `fieldKey` (a pergunta da anamnese), `matchValues` (as respostas que disparam o alerta)
- `level` (`ATTENTION` | `CONTRAINDICATED`), `message`
- Os serviços do passo a passo inicial já vêm com sugestões conforme o tipo de clínica.

**`ConsentTemplate`** e **`ConsentTemplateVersion`** · tipo C. Os modelos de termo (RF-ATD-12).
- `ConsentTemplate`: `name`, `kind` (`PROCEDURE` | `IMAGE_USE`), `isActive`.
- `ConsentTemplateVersion`: `version`, `body`, `createdById`, `createdAt`. Mudar o texto cria uma versão nova.

**`ServiceConsent`** · tipo C. O termo ligado ao serviço (RF-SRV-08, RF-ATD-14): `serviceId`, `consentTemplateId`, `isRequired`, `validity` (`ONCE` | `UNTIL_TEXT_CHANGES`, o padrão, | `EVERY_SESSION`).

### Ficha

**`Anamnesis`** e **`AnamnesisRevision`** · tipo CC. A ficha de saúde da paciente, uma só por paciente e sempre atualizada (decidido em 17/12/2026).
- `Anamnesis`: `patientId` (único) e `currentRevisionId`.
- `AnamnesisRevision`:
  - `templateVersionId`, `answers` (JSON, pelas `key` dos campos);
  - `source` (`PATIENT_LINK` | `PATIENT_MODE` | `STAFF`), `filledById` (vazio quando foi a paciente), `filledByGuardian` (no menor, quem preenche e declara é o responsável), `appointmentId`, `createdAt`.
- Na consulta seguinte, o link mostra as respostas anteriores para a paciente revisar. Ela corrige pelo link até o atendimento começar; depois, só a profissional altera (RF-LNK-05).
- Cada envio ou correção é uma revisão nova, então o histórico fica completo.

**`ChartEntry`** e **`ChartEntryRevision`** · tipo CC. A avaliação (RF-ATD-03) e a evolução de cada sessão (RF-ATD-05), as duas feitas pelos modelos.
- `ChartEntry`:
  - `kind` (`EVALUATION` | `EVOLUTION`);
  - `patientId`, `appointmentId`, `appointmentServiceId`, `serviceId`;
  - `templateVersionId`, `data` (JSON com as respostas: áreas, produto, lote, quantidade, intercorrências, orientações dadas…), `authorId`, `createdAt`;
  - `copiedFromEntryId` e `copiedFieldKeys`: os campos que vieram do "copiar da sessão anterior" ficam marcados até a profissional revisar (RF-ATD-13, RN-ATD-07).
- `ChartEntryRevision` guarda o conteúdo anterior a cada edição, com quem alterou e quando (RF-ATD-08). A evolução pode sempre ser editada, mas só por quem a escreveu (RN-ATD-02).

**`TreatmentPlan`** e **`TreatmentPlanItem`** · tipo CC. O plano sugerido na avaliação (RF-ATD-04).
- `TreatmentPlan`: `patientId`, `evaluationEntryId`, `createdById`, `createdAt`.
- `TreatmentPlanItem`: `serviceId`, `sessions`, `notes`.
- O plano pode virar um orçamento, que fica no Grupo 4 e aponta para ele.

**`BodyMeasurement`** · tipo CC. As medidas de cada sessão (RF-ATD-06): `patientId`, `appointmentId`, `measuredAt`, `weightGrams`, `circumferences` (JSON com cada região em milímetros) e `measuredById`. O gráfico da evolução sai daqui.

**`ClinicalPhoto`** · tipo CC. As fotos do atendimento (RF-ATD-07, RN-ATD-03).
- `patientId`, `appointmentId`, `fileId` (`StoredFile`), `thumbnailFileId`
- `area`, `takenAt` (organizadas por data e por área), `uploadedById`, `deactivatedAt`
- A foto chega comprimida pelo navegador, e a miniatura é feita no servidor. As duas contam na cota (RN-PLT-15).
- O antes e depois (RF-ATD-11) escolhe duas fotos daqui. A imagem para divulgação (RF-ATD-15) é montada para baixar e não fica guardada: a montagem vai para a auditoria (RN-ATD-11).

**`ContraindicationOverride`** · tipo CC. A confirmação da profissional diante de um "Contraindicado" (RN-ATD-08): `appointmentId`, `serviceId`, `contraindicationId`, `justification`, `confirmedById`, `confirmedAt`. Também vai para a auditoria.

### Termos

**`ConsentRequest`** · tipo C. Cada termo que a paciente precisa assinar.
- `patientId`, `consentTemplateId`, `appointmentId`, `serviceId`
- `origin` (`APPOINTMENT` | `STANDALONE`, o link avulso enviado pelo WhatsApp, RF-LNK-09)
- `status` (`PENDING` | `SIGNED` | `CANCELED`), `signatureId`
- `deferredAt`, `deferReason`, `deferredById`: o "Assinar depois" ao finalizar sem o termo (RN-ATD-09). Até o termo ser assinado, a profissional vê um aviso.
- `sentAt`, `sentById` (envio do link avulso, que usa o `PublicLinkToken`)
- É do tipo C, e não CC, de propósito: a recepção vê que há um termo pendente e o nome dele, sem o texto (RN-ATD-09), e o painel do dia e a página do paciente listam os pendentes a partir daqui.

**`ConsentSignature`** · tipo CC. O termo assinado (RN-ATD-04, RN-LNK-16).
- `patientId`, `templateVersionId` (a versão exata do texto), `appointmentId`
- `method` (`SCREEN` | `PATIENT_MODE` | `LINK` | `PAPER`)
- `signerName` e `guardianId`: no menor, quem assina é o responsável
- `signatureFileId` (a imagem da assinatura) ou `paperScanFileId` (a foto do termo de papel)
- `collectedById` (vazio quando foi pelo link), `signedAt`, `ip`, `device`, `signedAfterStart` (assinado depois que o atendimento começou)
- `imageUsePermission` (`INTERNAL_ONLY` | `PUBLICITY`), só no termo de uso de imagem. A permissão que vale para a paciente é a do último termo de imagem assinado (RN-ATD-05), e é ela que libera o "Montar para divulgação" (RN-ATD-11).
- **Quando o termo vale** (RN-ATD-09) é calculado pela `validity` do `ServiceConsent`:
  - `ONCE`: existe uma assinatura;
  - `UNTIL_TEXT_CHANGES`: existe uma assinatura da versão atual do texto;
  - `EVERY_SESSION`: existe uma assinatura neste agendamento.

### Sem tabela própria

- **Modo paciente** (RF-ATD-16): é um estado da tela. Para sair, pede a senha de quem entregou o aparelho, e o que a paciente preenche vira `AnamnesisRevision` ou `ConsentSignature` com a origem "modo paciente".
- **Declaração de comparecimento e orientações** (RF-ATD-17): são PDFs gerados na hora, com os horários de "Chegou" e "Finalizado", que podem ser ajustados. Cada declaração emitida vai para a auditoria.

---

## Grupo 4 · Dinheiro

Cobre as formas de pagamento e as taxas, a cobrança e o recebimento, o estorno, o crédito do paciente, o caixa, as contas, o vale-presente, os pacotes, as comissões, as metas, os orçamentos, as listas de contato e o estoque. Todas as tabelas são do tipo **C**.

**Quem vê o quê** é uma regra da API, pela matriz da seção 3.3:
- a recepção cobra, recebe e vê o caixa do dia;
- a profissional vê só os valores dos próprios atendimentos e as próprias comissões;
- os relatórios são do dono.

### Diagrama

```mermaid
erDiagram
  Patient ||--o{ Charge : "cobranças"
  Appointment ||--o| Charge : "cobrança do atendimento"
  Charge ||--o{ ChargeItem : "itens"
  Charge ||--o{ ChargePayment : "recebimentos"
  PaymentMethod ||--o{ ChargePayment : "forma"
  ChargePayment ||--o{ Refund : "estornos"
  Charge ||--o{ DiscountApproval : "desconto acima do limite"
  Patient ||--o{ PatientCreditEntry : "crédito"
  CashSession ||--o{ ChargePayment : "entradas"
  CashSession ||--o{ CashMovement : "retiradas, reforços e saídas"
  CashSession ||--o{ CashCount : "conferência"
  FinancialCategory ||--o{ Bill : "categoria"
  BillRecurrence ||--o{ Bill : "repetição"
  GiftCard ||--o{ ChargePayment : "usado em"
  PackageTemplate ||--o{ PatientPackage : "vendido como"
  Patient ||--o{ PatientPackage : "pacotes"
  PatientPackage ||--o{ PackageSession : "sessões"
  PackageSession ||--o| AppointmentService : "usada em"
  ProfessionalProfile ||--o{ CommissionRule : "regras"
  ProfessionalProfile ||--o{ CommissionEntry : "comissões"
  CommissionPayout ||--o{ CommissionEntry : "pagamento"
  Patient ||--o{ Quote : "orçamentos"
  Quote ||--o{ QuoteItem : "itens"
  Quote ||--o{ QuoteEvent : "histórico"
  Patient ||--o{ ContactListAction : "contatos"
  Product ||--o{ StockLot : "lotes"
  Product ||--o{ StockMovement : "movimentos"
  StockLot ||--o{ StockMovement : "do lote"
  Service ||--o{ ServiceSupply : "insumos"
  Product ||--o{ ServiceSupply : "usado em"
```

### Configuração do dinheiro

**`PaymentMethod`** · as formas de pagamento da clínica (RF-CFG-04).
- `kind` (`CASH` | `PIX` | `DEBIT` | `CREDIT` | `CREDIT_INSTALLMENTS` | `GIFT_CARD` | `PATIENT_CREDIT` | `OTHER`), `name`, `isActive`
- O vale-presente e o crédito do paciente são formas internas: sempre existem e não vão para o caixa como dinheiro.

**`CardFee`** · a tabela de taxas (RF-CFG-11), uma só, sem separar por maquininha: `cardBrand`, `type` (`DEBIT` | `CREDIT`), `installments` (1 a 12), `feeBps`.

**`CommissionRule`** · as regras de comissão (RF-COM-01, RF-PRO-05).
- `professionalId`, `serviceId` (vazio = o percentual geral da profissional)
- `kind` (`PERCENT` | `FIXED`), `percentBps` ou `amountCents`
- A exceção por serviço vale no lugar do percentual geral. Uma regra nova vale para os atendimentos finalizados a partir dela, porque cada comissão guarda a regra usada (RN-CFG-04).

**`RevenueGoal`** · a meta de faturamento do mês (RF-REL-13, RN-REL-07): `professionalId` (vazio = a meta da clínica), `amountCents`, `startsMonth`. A meta se repete todo mês até haver uma linha nova.

### Cobrança e recebimento

**`Charge`** · a cobrança (RF-FIN-01, RF-ATD-10).
- `patientId`, `appointmentId`
- `kind` (`APPOINTMENT` | `PACKAGE_SALE` | `GIFT_CARD_SALE` | `NO_SHOW_FEE` | `PRODUCT_SALE` | `IMPORTED_PACKAGE_BALANCE`). O `IMPORTED_PACKAGE_BALANCE` é o que faltava pagar de um pacote trazido (RN-PCT-08) e não conta no faturamento.
- `status` (`AWAITING_DISCOUNT_APPROVAL` | `OPEN` | `PAID` | `WAIVED` | `CANCELED`)
- `subtotalCents`, `discountCents`, `totalCents`, `paidCents` (atualizado a cada recebimento e estorno)
- `waivedAt`, `waivedById` e `waiveReason`: o dono dispensa a taxa de falta (RN-AGE-11)
- `createdById`, `createdAt`
- **Valores a receber** (RF-FIN-03) são as cobranças com `paidCents` menor que o `totalCents`. A **fila de cobrança** são as cobranças abertas dos atendimentos finalizados.

**`ChargeItem`** · cada item da cobrança, que pode ser editado antes de receber.
- `kind` (`SERVICE` | `PACKAGE` | `GIFT_CARD` | `NO_SHOW_FEE` | `PRODUCT`)
- `appointmentServiceId`, `serviceId`, `patientPackageId`, `giftCardId`, `productId`
- `description`, `quantity`, `unitPriceCents`, `discountCents`, `totalCents`
- `professionalId`: quem fez, para a comissão e para o caixa por profissional
- Uma sessão de pacote entra com valor zero: já foi paga na venda (RF-PCT-03).

**`DiscountApproval`** · o pedido de desconto acima do limite (RN-FIN-01, RN-VEN-03, RN-PCT-05).
- `chargeId` ou `quoteId`, `requestedById`, `requestedDiscountCents`
- `status` (`PENDING` | `APPROVED` | `REJECTED`), `decidedById`, `decidedAt`
- O dono recebe o pedido no sino.

**`ChargePayment`** · cada recebimento (RF-FIN-02), em uma ou mais formas. Ele pode ser parcial.
- `chargeId`, `patientId`, `methodId`, `amountCents`
- `installments` e `cardBrand`
- `feeCents` e `netCents`: a taxa do cartão e o valor líquido (RF-FIN-07). Quando o pagamento mistura formas, cada uma tem a sua taxa (RF-FIN-10).
- `giftCardId` (pago com vale) e `cashSessionId` (o caixa em que entrou)
- `professionalId`: no caixa por profissional, a entrada é dela (RN-FIN-04)
- `receivedById`, `receivedAt`

**`Refund`** · o estorno, total ou parcial (RF-FIN-04, RN-FIN-02).
- `paymentId`, `amountCents`, `reason`, `refundedById`, `refundedAt`
- `cashSessionId`: se o recebimento é de um caixa já fechado, o estorno entra como saída no caixa aberto do dia (RN-FIN-03)
- A comissão é ajustada na mesma proporção (RN-COM-03).

**`PatientCreditEntry`** · o crédito do paciente, um lançamento por linha. O saldo é a soma.
- `kind` (`EVALUATION`, da avaliação descontada do procedimento, RN-FIN-06 | `PACKAGE_CANCELLATION`, RN-PCT-02 | `USE` | `ADJUSTMENT`)
- `amountCents` (positivo ou negativo), `chargeId`, `paymentId`, `patientPackageId`, `createdById`, `createdAt`
- O crédito não vence e é usado sozinho na próxima cobrança de procedimento.

### Caixa e contas

**`CashSession`** · o caixa do dia, ou seja, a gaveta (RF-FIN-05). Mesmo no modo por profissional, a gaveta é uma só, e o caixa de cada profissional é um recorte das entradas dela (RN-FIN-04).
- `openedAt`, `openedById`, `openingCashCents`
- `closedAt`, `closedById`, `status` (`OPEN` | `CLOSED`)

**`CashMovement`** · o que entra ou sai da gaveta sem ser recebimento:
- `kind` (`WITHDRAWAL` | `REINFORCEMENT` | `EXPENSE` | `REFUND_OUT` | `BILL_PAYMENT`);
- `amountCents`, `description`, `billId`, `createdById`, `createdAt`.

**`CashCount`** · a conferência do fechamento (RN-FIN-05): `cashSessionId`, `methodId`, `expectedCents`, `countedCents`, `differenceCents`, `justification`.

**`FinancialCategory`** · as categorias das contas: `name`, `type` (`EXPENSE` | `INCOME`), `isActive`.

**`Bill`** e **`BillRecurrence`** · as contas a pagar e a receber (RF-FIN-08).
- `Bill`:
  - `type` (`PAYABLE` | `RECEIVABLE`), `categoryId`, `description`, `supplier`;
  - `amountCents`, `dueDate`, `paidAt`, `paidCents`;
  - `paidFromCash`: paga com dinheiro da gaveta, vira um `CashMovement` (RN-FIN-09);
  - `recurrenceId`, `stockLotId` (gerada pela entrada de estoque, RN-EST-03), `createdById`, `canceledAt`.
- `BillRecurrence`: a repetição mensal (`dayOfMonth`, `startsOn`, `endsOn`), que gera a conta de cada mês.
- O **fluxo de caixa** (RF-FIN-09) não tem tabela. Ele parte do `cashFlowOpeningBalanceCents` da `ClinicSettings` e soma os recebimentos líquidos, as contas, as saídas do caixa e os pagamentos de comissão.

### Vale-presente

**`GiftCard`** · o vale-presente (RF-FIN-12, RN-FIN-10).
- `code`: curto e único na clínica
- `kind` (`AMOUNT` | `SERVICE`), `amountCents` ou `serviceId` (o vale de um serviço garante o serviço, mesmo que o preço suba)
- `buyerPatientId` ou `buyerName`, `recipientName`, `message`
- `validUntil` (o dono pode prorrogar, com motivo), `saleChargeId`, `soldById`, `refundedAt`
- O saldo é o valor menos os recebimentos pagos com o vale. A situação (ativo, usado ou vencido) é calculada.
- A arte para o WhatsApp e o PDF são gerados na hora.

### Pacotes

**`PackageTemplate`** · os modelos de pacote (RF-PCT-01): `serviceId`, `name`, `sessions`, `priceCents`, `validityDays`, `suggestedIntervalDays`, `isActive`. Mudar o modelo vale só para as próximas vendas.

**`PatientPackage`** · o pacote vendido (RF-PCT-02), com as condições da compra copiadas.
- `patientId`, `templateId`, `serviceId`, `sessions`, `priceCents` (o preço vendido, com desconto), `validUntil`
- `saleChargeId`, `soldById`, `soldAt`
- `canceledAt`, `cancelRefundMode` (`REFUND` | `CREDIT`), `cancelFeeBps`, `cancelRefundCents` (RN-PCT-02)
- `isImported`, `sessionsUsedBefore` e `importId` (a `DataImport`, vazio quando foi lançado um a um): o pacote trazido de outro sistema (RF-PCT-06, RN-PCT-08). Nele, o `templateId` e o `saleChargeId` ficam vazios, o `priceCents` é o valor da venda informado, e o `soldAt` é a data da compra, quando informada
- A prorrogação muda o `validUntil` e vai para a auditoria (RN-PCT-01).

**`PackageSession`** · uma linha por sessão do pacote, criada na venda: `patientPackageId`, `number`, `status` (`AVAILABLE` | `SCHEDULED` | `DONE`), `doneAt`, `professionalId`. O serviço do agendamento aponta para a sessão que usa (`AppointmentService.packageSessionId`, no Grupo 2). No pacote trazido (RN-PCT-08), as sessões são criadas na importação, e as já usadas entram como `DONE`, sem `doneAt` nem `professionalId`.

### Comissões

**`CommissionEntry`** · cada comissão gerada (RF-COM-02, RN-COM-01 a 06).
- `professionalId`, `chargeItemId`, `packageSessionId`
- `basisCents`: o valor pago ou líquido, conforme a `ClinicSettings`
- `ruleKind`, `rulePercentBps` e `ruleAmountCents`: a regra usada, copiada
- `amountCents` (pode ser negativo: é o ajuste de um estorno de comissão já paga, RN-COM-03)
- `status` (`AWAITING_PAYMENT` | `DUE` | `PAID` | `CANCELED`): a comissão de um pacote não pago espera o pagamento (RN-PCT-03)
- `refundId`, `payoutId`, `createdAt`

**`CommissionPayout`** · o pagamento das comissões de uma profissional (RF-COM-03): `professionalId`, `periodStart`, `periodEnd`, `totalCents`, `paidAt`, `paidById`. Marcar como paga lança a saída no fluxo de caixa (RN-FIN-09).

### Orçamentos e listas de contato

**`Quote`** · o orçamento (RF-VEN-01 a 06).
- `patientId`, `treatmentPlanId` e `evaluationEntryId` (Grupo 3), `professionalId`, `createdById`
- `status` (`OPEN` | `ACCEPTED_BY_PATIENT` | `APPROVED` | `REJECTED` | `EXPIRED`)
- `validUntil`, `renewedAt` (mais 15 dias, RN-VEN-06)
- `subtotalCents`, `discountCents`, `totalCents`
- `chargeMode` (`ALL_NOW` | `PER_ITEM`, RN-VEN-04)
- `rejectReason` (`PRICE` | `THINKING` | `OTHER_CLINIC` | `OTHER`) e `rejectNote`
- O link público usa o `PublicLinkToken` (Grupo 2) e vence junto com a validade.

**`QuoteItem`** · cada item do orçamento.
- `serviceId` ou `packageTemplateId`, `sessions`, `unitPriceCents`, `discountCents`, `totalCents`
- `status` (`PENDING` | `ACCEPTED` | `REJECTED`), `rejectReason`: o item recusado volta ao plano sugerido da ficha
- `chargeItemId` ou `patientPackageId`: o que ele virou na venda

**`QuoteEvent`** · o histórico do orçamento:
- `kind`: criado, enviado, aberto pela paciente, aceito pela paciente, aprovado, recusado, renovado ou vencido;
- `byId` (vazio quando foi a paciente), `at`.

O funil (RF-VEN-05) sai das avaliações (Grupo 3) e dos orçamentos.

**`ContactListAction`** · o que a equipe registra nas listas de contato (RN-REL-03).
- `listKind` (`OPEN_QUOTE` | `RETURN_DUE` | `STALLED_PACKAGE` | `INACTIVE_PATIENT`), `patientId`, `targetId`
- `outcome` (`SENT` | `NO_ANSWER` | `NOT_INTERESTED` | `NEVER`), `note`
- `hiddenUntil`: "Não atendeu" volta no dia seguinte, e "Não quero mais" some por 6 meses
- `contactedById`, `contactedAt`
- As listas em si são consultas. O item sai sozinho quando se resolve.

### Estoque

**`Product`** · os produtos e insumos (RF-EST-01, RF-EST-06): `name`, `unit`, `minStock`, `isForSale`, `salePriceCents`, `isActive`.

**`ServiceSupply`** · os insumos de cada serviço e a quantidade padrão (RF-SRV-09, RF-EST-03): `serviceId`, `productId`, `quantity` (pode ser fração).

**`StockLot`** · cada entrada com lote (RF-EST-02): `productId`, `lotNumber`, `expiresOn`, `unitCostCents`, `supplier`, `quantityReceived`, `quantityRemaining`, `receivedAt`, `receivedById`. Na baixa, o sistema sugere o lote que vence primeiro (RN-EST-01).

**`StockMovement`** · cada movimento:
- `productId`, `lotId`;
- `kind` (`ENTRY` | `USAGE` | `ADJUSTMENT` | `SALE`), `quantity` (positiva ou negativa);
- `appointmentServiceId` e `patientId`: a rastreabilidade de em quais pacientes cada lote foi usado (RF-EST-05);
- `chargeItemId` (venda de produto);
- `reason`: obrigatório no ajuste, que só o dono faz (RN-EST-02);
- `createdById`, `createdAt`.

Os alertas de estoque mínimo e de validade (RF-EST-04) são calculados e vão para o sino (Grupo 5).

### Fase das integrações

Estes entram na fase própria, depois da hospedagem. O modelo deles fica para quando o serviço for escolhido:
- **`FiscalInvoice`**: a nota fiscal (RF-FIN-11). Fica ligada à `Charge`, com o número, a situação e o PDF que o serviço emissor devolver.
- **`BookingDeposit`**: o sinal por PIX (RF-LNK-06). Fica ligado ao `Appointment`, com o valor, o identificador do PIX e a situação.

---

## Grupo 5 · Plataforma

Cobre a auditoria, as notificações, o acesso de suporte, a equipe da plataforma, os cupons, os descontos e as indicações, os avisos e a manutenção, as clínicas em risco, os chamados e a central de ajuda, a exportação da clínica e a saúde do sistema. Boa parte vem pronta do DaskFinances, com uma mudança: o que era do usuário passa a ser da clínica.

### Diagrama

```mermaid
erDiagram
  Clinic ||--o{ AuditLog : "auditoria da clínica"
  User ||--o{ PlatformAuditLog : "ações da plataforma"
  User ||--o{ Notification : "avisos"
  User ||--o{ NotificationPreference : "preferências"
  User ||--o{ PushSubscription : "aparelhos"
  User ||--o{ SupportAccess : "ver como"
  Clinic ||--o{ SupportAccess : "acessada"
  Coupon ||--o{ CouponRedemption : "usos"
  Clinic ||--o{ CouponRedemption : "usou"
  Clinic ||--o{ ClinicDiscount : "descontos"
  Clinic ||--o{ Referral : "indicou"
  Referral ||--o{ ReferralCredit : "créditos"
  Announcement ||--o{ AnnouncementDismissal : "dispensas"
  Clinic ||--o{ ClinicRiskFlag : "sinais de risco"
  Clinic ||--o{ ClinicRiskContact : "contatos"
  Clinic ||--o{ SupportTicket : "chamados"
  SupportTicket ||--o{ TicketMessage : "conversa"
  TicketMessage ||--o{ TicketAttachment : "anexos"
  SupportTicket ||--o{ TicketEvent : "histórico"
  SupportTicket ||--o{ TicketFollower : "quem segue"
  SupportTicket ||--o{ TicketTagAssignment : "etiquetas"
  SupportArticle ||--o{ SupportArticleVote : "ajudou?"
  Clinic ||--o{ ClinicDataExport : "exportações"
```

### Auditoria

**`AuditLog`** · tipo C. A auditoria da clínica (RF-AUD-01 e 02).
- **Quem:**
  - `actorUserId` e `actorKind` (`USER` | `PATIENT_LINK` | `SYSTEM` | `SUPPORT`);
  - `supportAccessId` e `viewedAsUserId`: no acesso de suporte, o registro aparece como "Suporte DaskClinic, vendo como …" (RF-ADM-06).
- **O quê:**
  - `action` (uma chave, como `appointment.overbooked` ou `patient.updated`) e `category` (acesso, agenda, financeiro, atendimento, relatórios, dados dos pacientes, configurações);
  - `entityType`, `entityId`, `patientId`;
  - `changes` (JSON): o campo, o antes e o depois, sem dados pessoais;
  - `details` (JSON): o que ajuda a entender o registro, como a forma de entrar, sem dados pessoais.
- **Dados pessoais à parte:** `personalChanges` (JSON) guarda o antes e o depois dos campos pessoais do paciente (nome, CPF, contatos, endereço, nascimento, responsável). Isso foi decidido em 17/12/2026.
- **Onde e quando:** `ip`, `userAgent`, `createdAt`.
- **Ninguém altera nem apaga** (RN-AUD-01):
  - o papel `daskclinic_app` só tem `INSERT` e `SELECT` nesta tabela, e um gatilho recusa `UPDATE` e `DELETE`;
  - a única exceção é uma função do banco usada pela anonimização, que troca o `personalChanges` daquele paciente por "[anonimizado]" e não mexe em mais nada;
  - o registro da própria anonimização guarda só "Paciente anonimizado nº N" (RN-PAC-04).
- Na eliminação 90 dias depois do cancelamento (RN-PLT-09), a auditoria da clínica sai junto com o resto dos dados.

**`PlatformAuditLog`** · tipo PO. A auditoria da plataforma (RF-ADM-12), com as mesmas travas:
- `actorUserId`, `action`, `category`, `clinicId`, `targetType`, `targetId`;
- `reason`, `changes`, `details`, `ip`, `userAgent`, `createdAt`.

Ela registra pagamentos, faturas, bloqueios, testes estendidos, vagas, preços, cupons e descontos, avisos, manutenção, acessos de suporte, equipe, documentos, contatos com clínicas em risco e indicações.

### Notificações

**`Notification`** · tipo U, pelo destinatário. Os avisos do sino (RF-NOT-01 a 03).
- `userId` (quem recebe), `clinicId` (vazio = aviso da plataforma). Os avisos são por clínica (RN-NOT-03).
- `kind` (a chave do aviso, da tabela da seção 4.17), `category` (agenda, pacientes, dinheiro, vendas, estoque, equipe, assinatura, suporte, segurança)
- `title`, `body`, `link`, `screen` (o nome da tela que o link abre): o texto já pronto, sem conteúdo da ficha (RN-NOT-01)
- `groupKey`: o mesmo aviso em várias clínicas da pessoa. Lido numa, fica lido em todas
- `bellAt` (a ordem no sino: a volta do adiamento ou a chegada) e `searchText` (o texto da busca), preenchidos por um gatilho
- `isFixed`: os de segurança e de assinatura não podem ser removidos, adiados nem desligados
- `readAt`, `snoozedUntil`, `removedAt`, `createdAt`
- `dedupeKey`: evita o mesmo aviso duas vezes (por exemplo, "paciente próximo do horário"). Entra com o primeiro aviso que precisar dela
- O tempo real vem pelo canal da API, como no DaskFinances. A tabela é o histórico.

**`NotificationPreference`** · tipo U. As escolhas de cada pessoa (RF-NOT-04): `userId`, `clinicId`, `kind`, `enabled`. Sem linha, vale o padrão do papel.

**`PushSubscription`** · tipo U. O push em cada aparelho (RF-NOT-06): `userId`, `endpoint`, `keys`, `device`, `createdAt`, `revokedAt`. Na tela bloqueada, o push mostra só o primeiro nome e o horário (RN-NOT-04).

### Acesso de suporte e equipe da plataforma

**`SupportAccess`** · tipo CP. O "ver como" (RF-ADM-06), no modelo do `ImpersonationSession` do DaskFinances.
- `platformUserId`, `clinicId`, `reason` (até 500 letras) e, com os chamados, `ticketId`
- `startedAt`, `expiresAt` (15 min, renovável), `writeUnlockedUntil` ("Liberar alterações", 5 min)
- `endedAt`, `endedReason` (`MANUAL`, `EXPIRED`, `MEMBER_GONE`, `REPLACED` ou `SESSION_ENDED`)
- Só um aberto por pessoa da equipe.
- Enquanto está ativo, a API grava `app.support_access = true`, e as tabelas CC não respondem (Grupo 1).

**`SupportAccessView`** · tipo CP. Cada pessoa vista num acesso, porque dá para trocar de usuário: `supportAccessId`, `userId`, o papel e a titularidade na hora, `startedAt`, `endedAt` e `wasUnlocked` (se as alterações foram liberadas).

**`PlatformInvite`** · tipo PO. O convite para a equipe da plataforma (RF-ADM-13): `email`, `name`, `role`, `tokenHash`, `status`, `expiresAt` (7 dias), `invitedById`, `acceptedAt`. O primeiro super admin é criado por um comando no servidor.

**A clínica de demonstração** (RF-ADM-10) é uma `Clinic` com `isDemo`. O super admin entra nela com o papel que escolher, sem vínculo gravado. "Restaurar" roda de novo o seed dela, com as datas a partir de hoje.

### Preço especial e indicações

**`Coupon`** · tipo PO. Os cupons (RF-ADM-11).
- `code` (único), `kind` (`PERCENT` | `AMOUNT` | `TRIAL_DAYS`), `percentBps`, `amountCents`, `trialExtraDays`, `durationMonths`
- `maxRedemptions`, `redeemedCount`, `validFrom`, `validUntil`, `isActive`, `createdById`
- O cadastro confere o código pela API, como `SYSTEM`.

**`CouponRedemption`** · tipo CP. O cupom usado por uma clínica: `couponId`, `clinicId`, `redeemedById`, `redeemedAt`, `monthsRemaining`.

**`ClinicDiscount`** · tipo CP, só para o super admin. O desconto da clínica (RF-ADM-11): `kind`, `percentBps` ou `amountCents`, `startsAt`, `endsAt` (prazo opcional), `reason`, `createdById`, `canceledAt`. O cupom e o desconto da clínica não se somam: vale o maior (RN-PLT-13).

**`Referral`** e **`ReferralCredit`** · tipo CP. A indicação (RF-PLT-20, RN-PLT-17).
- `Referral`:
  - `clinicId` (quem indicou), `referredClinicId`;
  - `referredClinicName`: copiado, para quem indicou ver o nome sem ler os dados da outra clínica;
  - `status` (`TRIAL` | `PAID` | `CANCELED` | `INVALID`: mesmo e-mail, CPF ou CNPJ), `qualifiedAt` (1ª fatura paga), `createdAt`.
- `ReferralCredit`:
  - `clinicId`, `referralId`, `kind` (`EARNED` | `APPLIED`), `amountCents`, `invoiceId`;
  - o saldo é a soma, com teto de 12 meses do valor base.

**`PlatformSetting`** · tipo PO. Valores que o super admin muda, guardados por chave, como o `SystemSetting` do DaskFinances:
- os valores do programa de indicação;
- os sinais das clínicas em risco (14 dias sem login de dono, nota 1 ou 2 em 30 dias, RN-ADM-06);
- o horário de atendimento e os prazos do suporte (RF-SUP-06);
- os limites dos alertas de saúde.

### Avisos, manutenção e clínicas em risco

**`Announcement`** · tipo P. Os avisos em faixa (RF-ADM-08), como o `GlobalBanner` do DaskFinances.
- `title`, `body`, `tone` (`INFO` | `WARNING` | `CRITICAL` | `NEWS`), `link`, `startsAt`, `endsAt`
- `audienceStatuses` (situações da assinatura), `audienceRoles` (só os donos ou todos), `createdById`
- A situação (no ar, agendado, encerrado) é calculada pelas datas.

**`AnnouncementDismissal`** · tipo U. Quem dispensou cada aviso: `announcementId`, `userId`, `dismissedAt`. O aviso crítico não pode ser dispensado.

**`MaintenanceWindow`** · tipo P. A manutenção (RF-ADM-08): `startsAt`, `endsAt`, `message`, `createdById`, `canceledAt`. Durante ela, a API trata as clínicas como em "somente leitura".

**`ClinicRiskFlag`** e **`ClinicRiskContact`** · tipo PO. As clínicas em risco (RF-ADM-15, RN-ADM-06).
- `ClinicRiskFlag`:
  - `clinicId`, `reason` (`NO_OWNER_LOGIN` | `LOW_SUPPORT_RATING`), `since`, `clearedAt`;
  - mantido por uma tarefa agendada. Quando a clínica entra na lista, o super admin é avisado.
- `ClinicRiskContact`: `clinicId`, `channel`, `summary`, `followUpOn`, `createdById`, `createdAt`. Os contatos aparecem no detalhe da clínica.

### Chamados e central de ajuda

Vêm do módulo de suporte do DaskFinances, com a clínica em cada chamado.

**`SupportTicket`** · tipo CP. Na clínica, cada pessoa vê os próprios chamados, e o dono vê os da equipe só para leitura (RN-SUP-01 e 06).
- `clinicId`, `number`, `openedById`, `subject`
- `type` (`BUG` | `QUESTION` | `SUGGESTION` | `FINANCIAL` | `OTHER`), `urgency` (`LOW` | `MEDIUM` | `HIGH` | `URGENT`)
- `status` (`OPEN` | `IN_PROGRESS` | `WAITING_USER` | `RESOLVED` | `CLOSED` | `CANCELED` | `MERGED`), `mergedIntoId`
- `assigneeId`, `snoozedUntil`
- Prazos e lembretes (RF-SUP-06 e 07): `firstResponseDueAt`, `nextResponseDueAt`, `firstRespondedAt`, `reminderSentAt`, `resolvedAt`, `closedAt`
- Avaliação (RF-SUP-08): `rating`, `ratingTags`, `ratingComment`, `ratedAt`
- `diagnostics`: navegador e tela, nos chamados de erro, com `diagnosticsPurgeAt` 90 dias depois de fechar
- `invoiceId`: o "Já paguei" da fatura

**`TicketMessage`** · tipo CP. A conversa.
- `ticketId`, `clinicId`, `authorId`, `authorSide` (`CLINIC` | `PLATFORM`)
- `isInternalNote` e `mentions`: a nota interna, que o usuário não vê
- `body`, `editedAt`, `editHistory` (5 minutos para editar)
- `redactedAt`: trecho ocultado pela equipe. O texto ocultado não fica guardado (RN-SUP-03).
- CPF e número de cartão são trocados antes de gravar.

**`TicketAttachment`** · tipo CP. Os anexos (PDF e imagens, até 5 MB, até 5 por mensagem): `messageId`, `fileId` (`StoredFile`, que não conta na cota), `removedAt`.

**`TicketEvent`** · tipo CP. O histórico (atribuído, transferido, situação, urgência, juntado, reaberto, ocultado): `ticketId`, `kind`, `actorId`, `data`, `createdAt`.

**`TicketFollower`**, **`TicketTag`**, **`TicketTagAssignment`** e **`TicketReplyTemplate`** · tipo PO. A triagem da equipe (RF-SUP-09 e 12):
- quem segue cada chamado;
- as etiquetas internas;
- os modelos de resposta, com as ações automáticas e a contagem de usos.

**`SupportArticle`** · tipo P. A central de ajuda (RF-SUP-11).
- `title`, `summary`, `body`, `category`, `tags`
- `status` (`DRAFT` | `PUBLISHED`), `audience` (`ALL` | `OWNERS`)
- `viewCount`, `ticketsAvoided`, `createdById`, `updatedById`
- A busca ignora acentos e maiúsculas.

**`SupportArticleVote`** · tipo U. "Este artigo ajudou?": `articleId`, `userId`, `helpful`, `createdAt`.

### LGPD da clínica

**`ClinicDataExport`** · tipo CP. A exportação completa feita pelo titular (RF-PLT-09): `clinicId`, `requestedById`, `status`, `fileId`, `expiresAt`, `createdAt`. O ZIP é temporário e não conta na cota.

A **eliminação** 90 dias depois do cancelamento (RF-PLT-10) é uma tarefa agendada:
- apaga os dados da clínica e marca o `Clinic.purgedAt`;
- ficam as faturas da assinatura e a auditoria da plataforma, por obrigação legal (RN-PLT-09).

### Saúde do sistema e limites

Vêm do DaskFinances, todas do tipo PO, menos o `RateLimitHit`:
- `CronExecution`: as tarefas agendadas. Única por (`name`, `scheduledFor`), o que faz cada horário rodar uma vez só. Criada em 23/12/2026;
- `SystemHealthEvent` e `AdminAlert`: a situação e os alertas;
- `ErrorLog`, `ErrorLogHourly` e `ErrorLogUser`: os erros inesperados da API (5xx), agrupados por método, rota, status e mensagem, com a contagem por hora e por pessoa atingida (com a clínica). Criadas em 21/12/2026; os campos estão na `banco-de-dados-documentacao-tecnica.md`, seção 7. O erro de tela do front entra no mesmo registro, com o cliente da API do front;
- `EmailLog` e `EmailSuppression`: os envios de e-mail;
- `CspViolation`: os bloqueios da CSP nas páginas do sistema, agrupados e sem dados da pessoa. Criada em 21/12/2026;
- `RateLimitHit`: as tentativas de login, de cadastro, do link público e da abertura de chamados. É do tipo T, porque é usado antes do login. Guarda só as recusas (429), somadas por hora, regra, rota e IP ou pessoa; os contadores ficam na memória da API. Criada em 21/12/2026, com os campos na `banco-de-dados-documentacao-tecnica.md`, seção 7.

Juntas, elas formam a tela de saúde do sistema (RF-ADM-09).

### Sem tabela própria

- **Site de vendas** (4.21): lê a `PriceTable` em vigor por uma rota sem login e não grava nada.
- **Visão geral e números da plataforma** (RF-ADM-07): são consultas.
