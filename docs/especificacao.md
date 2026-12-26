# DaskClinic: documento de especificação

**Versão:** 0.5 (rascunho para validação) · **Data:** 15/12/2026

Este documento descreve **o sistema completo**: o que ele faz e como deve se comportar. A divisão em fases e a ordem de construção ficam no plano de implementação. Aqui cada funcionalidade recebe apenas uma **prioridade**, que serve de base para o plano.

O documento é vivo.

### Convenções

| Código | Significado |
|---|---|
| `RF-XXX-NN` | Requisito funcional: o que o sistema faz |
| `RN-XXX-NN` | Regra de negócio: como o sistema decide |
| `RNF-NN` | Requisito não funcional: segurança, LGPD, desempenho etc. |
| `P-NN` | Pendência: ainda precisa de decisão (seção 9) |
| **[E] Essencial** | Sem isso, a clínica não consegue operar |
| **[I] Importante** | O mercado espera e vem logo depois do essencial |
| **[D] Desejável** | Diferencial avançado ou adicional |

---

## 1. Visão resumida

- **O que é:** um sistema online (SaaS) de gestão para clínicas de estética. Cobre agenda, pacientes, atendimento, financeiro e vendas. Cada clínica é um *tenant*, com os dados isolados das demais.
- **Para quem:** clínicas de estética e profissionais autônomos, como harmonização facial, estética facial e corporal, micropigmentação, depilação a laser e dermatologia estética. O sistema não atende convênios.
- **Quem acessa:** só a equipe da clínica. O paciente não tem login e usa apenas links públicos.
- **Proposta de valor:** ajudar a clínica a **vender mais** (avaliações que viram tratamento, retornos, pacotes), **perder menos** (faltas, estoque) e **enxergar o lucro real**.
- **Diferenciais:**
  1. Funil da avaliação até o tratamento fechado, com acompanhamento de cada orçamento.
  2. Painel do "dinheiro parado": orçamentos abertos, retornos vencidos, pacotes parados e pacientes sumidos, com o valor estimado em reais.
  3. Fotos de antes e depois com termo de uso de imagem registrado.
  4. Configuração em minutos, com modelos prontos para cada tipo de clínica.
  5. Interface moderna, rápida e que funciona bem no celular.
- **Referências de mercado** (só funcionalidades, nada copiado): Lume System, Simples Agenda, AgendeMe e Gestek.

## 2. Glossário

| Termo | Significado |
|---|---|
| Clínica (tenant) | Conta de uma clínica no sistema, com dados, equipe e assinatura próprios |
| Super admin | Administrador da plataforma DaskClinic. Não pertence a nenhuma clínica |
| Atendente | Pessoa da equipe da DaskClinic que atende os chamados e entra nas clínicas pelo acesso de suporte. Não pertence a nenhuma clínica |
| Equipe da plataforma | O super admin e os atendentes |
| Cupom | Código de desconto criado pelo super admin, que o dono usa no cadastro ou em "Meu plano" |
| Titular | O dono responsável pela assinatura da clínica |
| Vaga | Lugar no plano para uma pessoa com agenda: um profissional ou um dono que atende. A clínica paga pelas vagas que contrata (RN-PLT-02) |
| Vínculo | Ligação entre um usuário e uma clínica, com um papel. Um usuário pode ter vários vínculos |
| Serviço | Item do catálogo da clínica: uma consulta ou um procedimento |
| Consulta | Serviço sem procedimento: avaliação, retorno ou outra |
| Avaliação | Primeira consulta, em que o profissional avalia o paciente e sugere um tratamento |
| Retorno | Consulta de acompanhamento depois de um procedimento, em geral sem custo |
| Procedimento | Serviço estético realizado, como toxina, preenchimento ou limpeza de pele |
| Agendamento | Reserva de horário de um paciente com um profissional |
| Atendimento | O que acontece quando o paciente é atendido: ficha, evolução, fotos e cobrança |
| Ficha estética | Registro do paciente: anamnese, avaliação, plano, evoluções, medidas, fotos e termos |
| Evolução | O registro de uma sessão de atendimento |
| Termo obrigatório | Termo vinculado a um serviço que precisa estar assinado para o atendimento, ou ficar registrado como "assinar depois" (RF-ATD-14) |
| Modo paciente | Tela cheia e travada em que a paciente assina termos ou preenche a ficha de saúde no aparelho da clínica (RF-ATD-16) |
| Encaixe | Agendamento num horário já ocupado ou fora da grade, feito com confirmação |
| Tempo de preparo | Tempo bloqueado depois do atendimento (limpeza, organização da sala) |
| Tempo de espera | Intervalo dentro do atendimento em que o profissional fica livre (por exemplo, enquanto o anestésico age) |
| Cobrança | O que o paciente deve por um atendimento ou uma venda |
| Recebimento | Pagamento registrado de uma cobrança |
| Caixa | Controle diário do dinheiro recebido, com abertura e fechamento |
| Pacote | Conjunto de sessões vendido de uma vez, com validade |
| Vale-presente | Valor em R$ ou um serviço, vendido para alguém presentear, com um código que vira forma de pagamento (RF-FIN-12) |
| Orçamento | Plano de tratamento com valores, enviado ao paciente para aprovação |
| Somente leitura | Situação da clínica sem assinatura válida: dá para ver tudo, mas não para alterar nada |
| Anonimização | Remoção definitiva dos dados pessoais de um paciente, mantendo os registros sem identificação |
| Chamado | Pedido de ajuda de um usuário ao suporte da DaskClinic, com conversa e anexos |

---

## 3. Perfis e permissões

### 3.1 Papéis

| Papel | Onde atua | Resumo |
|---|---|---|
| **Super admin** | Plataforma | Administra todas as clínicas, os planos, as faturas, o suporte e a equipe da plataforma. 2FA obrigatório |
| **Atendente** | Plataforma | Atende os chamados e entra nas clínicas pelo acesso de suporte, sem ver valores nem faturas (RN-ADM-04). 2FA obrigatório |
| **Dono** | Clínica | Tem acesso a tudo na clínica. Pode haver vários, e um deles é o titular. Se também atende, ganha uma agenda |
| **Recepção** | Clínica | Cuida da operação do dia: agenda, pacientes, cobrança e caixa. Nunca vê a ficha |
| **Profissional** | Clínica | Atende, preenche a ficha e só vê os próprios números |

### 3.2 Regras de acesso

- **RN-ACE-01:** um usuário (login = e-mail) pode ter vínculo com várias clínicas, com um papel em cada uma. Ele usa o mesmo login e alterna entre elas. Clínicas do mesmo dono são independentes: cada uma tem a própria assinatura, os próprios dados e a própria equipe.
- **RN-ACE-02:** toda clínica tem pelo menos um dono, e um dos donos é o **titular**. O titular pode transferir a titularidade para outro dono.
- **RN-ACE-03:** o dono pode ativar **"Eu também atendo"**. Com isso, ganha agenda, grade de horários e serviços, e passa a ocupar uma vaga no plano (RN-PLT-02).
- **RN-ACE-04:** todo profissional tem login. Não existe profissional só de agenda.
- **RN-ACE-05:** o login é individual. Compartilhar login é proibido pelos termos de uso.
- **RN-ACE-06:** os papéis são fixos: dono, recepção e profissional. A clínica não cria papéis. O dono pode ajustar as permissões de uma pessoa da recepção ou de uma profissional (RF-ACE-11 [D], RN-ACE-18).
- **RN-ACE-07:** não é possível desativar o último dono. O titular só pode ser desativado depois de transferir a titularidade.
- **RN-ACE-08:** quando um funcionário é desativado, o acesso cai na hora. Se for profissional, os agendamentos futuros dele ficam destacados para a recepção remarcar ou passar a outro profissional. O histórico continua mostrando quem fez cada coisa.
- **RN-ACE-09:** o super admin e o atendente não têm vínculo com clínicas. Eles só entram numa clínica pelo acesso de suporte (RF-ADM-06). O super admin também entra na clínica de demonstração (RF-ADM-10).

### 3.3 Matriz de permissões

A matriz é o padrão de cada papel. O dono pode ajustar as linhas para uma pessoa da recepção ou uma profissional (RF-ACE-11), menos as linhas fixas (RN-ACE-18).

**Agenda**

| Ação | Dono | Recepção | Profissional |
|---|---|---|---|
| Ver a agenda | Todas | Todas | Só a própria |
| Agendar, remarcar e cancelar | Todas | Todas | Só na própria |
| Confirmar a presença do paciente | Todas | Todas | Só na própria |
| Bloquear horários, de um profissional ou da clínica toda (por exemplo, "hoje fecha às 16h") | Todos | Todos | Só na própria |
| Alterar o horário de funcionamento e os feriados | Sim | Não | Não |
| Encaixe, horário fora da grade e agendamento sobre bloqueio (com confirmação) | Sim | Sim | Não |
| Passar agendamentos de profissional desativado para outro (RN-AGE-08) | Sim | Sim | Não |
| Trocar a sala de um agendamento (RN-AGE-16) | Sim | Sim | Só na própria |
| Adicionar à lista de espera e trabalhar a lista (RN-AGE-17) | Sim | Sim | Só quem espera por ele |
| Aprovar ou recusar solicitações online | Sim | Sim | Não |
| Marcar chegada e falta | Sim | Sim | Não |
| Lançar a taxa de falta ao marcar a falta (RN-AGE-11) | Sim | Sim | Não |
| Dispensar a taxa de falta | Sim | Não | Não |
| Tirar a etiqueta "Faltosa", com motivo (RN-AGE-10) | Sim | Sim | Não |
| Trabalhar a fila de pós-atendimento (RF-AGE-17) | Sim | Sim | Só os próprios pacientes |
| Iniciar e finalizar atendimento | Se atende | Não | Os próprios |

**Pacientes e ficha**

| Ação | Dono | Recepção | Profissional |
|---|---|---|---|
| Cadastrar e editar dados do paciente | Sim | Sim | Só consulta |
| Ver ficha, fotos e termos | Sim | **Nunca** | Só dos pacientes que atendeu ou que têm horário com ele (RN-ATD-01) |
| Escrever evolução, enviar fotos e colher assinatura | Se atende | Não | Sim |
| Editar uma evolução salva (com histórico) | Só a que escreveu | Não | Só a que escreveu |
| Montar o antes e depois para divulgação (RF-ATD-15) | Sim | Não | Dos pacientes cuja ficha vê (RN-ATD-01) |
| Entregar o aparelho no modo paciente, para termos e ficha de saúde (RF-ATD-16) | Sim | Sim, sem ver o conteúdo depois | Sim |
| Emitir a declaração de comparecimento e as orientações em PDF (RF-ATD-17) | Sim | Sim | Dos próprios atendimentos |
| Marcar e desmarcar "Não quer receber promoções" (RF-PAC-14) | Sim | Sim | Não |
| Exportar os dados de um paciente (LGPD) | Sim | Não | Não |
| Anonimizar um paciente (LGPD) | Sim | Não | Não |
| Desativar e reativar um paciente | Sim | Sim | Não |
| Juntar cadastros duplicados e desfazer a junção em até 7 dias (RN-PAC-06) | Sim | Não | Não |
| Importar planilhas e lançar pacote trazido de outro sistema (RN-PCT-08) | Sim | Não | Não |

**Financeiro e vendas**

| Ação | Dono | Recepção | Profissional |
|---|---|---|---|
| Cobrar e registrar recebimento | Sim | Sim | Não |
| Dar desconto | Sem limite; aprova ou recusa os pedidos acima do limite | Até o limite definido pelo dono; acima dele, pede aprovação (RN-FIN-01) | Não |
| Estornar recebimento (motivo obrigatório) | Sim | Sim | Não |
| Abrir e fechar o caixa | Sim | Sim | Não |
| Vender pacote | Sim | Sim | Não |
| Prorrogar e cancelar pacote | Sim | Pede ao dono | Não |
| Vender vale-presente e estornar o que não foi usado (RF-FIN-12) | Sim | Sim | Não |
| Prorrogar vale-presente | Sim | Não | Não |
| Criar orçamento a partir da avaliação | Sim | Não | Sim |
| Acompanhar orçamentos (enviar, registrar aprovação ou recusa) e trabalhar as listas de contato | Sim | Sim, sem ver a ficha | Os próprios |
| Contas a pagar e fluxo de caixa | Sim | Não | Não |
| Comissões | Todas | Não | As próprias |
| Ver valores | Todos | Caixa do dia e cobranças | Só dos próprios atendimentos |
| Relatórios | Todos | Não | Só os próprios números |
| Exportar relatórios (CSV e PDF) | Todos | Não | Só "Meus números", em PDF |
| Estoque: entradas e ajustes | Sim | Não | Não (a baixa é automática) |

**Gestão da clínica**

| Ação | Dono | Recepção | Profissional |
|---|---|---|---|
| Configurações da clínica | Sim | Não | Não |
| Editar o perfil profissional e a grade de horários (RN-PRO-02) | De todos | Não | Só os próprios |
| Escrever a versão própria do protocolo de um serviço (RN-SRV-05) | De todos | Não | Só a própria, dos serviços que realiza |
| Usuários: convidar, criar, editar os dados, mudar papel, desativar | Sim; criar, editar, promover, rebaixar ou desativar donos, só o titular (RN-ACE-13 e RN-ACE-16) | Não | Não |
| Desligar o 2FA de alguém da equipe que perdeu o acesso (RF-ACE-07) | Só de recepção e profissionais | Não | Não |
| Exigir o 2FA da equipe, por papel (RF-ACE-13) | Sim | Não | Não |
| Ajustar as permissões de recepção e profissionais (RF-ACE-11) | Sim | Não | Não |
| Definir as metas do mês (RF-REL-13) | Sim | Não | Não; vê só a própria, em "Meus números" |
| Ver a auditoria | Sim | Não | Não |
| Meu plano (assinatura, faturas, ciclo, dados de cobrança, cancelamento) | O titular altera; os outros donos só veem | Não | Não |
| Mudar a quantidade de vagas (RF-PLT-18) | Só o titular; os outros donos pedem a ele | Não | Não |
| Contratar espaço extra para fotos (RF-PLT-17) | Qualquer dono; tirar blocos, só o titular (RN-PLT-18) | Não | Não |
| Transferir a titularidade | Só o titular | Não | Não |
| Ver os chamados de suporte da equipe | Sim, só leitura | Não | Não |

**Todos os usuários:** editar o próprio perfil e a senha, ativar o 2FA, ver e encerrar as próprias sessões, escolher o tema (claro ou escuro), escolher quais avisos receber, trocar de clínica e abrir chamados de suporte.

---

## 4. Módulos

### 4.1 Plataforma: cadastro da clínica, assinatura e planos (PLT)

**Requisitos**
- **RF-PLT-01 [E]** Cadastro pelo site.
  - O dono informa nome, e-mail, senha e nome da clínica.
  - Escolhe a quantidade de vagas (padrão 1) e vê o preço no mensal, no semestral e no anual, pela tabela que vale para clínicas novas naquele dia (RN-PLT-12). O ciclo fica para "Meu plano", até a 1ª fatura (padrão mensal). Quem vem do simulador do site chega com a quantidade já preenchida (RF-SITE-03).
  - Confirma o e-mail por código ou por link. O código vale 15 minutos, com 5 tentativas; o link vale 24 horas. O reenvio espera 60 segundos, com no máximo 3 por hora.
  - O link pede a senha do cadastro, para ninguém criar uma conta com o e-mail de outra pessoa (decidido em 22/12/2026).
  - A clínica é criada já em teste grátis.
  - O Turnstile aparece a partir do 3º cadastro feito da mesma rede em 1 hora.
  - Campo opcional "Tenho um cupom" (RF-ADM-11), que também aceita o código de indicação (RF-PLT-20). Quem chega pelo link de indicação já vem com o código preenchido.
  - Aceite obrigatório dos Termos de uso, da Política de privacidade e do Contrato de tratamento de dados (RF-PLT-19).
  - Se o e-mail já tiver conta, a tela segue igual para "confirmar e-mail", e o e-mail enviado diz que a conta já existe, com os links para entrar e para redefinir a senha. O cadastro nunca revela quais e-mails têm conta.
  - Decidido em 22/12/2026:
    - depois de confirmar, aparece "E-mail confirmado", com o fim do teste e "Começar o passo a passo", que leva ao RF-PLT-03 (ajustado em 26/12/2026);
    - com dois cadastros do mesmo e-mail, cada um tem o próprio código e link. O primeiro confirmado vale, e os outros acabam. O limite de envios soma todos;
    - "Corrija aqui" volta com tudo preenchido, menos a senha e o aceite. O F5 na confirmação continua na tela, só naquela aba;
    - o cadastro não confirmado é apagado depois de 24 horas;
    - um e-mail temporário (descartável) é recusado;
    - o endereço da clínica sai do nome, com um número se já existir. Os nomes das telas do sistema são reservados;
    - o "Eu também atendo" nasce desligado, e o passo a passo pergunta;
    - o campo de vagas aceita de 1 a 999, só para evitar erro de digitação;
    - a mesma rede faz até 10 cadastros por minuto, além do Turnstile;
    - com o servidor fora do ar, a tela abre sem o quadro de preços e sem aviso, e os preços aparecem quando ele volta. O erro só aparece depois do clique em "Criar conta e começar o teste";
    - o painel azul diz "quem atende registra, e quem é titular acompanha os números do dia", no lugar do texto do mockup, para não supor o gênero de ninguém. No celular e no tablet em pé, fica só o alto dele.
- **RF-PLT-02 [E]** Criação pelo super admin: o super admin cria a clínica e convida o dono por e-mail. Os 7 dias de teste começam quando o dono aceita o convite, com conta nova ou com a que já tem.
- **RF-PLT-03 [E]** Passo a passo inicial, feito no primeiro acesso:
  1. Tipo de clínica: harmonização facial, estética facial e corporal, estética corporal, micropigmentação e sobrancelhas, depilação a laser, dermatologia estética ou outro.
  2. Dados da clínica.
  3. Horário de funcionamento.
  4. "Você também atende?", já marcado como sim. Quem atende ocupa uma das vagas (RN-PLT-02).
  5. Serviços, pré-carregados conforme o tipo escolhido.
  6. Convite para a equipe (opcional), com as vagas livres e o "Aumentar para N vagas" (RF-PLT-18).
  7. Link público pronto.
  - Decidido em 26/12/2026:
    - abre uma vez, depois de criar a clínica ou de aceitar o convite de titular. "Continuar depois" vai ao Início, que mostra o quadro "Continue de onde parou" até a conclusão;
    - só quem é titular o faz, e só na clínica nova. As que já existiam contam como prontas;
    - cada passo é salvo ao continuar, e só o nome da clínica é obrigatório no passo 2. Os dados são os de Configurações (RF-CFG-01), com o Instagram;
    - quem também atende começa com a grade igual ao horário da clínica, aparece no link e realiza todos os serviços do passo 5;
    - os serviços entram ativos, no link e com o preço. O "Retorno" fica fora do link, e o que a pessoa adiciona entra como procedimento, em "Outros". Um serviço já salvo e desmarcado depois fica inativo. Trocar o tipo mantém os criados e traz as sugestões novas desmarcadas;
    - nenhum convite sai enquanto um da lista tiver erro, que aparece na linha da pessoa. Os enviados aparecem como "Convite enviado";
    - o último passo mostra o endereço do link. Copiar, enviar pelo WhatsApp e ver a página ficam "Em breve" até a página de agendamento existir;
    - no celular e no tablet em pé, a prévia do link abre pelo botão "Ver a prévia do link";
    - o acesso de suporte não faz o passo a passo.
- **RF-PLT-04 [E]** Teste grátis de 7 dias com tudo liberado, sem pedir cartão, com a quantidade de vagas escolhida no cadastro. O teste vai até as 23:59 do 7º dia depois do cadastro, no fuso da clínica (decidido em 22/12/2026). Durante o teste, o titular aumenta ou diminui as vagas à vontade, sem custo, e a 1ª fatura sai com a quantidade do fim do teste.
- **RF-PLT-11 [E]** Tour de boas-vindas, numa janela com passos, como no DaskFinances:
  - um passo por funcionalidade, com título, texto curto e uma dica;
  - botões Voltar e Próximo, indicador de progresso e "Pular tour";
  - um tour para cada perfil, mostrando só o que a pessoa pode usar: o dono vê o sistema todo; a recepção vê agenda, filas, pacientes e caixa; o profissional vê a própria agenda, o atendimento e a ficha, e os próprios números;
  - pode ser revisto a qualquer momento pelo menu de ajuda.
- **RF-PLT-12 [E]** Lista de primeiros passos no último passo do tour, com itens que se marcam sozinhos conforme a pessoa usa o sistema. Ela continua num cartão do painel do dia até tudo ser feito ou a pessoa dispensar. Depois de dispensada, a lista continua no menu de ajuda. "Convidar a equipe" só fica marcado quando alguém aceita o convite. Exemplos de itens:
  - **dono:** revisar os serviços, convidar a equipe, divulgar o link público, fazer o primeiro agendamento e ativar o 2FA;
  - **recepção:** fazer o primeiro agendamento, enviar uma confirmação pelo WhatsApp e abrir o caixa;
  - **profissional:** completar o perfil (foto e registro no conselho) e finalizar o primeiro atendimento.
- **RF-PLT-05 [E]** Tela "Meu plano": plano, vagas contratadas e em uso (por exemplo, "3 de 3 vagas em uso") com o botão "Mudar quantidade" (RF-PLT-18), espaço para fotos usado e total (por exemplo, "3,2 de 5 GB", RN-PLT-15), valor, próxima fatura, histórico de faturas e instruções de pagamento. Mostra o desconto ou o cupom em vigor, e o titular pode aplicar um cupom (RF-ADM-11). Também traz a seção "Indique uma clínica" (RF-PLT-20). O titular altera; os outros donos só veem.
- **RF-PLT-13 [E]** Pedir o cancelamento, em "Meu plano", só pelo titular. Ele informa o motivo, vê as regras (90 dias em "somente leitura" para exportar os dados e depois a eliminação, RN-PLT-09) e confirma com a senha. O cancelamento vale no fim do período já pago; até lá, o titular pode desistir. Depois começam os 90 dias em "somente leitura".
- **RF-PLT-14 [E]** Dados de cobrança: CPF ou CNPJ e o e-mail que recebe as faturas, que podem ser diferentes dos dados da clínica.
- **RF-PLT-15 [E]** Ciclo de cobrança: mensal, semestral ou anual. A troca vale a partir da próxima fatura.
  - O desconto vale **só para o valor base**: 10% no semestral e 25% no anual. A vaga adicional custa R$ 22,90 por mês em qualquer ciclo, sem desconto, como no Gestek.
  - O super admin cadastra o desconto em %. A fatura é calculada sobre o valor base do ciclo e arredondada ao centavo:
    - semestral: R$ 431,46 (6 × R$ 79,90, menos 10%), mais R$ 137,40 por vaga adicional;
    - anual: R$ 719,10 (12 × R$ 79,90, menos 25%), mais R$ 274,80 por vaga adicional.
  - Exemplo: no anual, uma clínica com 3 vagas paga R$ 719,10 + 2 × R$ 274,80 = R$ 1.268,70.
- **RF-PLT-16 [E]** Prévia do custo: ao mudar a quantidade de vagas, o sistema mostra quanto a fatura muda e a partir de quando, lembrando que a vaga nova é cobrada pelo mês cheio e que a redução vale só no ciclo seguinte (RN-PLT-10).
  - Mudar as vagas não pede a senha. A quantidade cai na hora, e o preço, no ciclo seguinte (decidido em 23/12/2026).
- **RF-PLT-17 [D]** Contratar adicionais em "Meu plano" (RN-PLT-03), quando existirem. O primeiro é o espaço extra para fotos (RN-PLT-15), decidido em 17/12/2026:
  - o quadro "Espaço para fotos" de "Meu plano" ganha o botão "Mais espaço";
  - ele abre uma janela para escolher quantos blocos, com a prévia de quanto a fatura muda e a partir de quando, como em "Mudar quantidade" das vagas (RF-PLT-16);
  - os avisos e a faixa de 80%, 95% e 100% da cota também levam a essa janela;
  - a nota fiscal e o assistente de IA entram aqui quando existirem;
  - as regras estão na RN-PLT-18.
- **RF-PLT-18 [E]** Quantidade de vagas, decidida em 15/12/2026:
  - o titular aumenta ou diminui em "Meu plano", pelo botão "Mudar quantidade", com a prévia do custo (RF-PLT-16);
  - quando falta vaga ao convidar um profissional, ativar alguém com agenda ou marcar "Eu também atendo", o titular vê "Aumentar para N vagas", com quanto a fatura sobe, e os outros donos veem "Peça ao titular";
  - o aumento mostra quanto o plano passa a custar por mês; no teste, avisa que a cobrança só começa depois dele. Cada mudança fica no histórico (decidido em 23/12/2026);
  - o super admin também muda a quantidade (RF-ADM-03). As regras estão na RN-PLT-14.
- **RF-PLT-06 [E]** Cobrança manual, ainda sem serviço de cobrança integrado:
  - o sistema gera a fatura 7 dias antes do vencimento;
  - a 1ª fatura da clínica em teste é diferente: aparece em "Meu plano" desde o 1º dia, vence no último dia do teste e acompanha as mudanças de vagas e de ciclo até ser paga. Pagar durante o teste não encurta o teste, porque o 1º ciclo começa no fim dos 7 dias (decidido em 15/12/2026);
  - o super admin registra o pagamento à mão;
  - na fatura, o botão "Já paguei" abre um chamado de suporte do tipo financeiro, com o comprovante anexado. Com o comprovante enviado, a clínica não entra em "somente leitura" enquanto o suporte confere, por até 2 dias úteis.
- **RF-PLT-07 [E]** Avisos de cobrança por e-mail e dentro do sistema: fatura gerada, vencendo, vencida, início da tolerância e entrada em "somente leitura". Na tela inicial do dono, o aviso pode ser dispensado até o vencimento; depois de vencida a fatura, ele fica fixo até o pagamento. A clínica bloqueada pela plataforma não recebe esses avisos enquanto estiver bloqueada (decidido em 23/12/2026).
  - **Avisos do teste e da trava** (decididos em 23/12/2026): faltando 3 dias, faltando 1 dia e na manhã seguinte ao fim, às 8h no fuso da clínica. O fim da tolerância usa o mesmo aviso do fim do teste. No sino, para todos os donos; por e-mail, só para quem é titular. Se o servidor estava desligado, o aviso sai quando ele voltar, no mesmo dia.
  - **Quadro no Início dos donos:** com a linha do tempo da assinatura. O do teste aparece só nos últimos 3 dias, e cada pessoa pode dispensar o seu: ele vira uma linha, com "Mostrar o aviso". Acabado o teste, o quadro volta e fica fixo, como o do atraso, o da somente leitura e o do cancelamento.
- **RF-PLT-08 [D]** Integração com um serviço de cobrança (Asaas ou outro), com PIX, boleto e cartão recorrente.
- **RF-PLT-09 [I]** Exportação completa dos dados da clínica (pacientes, fichas, fotos, agenda e financeiro), feita pelo titular.
- **RF-PLT-10 [I]** Eliminação automática dos dados de uma clínica cancelada depois de 90 dias, com avisos por e-mail ao titular antes da data.
- **RF-PLT-19 [E]** Aceite dos documentos da DaskClinic (decidido em 15/12/2026):
  - no cadastro (RF-PLT-01), o titular marca "Li e aceito os Termos de uso, a Política de privacidade e o Contrato de tratamento de dados", com os links para os três textos. Sem o aceite, o cadastro não segue. Na clínica criada pelo super admin (RF-PLT-02), o titular aceita os três ao criar a conta (ajustado em 16/12/2026 para seguir a tela aprovada);
  - quem entra por convite (RF-ACE-04) aceita os Termos de uso e a Política de privacidade ao aceitar o convite, também em "Já tem conta", porque os termos proíbem compartilhar o login (RN-ACE-05). O Contrato de tratamento de dados é aceito só pelo titular, em nome da clínica; no convite de dono que vira titular, ele entra junto;
  - cada aceite registra a pessoa, a clínica, o documento, a versão, a data, a hora e o IP;
  - os Termos e a Política de privacidade são aceitos uma vez por pessoa, e valem em todas as clínicas dela. O Contrato é um aceite por clínica (decidido em 22/12/2026);
  - o aceite entra na auditoria da clínica aberta, em "Acesso e usuários" (decidido em 22/12/2026);
  - os três textos têm páginas públicas, só com a versão atual: `/termos-de-uso`, `/politica-de-privacidade` e `/contrato-de-tratamento-de-dados`. Os links abrem em outra aba (decidido em 22/12/2026);
  - quando uma versão nova começa a valer (RF-ADM-14), ela é exigida no próximo acesso (RN-PLT-16).
- **RF-PLT-20 [D]** Indique uma clínica (decidido em 15/12/2026):
  - em "Meu plano", o titular copia o link e o código de indicação da clínica;
  - ali ele vê as clínicas indicadas, com a situação de cada uma (em teste, pagou ou cancelou), e os créditos ganhos;
  - o link leva ao cadastro com o código já preenchido (RF-PLT-01);
  - os prêmios e as travas estão na RN-PLT-17.

**Regras**
- **RN-PLT-01:** preço = valor base (já inclui 1 vaga) + valor por vaga adicional. A clínica paga pelas vagas contratadas, ocupadas ou não (RN-PLT-02). Todos os recursos em todos os planos.
  - **Primeira tabela de preços,** decidida em 15/12/2026: valor base de **R$ 79,90 por mês** e **R$ 22,90 por mês** por vaga adicional. Os descontos dos ciclos estão na RF-PLT-15. Exemplo no mensal: 3 vagas custam R$ 125,70 e 10 vagas, R$ 286,00.
  - Não há faixas nem teto. Uma clínica grande negocia pelo desconto por clínica (RF-ADM-11).
  - A tabela é cadastrada pelo super admin (RF-ADM-04) e pode mudar seguindo a RN-PLT-12. A promoção de lançamento fica para o lançamento, com os cupons (RF-ADM-11).
  - **Referência de mercado, consultada em 15/12/2026:**
    - **Gestek:** cobra do mesmo jeito. O mensal custa R$ 119,90, o semestral R$ 109,90 por mês e o anual R$ 89,90 por mês. Cada profissional a mais custa R$ 22,90 em qualquer ciclo. No Pix à vista, há mais 5% de desconto. Teste de 7 dias.
    - **Simples Agenda:** cobra por faixas de 1, 3, 5 e 10 profissionais. Com 1 profissional, R$ 89,90 no mensal e R$ 59,90 por mês no anual. Nas faixas maiores, R$ 99,90, R$ 129,90 e R$ 169,90 por mês, que parecem ser os valores do anual. Os descontos são de 17% no semestral e 33% no anual. Teste de 35 dias. O espaço para anexos vai de 1 a 5 GB, conforme a faixa.
    - **AgendeMe:** produto mais simples, sem ficha estética nem fotos. R$ 19,90 por mês com 1 profissional; R$ 99,90 por mês no mensal ou R$ 958,80 por ano com até 5 profissionais. Grátis até os 30 primeiros agendamentos.
    - **Adicionais, para quando existirem (RN-PLT-03):** o Gestek cobra R$ 39,90 por mês pela nota fiscal e R$ 99,90 por mês pela IA no WhatsApp (300 conversas). A Simples Agenda cobra os dois à parte, sem mostrar o preço.
- **RN-PLT-02:** a clínica contrata uma quantidade de **vagas** (decidido em 15/12/2026). Cada pessoa com agenda ocupa uma vaga: os profissionais e os donos que atendem ("Eu também atendo"). A recepção e os donos que não atendem não ocupam vaga e não têm limite. Exemplo com 2 vagas: o dono que atende e mais 1 profissional, ou o dono que não atende e mais 2 profissionais, com quantas recepcionistas a clínica quiser.
- **RN-PLT-03:** adicionais pagos à parte: espaço extra para fotos (RN-PLT-15), nota fiscal de serviço e assistente de IA, quando existirem.
- **RN-PLT-04:** se o teste termina sem pagamento, a clínica vai **direto** para "somente leitura". A tolerância não vale para quem está em teste.
- **RN-PLT-05:** um cliente pagante com fatura vencida tem **7 dias de tolerância**. Depois disso, a clínica vai para "somente leitura".
  - O teste e a tolerância travam na hora exata, às 23:59 do 7º dia, no fuso da clínica (decidido em 23/12/2026).
- **RN-PLT-06:** em "somente leitura", a equipe vê tudo, mas não cria nem altera nada. A exceção são os chamados de suporte, que continuam funcionando (RN-SUP-02). O link público mostra que a agenda online está indisponível.
  - A recepção e o profissional veem uma faixa sem valores nem datas da fatura ("a clínica está em somente leitura; fale com o dono"). Os botões de criar aparecem com cadeado. Os avisos de cobrança continuam só para o dono.
  - Continuam liberados, além dos chamados: o contato com pacientes pelo WhatsApp (inclusive os parabéns), o envio dos pedidos de confirmação dos horários já marcados e o registro da resposta da paciente, e a segurança da própria conta (senha, 2FA e sessões). Nada disso cria dados novos na clínica.
  - As Configurações e a Administração ficam travadas. Só "Meu plano" continua funcionando, para pagar ou reativar. Ali, o titular também pode diminuir as vagas para pagar menos, e o próprio diálogo pergunta quem perde a agenda ou qual convite é cancelado. Usuários continua travado (decidido em 15/12/2026).
  - **Decidido em 23/12/2026:**
    - a faixa aparece em todas as telas também para os donos, com o link "Ver Meu plano". No Início deles, fica só o quadro;
    - o Meu perfil funciona inteiro;
    - um convite não pode ser aceito ("A clínica não está aceitando convites agora. Fale com quem convidou você."), mas pode ser recusado. O prazo de 7 dias dele não muda;
    - a titularidade fica só para ver;
    - na clínica cancelada, as vagas também ficam só para ver.
  - No link público, a agenda não aceita pedidos novos nem remarcações, e os horários já marcados continuam. A paciente ainda confirma ou cancela o horário pelo link do agendamento, e a clínica é avisada.
- **RN-PLT-07:** registrado o pagamento, a clínica volta ao normal na hora, com todos os dados preservados.
- **Clínica bloqueada** (decidido em 23/12/2026): quem está com o sistema aberto sai na hora. Quem é titular lê que o motivo foi por e-mail; a equipe lê desde quando, e que o motivo foi enviado a quem é titular, com o nome. O botão de abrir chamado é para todos.
- **RN-PLT-08:** os dados nunca são apagados por falta de pagamento enquanto a clínica não estiver cancelada.
- **RN-PLT-09:** a clínica cancelada fica 90 dias em "somente leitura", e nesse prazo o titular pode exportar tudo. Se pagar, volta ao normal. Depois dos 90 dias, os dados são eliminados de vez, exceto o que a DaskClinic precisa guardar por obrigação legal, como as faturas da própria assinatura. Assim, a LGPD é cumprida ao fim do contrato. Durante os 90 dias, o dono vê e exporta tudo e pode reativar a assinatura; o link público sai do ar.
- **RN-PLT-10:** uma vaga criada no meio do ciclo é cobrada pelo **mês cheio**: a próxima fatura inclui o valor integral dela no ciclo em que foi criada, além do ciclo seguinte, mesmo que ninguém a ocupe ainda. Diminuir a quantidade vale a partir do ciclo seguinte e não gera devolução. Se uma vaga for retirada e criada de novo no mesmo ciclo, ela é cobrada uma vez só. Nos ciclos semestral e anual, a próxima fatura cobra os meses que faltam até o fim do ciclo, contando o mês da criação como cheio, sem desconto, porque o desconto do ciclo vale só para o valor base (RF-PLT-15). A redução vale na renovação.
- **RN-PLT-11:** o tour aparece uma vez por usuário e por papel. O dono o vê logo depois do passo a passo inicial. A equipe o vê no primeiro acesso, depois da troca obrigatória da senha, se houver. Quem ganha um papel novo, em outra clínica ou na mesma, vê o tour desse papel. Fechar o tour com Esc ou "Pular tour" conta como visto; ele pode ser revisto pelo menu de ajuda.
- **RN-PLT-12:** quando o super admin muda a tabela de preços (RF-ADM-04), as clínicas novas pagam o preço novo assim que a tabela começa a valer, sem precisar de aviso. As atuais passam a pagar a partir de uma data escolhida por ele, com aviso de pelo menos 30 dias por e-mail e no sino. Ciclos semestrais e anuais já pagos não mudam.
  - Decidido em 23/12/2026:
    - o aviso sai no dia em que a tabela é salva: no sino, para todos os donos; por e-mail, só para o titular. As canceladas não recebem, e as bloqueadas recebem;
    - a clínica cujo valor não muda não recebe o aviso;
    - a clínica criada entre o aviso e o preço novo é avisada assim que nasce, e só muda de preço 30 dias depois;
    - quem já pagou o semestre ou o ano muda na renovação;
    - ao cancelar a mudança, as clínicas recebem o aviso de que o preço não muda. Se ainda houver uma mudança anterior agendada, recebem de novo o aviso dela.
- **RN-PLT-13:** o desconto da clínica e o cupom não se somam: vale o maior (RF-ADM-11). Os dois somam com o desconto do ciclo (RF-PLT-15): primeiro sai o desconto do ciclo, no valor base; depois, o cupom ou o desconto da clínica vale sobre o total. No semestral e no anual, um cupom ou desconto de N meses desconta N meses da fatura do ciclo (decidido em 15/12/2026).
- **RN-PLT-14:** regras das vagas (decididas em 15/12/2026):
  - no mínimo 1 vaga, sem máximo;
  - um convite pendente para profissional ocupa vaga até ser aceito ou cancelado;
  - desativar alguém libera a vaga na hora, mas a fatura só diminui se o titular diminuir a quantidade;
  - a quantidade não pode ficar abaixo das vagas ocupadas: antes, é preciso desativar alguém ou cancelar um convite;
  - só o titular muda a quantidade; os outros donos veem as vagas e pedem a ele;
  - um convite que vence ou é cancelado libera a vaga na hora; reenviar o convite mantém a vaga;
  - o titular também muda as vagas com a fatura atrasada, na tolerância. Em "somente leitura", só pode diminuir (RN-PLT-06);
  - quando o super admin muda a quantidade (RF-ADM-03), valem as mesmas regras de cobrança (RN-PLT-10), e vaga de cortesia ele dá pelo desconto da clínica (RF-ADM-11). O motivo é obrigatório, a mudança vai para a auditoria da plataforma e o titular é avisado no sino e por e-mail.
- **RN-PLT-15:** espaço para fotos de cada clínica (P-02, decidida em 15/12/2026):
  - **Cota:** 2 GB com a 1ª vaga e mais 1 GB por vaga a mais, acompanhando o preço (RN-PLT-01). Exemplo: a Clínica Modelo, com 4 vagas, tem 5 GB. Uma foto comprimida ocupa cerca de 400 KB, então 1 GB guarda umas 2.500 fotos; com 113 atendimentos por mês, metade deles com 4 fotos, a clínica usa cerca de 1 GB por ano.
  - **O que conta:** tudo o que a clínica envia e fica guardado: fotos de pacientes, fotos de termos assinados, logo, capa e fotos de perfil. Não contam os anexos de chamados, que são do suporte, nem os ZIPs de exportação, que são temporários.
  - **Avisos:** os donos recebem aviso no sino e numa faixa ao chegar a 80% e a 95% da cota (4.17).
  - **Cota cheia:** aos 100%, só o envio de arquivos novos fica bloqueado. O resto do sistema funciona normalmente, e nada é apagado (RNF-08). Quem tenta enviar vê o motivo. Os donos veem o botão "Mais espaço" (RN-PLT-18); a recepção e as profissionais veem "Peça a um dono".
  - **Mais espaço:** aumentar as vagas já aumenta a cota, e existe o adicional de espaço (RN-PLT-03), em blocos (por exemplo, de 10 GB), contratado em "Meu plano" por qualquer dono (RF-PLT-17, RN-PLT-18).
  - **Diminuir vagas:** se a clínica diminuir as vagas e passar da cota nova, vale a regra da cota cheia, e nada é apagado.
  - **Teste de 7 dias:** vale a cota das vagas escolhidas.
  - **Super admin:** pode dar espaço extra a uma clínica, com motivo obrigatório e registro na auditoria da plataforma (RF-ADM-03).
  - **Números:** os GB e o preço do bloco adicional ficam na tabela de preços (RF-ADM-04) e são revistos no lançamento, com o custo da hospedagem (P-12). No mockup de 18/12/2026, o bloco de exemplo tem **10 GB por R$ 9,90 por mês**, cerca de 25 mil fotos. Mudar o tamanho do bloco vale só para os blocos contratados depois; o preço muda com uma tabela nova, como os outros preços (RN-PLT-12). Na primeira versão, que roda só local, a cota não pesa.
  - **Referência de mercado, consultada em 15/12/2026:**
    - **Simples Agenda:** é a única que mostra uma cota: 1 GB (1 profissional), 2 GB (3), 3 GB (5) e 5 GB (10) para anexos, com fotos de antes e depois no histórico da cliente. Não vende espaço extra. Não informa o que acontece quando o espaço acaba nem o tamanho máximo de um arquivo. Guarda os dados por 60 dias depois da suspensão.
    - **Gestek:** tem galeria de fotos de cada sessão no cadastro da cliente. Não fala de cota no site, nos preços, na central de ajuda nem nos termos; promete "clientes, vendas e registros ilimitados", sem cláusula de uso razoável. A clínica tem 30 dias para exportar os dados depois que o acesso acaba.
    - **AgendeMe:** as páginas públicas não mostram fotos nem anexos.
- **RN-PLT-16:** novo aceite dos documentos (decidido em 15/12/2026):
  - quando uma versão nova começa a valer, cada pessoa que precisa aceitá-la vê, no próximo acesso, a tela "Os termos mudaram", com o resumo do que mudou e o link para o texto inteiro. Só segue quem aceita; quem não aceita pode sair;
  - "próximo acesso" é a entrada no sistema ou a abertura da página. Quem está com o sistema aberto não é interrompido (decidido em 22/12/2026);
  - o aceite é o último passo da entrada, depois da senha, da verificação em duas etapas e da escolha da clínica. Com mais de um documento, aparece um por vez, com "1 de 2" (decidido em 22/12/2026);
  - quem nunca aceitou um documento, como quem entra com a senha temporária, vê a mesma tela com o título "Antes de começar, aceite os termos", sem o que mudou nem o histórico. O histórico mostra a versão nova e as que a pessoa aceitou (decidido em 22/12/2026);
  - Termos de uso e Política de privacidade novos são exigidos de todos os usuários das clínicas (a Política, decidido em 22/12/2026). Um Contrato de tratamento de dados novo trava só o titular, e o resto da equipe continua trabalhando;
  - a equipe da plataforma (super admin e atendente) não aceita esses documentos;
  - a política de privacidade do link (RN-LNK-13) continua sendo aceita pela paciente no agendamento online, e as versões dela também ficam na tela Documentos (RF-ADM-14);
  - os textos de verdade dependem dos documentos jurídicos (P-11). Até lá, valem textos de exemplo, com a faixa "Texto provisório, até a revisão jurídica" (decidido em 22/12/2026).
- **RN-PLT-17:** indicação de clínica (RF-PLT-20, decidido em 15/12/2026):
  - **a indicada** ganha 50% de desconto no valor base por 2 meses: no mensal, nas 2 primeiras faturas; no semestral e no anual, em 2 meses da fatura do ciclo (RN-PLT-13). O desconto segue as regras do cupom: não soma com outro cupom nem com o desconto da clínica, e vale o maior;
  - **quem indicou** ganha um crédito de 1 mês do valor base (R$ 79,90 na primeira tabela) quando a indicada paga a 1ª fatura. Como essa fatura nunca sai zerada, criar uma clínica falsa não dá lucro;
  - o crédito entra na próxima fatura de quem indicou e soma com os outros descontos. O que passar do valor da fatura fica para a seguinte. O saldo de créditos não passa de 12 meses do valor base: acima disso, novas indicações continuam contando, mas só geram crédito quando o saldo baixar;
  - a indicação não conta se a indicada tiver o mesmo e-mail, CNPJ ou CPF de quem indicou, nos dados da clínica ou nos de cobrança;
  - o super admin muda os valores e acompanha as indicações (RF-ADM-16). Tudo vai para a auditoria da plataforma.
- **RN-PLT-18:** espaço extra para fotos (RF-PLT-17, decidido em 17/12/2026):
  - **Quem contrata:** qualquer dono, porque a falta de espaço trava o envio de fotos no atendimento. Quando não é o titular, o titular recebe um aviso (4.17).
  - **Quem tira blocos:** só o titular, como na diminuição de vagas.
  - **Cobrança:** igual à das vagas (RN-PLT-10):
    - o espaço fica liberado na hora;
    - o bloco contratado no meio do ciclo é cobrado pelo mês cheio na próxima fatura, junto com o ciclo seguinte;
    - nos ciclos semestral e anual, cobra os meses que faltam até o fim do ciclo;
    - os descontos dos ciclos não valem para o bloco, como nas vagas (RF-PLT-15).
  - **Tirar blocos:**
    - vale a partir do ciclo seguinte e não gera devolução;
    - se o uso passar da cota nova, vale a regra da cota cheia (RN-PLT-15): só o envio de arquivos novos fica bloqueado, e nada é apagado. A janela avisa isso antes de salvar.
  - **Fatura em atraso:** na tolerância, os donos ainda contratam. Em "somente leitura", o titular só pode tirar blocos (RN-PLT-06).
  - **Registro:** tudo vai para a auditoria, e o super admin vê os blocos de cada clínica (RF-ADM-03). O espaço dado pelo super admin, sem cobrança, continua separado.
  - **Desenho (mockup de 18/12/2026):**
    - em Meu plano, o quadro "Espaço para fotos" mostra o uso, a composição da cota (por exemplo, "5 GB das 4 vagas · nenhum bloco extra") e o botão "Mais espaço". Com blocos, mostra cada bloco, desde quando e o preço. O botão "Tirar o bloco" aparece só para o titular;
    - "Mais espaço" abre uma janela em 2 etapas, a mesma em Meu plano, no Início e no atendimento:
      - na 1ª, "Escolher a quantidade", ela mostra o uso de hoje e os cartões de 1, 2 e 3 blocos ou "Outra quantidade" (de 1 a 10 por vez);
      - na 2ª, "Conferir e contratar", ela mostra a prévia do espaço, da próxima fatura e do valor por mês, a conta, o uso com a cota nova e as regras. A janela não pede senha, como a mudança de vagas;
    - para os outros donos, a janela avisa que o titular recebe um aviso e não deixa tirar blocos;
    - tirar blocos é uma ação à parte, do titular. Antes de confirmar, a janela mostra até quando o bloco fica e avisa, quando o uso passa da cota nova, que o envio de fotos novas vai parar e que nada é apagado;
    - no teste grátis, a 1ª fatura acompanha a mudança, sem o mês cheio, e tirar um bloco vale na hora. Em "somente leitura", "Mais espaço" fica desativado, com o motivo;
    - o cupom vale sobre o total da fatura, com os blocos (RN-PLT-13);
    - a faixa aparece no Início dos donos, abaixo da faixa da fatura, com a barra de uso, "Mais espaço" e "Ver em Meu plano". Ela fica âmbar aos 80% e vermelha aos 95% e aos 100%. Aos 80% e aos 95%, a faixa pode ser dispensada e volta no marco seguinte. Aos 100%, ela fica fixa até a clínica ter espaço de novo;
    - no sino, o aviso de espaço tem uma bolinha vermelha antes do título e conta como não lido. Os outros avisos não lidos têm a bolinha azul;
    - no atendimento, com a cota cheia, tocar em "+ Adicionar foto" mostra o motivo no próprio lugar, na aba Fotos, com a barra de uso:
      - o dono vê "Mais espaço", que abre a janela. Depois de contratar, o envio volta na hora;
      - a profissional e a recepção veem "Peça a um dono para contratar mais espaço.", sem botão;
      - no celular, o mesmo aviso aparece na aba Fotos, e a contratação abre numa folha de baixo;
    - no detalhe da clínica, o super admin e a atendente veem a cota separada em vagas, blocos contratados e espaço dado pelo suporte.

**Situações da assinatura**

| Situação | Quando | O que a clínica pode fazer |
|---|---|---|
| Em teste | Até 7 dias após o cadastro | Tudo, dentro das vagas escolhidas, que podem mudar sem custo |
| Ativa | Fatura paga | Tudo |
| Atrasada | Fatura vencida, até 7 dias (só para quem já pagou alguma vez) | Tudo, com aviso |
| Somente leitura | Fim do teste sem pagamento, ou fim da tolerância | Só ver |
| Cancelada | Pedido de cancelamento ou decisão do super admin | Só ver e exportar, por 90 dias; depois os dados são eliminados |
| Bloqueada | Decisão do super admin, por fraude, abuso ou ordem judicial (RN-ADM-02) | Nada: a equipe só consegue abrir chamado. Ao desbloquear, a clínica volta à situação anterior |

### 4.2 Acesso e usuários (ACE)

**Requisitos**
- **RF-ACE-01 [E]** Login com e-mail e senha (números herdados do DaskFinances):
  - opção "manter conectado": com ela, a sessão dura 7 dias; sem ela, termina ao fechar o navegador ou depois de 12 horas sem uso;
  - captcha Turnstile a partir da 3ª falha seguida. Com o serviço da Cloudflare fora do ar, o login segue sem ele (decidido em 22/12/2026);
  - bloqueio temporário de 30 minutos depois de 5 falhas. O bloqueio é da conta naquele endereço de rede (IP), e não da conta inteira: ninguém consegue trancar o dono fora errando a senha dele de outro lugar (decidido em 22/12/2026);
  - a mensagem de senha errada não diz se o e-mail existe;
  - passados os 30 minutos do bloqueio, o formulário volta sozinho, com o e-mail preenchido (decidido em 22/12/2026);
  - se a sessão termina com o sistema aberto, a pessoa vai para o login com o aviso "A sua sessão terminou. Entre de novo." e, na mesma conta e na mesma clínica, volta à tela em que estava. Em outra, vai ao Início (decidido em 22/12/2026);
  - dentro do sistema, 5 erros ao confirmar com a própria senha encerram a sessão. Quem entra de novo começa a contagem do zero (decidido em 22/12/2026).
- **RF-ACE-02 [E]** Recuperação de senha por e-mail. A resposta é sempre a mesma, exista a conta ou não. O link vale 1 hora e só pode ser usado uma vez; o reenvio espera 60 segundos, com no máximo 3 por hora. Redefinir a senha encerra todas as sessões abertas.
- **RF-ACE-03 [E]** Quem tem mais de uma clínica escolhe a clínica depois do login e pode trocar a qualquer momento, sem sair. No computador, a troca fica na barra do topo; no celular, na lista do avatar, em "Trocar de clínica". Quem tem uma clínica só vê o nome dela na barra do topo, sem botão, e não vê a troca no celular (escolhas do usuário em 21/12/2026). A clínica é a mesma em todas as abas do navegador: ao trocar em uma, a outra vai ao Início da clínica nova e avisa (decidido em 22/12/2026).
- **RF-ACE-04 [E]** Convite por e-mail, já com o papel definido. Quem aceita cria a conta ou, se já tiver uma, vincula a clínica a ela. O link do convite vale 7 dias, como no DaskFinances.
  - Decidido em 23/12/2026:
    - quem já tem conta aceita com a própria senha, mesmo que já esteja conectado, e com o código, se usa o 2FA;
    - entre os envios ao mesmo endereço, 60 segundos, e no máximo 3 por hora. Reenviar troca o link, e o anterior deixa de valer;
    - "Recusar" cancela o convite: ele sai da lista, libera a vaga e fica na auditoria;
    - quem convidou é avisado no sino quando o convite é aceito; no sino e por e-mail quando é recusado ou quando a pessoa pede um convite novo. Quem reenvia passa a ser quem convidou. Se essa pessoa não é mais dona, o aviso vai para o titular;
    - "Cancelar convite", em Usuários, pergunta antes: o link para de funcionar (decidido em 24/12/2026);
    - um convite vencido de profissional, sem vaga livre, mostra as vagas antes do envio;
    - uma conta da equipe da plataforma não entra em clínicas.
- **RF-ACE-05 [E]** Criação com senha temporária.
  - O dono cria o usuário e digita a senha temporária, como no DaskFinances. Ela segue a mesma política de senha (RN-ACE-10).
  - A senha expira em 24 horas. Vencida, o dono define outra na tela de usuários.
  - No primeiro acesso, a troca é obrigatória. Até trocar, a pessoa não consegue fazer mais nada no sistema, como no DaskFinances.
  - Decidido em 23/12/2026: um e-mail que já tem conta é recusado, e a tela oferece o convite sem perder o que foi digitado. "Definir outra senha" aparece só enquanto a pessoa não trocou a temporária, vencida ou não.
- **RF-ACE-06 [E]** Desativar e reativar funcionários, e mudar o papel de cada um. As contas só são criadas em Administração › Usuários. Configurações › Profissionais lista quem tem agenda. O "Eu também atendo" do dono (RN-ACE-03) fica em Usuários e ocupa uma vaga. Sem vaga livre, o titular pode aumentar a quantidade ali mesmo (RF-PLT-18). Em Usuários, o dono também edita os dados de cada pessoa da equipe: nome, celular e e-mail de acesso (RN-ACE-16).
  - Decidido em 23/12/2026:
    - a mudança de papel avisa a pessoa no sino, e a reativação, por e-mail. A desativação não avisa;
    - o 2FA de quem é dono de outra clínica só o suporte desliga. Nome, celular e e-mail continuam editáveis;
    - cada pessoa escolhe ver a equipe em cartões ou em tabela, e o sistema lembra.
- **RF-ACE-07 [E]** 2FA por aplicativo autenticador (TOTP), com códigos de recuperação. Obrigatório para o super admin e o atendente, e opcional para os demais, a não ser que a clínica o exija (RF-ACE-13). Eles configuram o 2FA no primeiro acesso. No login, a etapa do código vale 5 minutos, com 5 tentativas. São 10 códigos de recuperação, cada um de uso único. Eles aparecem uma vez, e sair dessa etapa sem guardá-los pede confirmação (decidido em 22/12/2026). Se alguém da recepção ou um profissional perder o aparelho e os códigos, qualquer dono pode desligar o 2FA dessa pessoa em Usuários, confirmando com a própria senha. A ação vai para a auditoria e a pessoa recebe um aviso de segurança. Desligar o próprio 2FA e gerar códigos novos pedem a senha e um código. A equipe da plataforma não desliga o dela (decidido em 22/12/2026). O 2FA de um dono só o suporte desliga, depois de confirmar a identidade.
- **RF-ACE-08 [E]** "Minhas sessões": ver os aparelhos conectados e encerrar sessões. A lista mostra o endereço (IP) inteiro, no lugar do local aproximado (decidido em 22/12/2026).
- **RF-ACE-09 [I]** Aviso de acesso por aparelho novo, com o link "não fui eu" (decidido em 22/12/2026):
  - aparelho novo é um navegador que nunca entrou naquela conta. Ele é reconhecido por um cookie próprio, de 1 ano. A primeira entrada da conta não avisa;
  - o aviso vai por e-mail e no sino. O do sino abre o Meu perfil, e o link "não fui eu" fica só no e-mail. Ele vale 24 horas e uma vez;
  - o link abre uma página sem login, que mostra o acesso. Só o botão age: encerra todas as sessões, bloqueia a senha atual e leva a criar uma nova;
  - quem fecha a página antes de criar a senha volta pelo "Esqueci a senha". O login diz que a senha foi bloqueada só a quem digita a senha certa, com o link "Criar uma senha nova".
- **RF-ACE-10 [E]** Transferência de titularidade:
  - o titular escolhe um dono que já existe e confirma com a senha. Para passar a alguém de fora, primeiro ele convida essa pessoa como dono;
  - o escolhido recebe o pedido por e-mail e no sino e precisa aceitar ou recusar. O pedido não vence: até a resposta, nada muda, e o titular pode cancelar o pedido;
  - depois do aceite, o antigo titular continua dono, e os dados de cobrança seguem os mesmos até o novo titular mudar.
  - Decidido em 23/12/2026:
    - quem recebe o pedido responde na mesma tela, Administração › Transferir a titularidade. Aceitar pede a senha; recusar não pede, mas pergunta antes. Sem pedido aberto, os outros donos só veem quem é titular;
    - são 60 segundos entre dois pedidos à mesma pessoa, e no máximo 3 por hora;
    - se o escolhido for desativado ou deixar de ser dono, o pedido é cancelado sozinho e fica na auditoria. A janela de desativar ou de mudar o papel avisa antes;
    - o pedido, o aceite e a recusa avisam no sino e por e-mail. O cancelamento, só no sino;
    - o quadro "Pronto: Paulo é titular" fica para quem passou a titularidade até a próxima transferência;
    - a lista do que fica igual mostra o ciclo e o valor por mês. O CNPJ, o e-mail de cobrança e a fatura entram nela com o Meu plano completo.
- **RF-ACE-11 [D]** Permissões personalizadas por usuário (decidido em 17/12/2026):
  - a pessoa continua com o papel, e o dono liga ou desliga permissões só para ela. O que não foi ajustado segue o papel;
  - em Usuários, a coluna Ações ganha "Permissões", que abre a página das permissões daquela pessoa. A coluna Papel mostra a etiqueta "Ajustado", com o número de linhas mudadas;
  - a página mostra os grupos da matriz 3.3 (Agenda, Pacientes e ficha, Financeiro e vendas, Gestão da clínica), cada um recolhível. Cada linha mostra o padrão do papel e um seletor com os mesmos níveis da matriz, por exemplo "Não / Só a própria / Todas";
  - as linhas mudadas ficam marcadas "Diferente do papel", com "Voltar ao padrão";
  - as linhas fixas aparecem com um cadeado e o motivo;
  - as regras estão na RN-ACE-18.
- **RF-ACE-12 [D]** Tema escuro opcional, escolhido por cada usuário. O claro é o padrão. As cores do escuro vêm do DaskFinances (principal em ciano #00C8FF sobre cinza-grafite). O link público fica sempre no tema claro, com a cor da clínica. Decidido na rodada 11:
  - as opções são só Claro e Escuro, sem "automático". A escolha fica salva na conta e vale em todos os aparelhos e em todas as clínicas da pessoa. A troca vale na hora, sem salvar;
  - a troca fica em dois lugares: na seção Tema do "Meu perfil" e no botão de sol e lua da barra do topo, ao lado do sino, como no DaskFinances. O botão grava a escolha na conta, como o Meu perfil, e existe também na área da plataforma (super admin e atendente) e no celular;
  - dentro do sistema vale sempre o tema da conta, e não o que estava no aparelho (decidido em 22/12/2026);
  - as telas antes do login (login, cadastro, 2FA, esqueci e redefinir a senha, aceitar convite) não têm o botão. Elas usam o último tema usado naquele aparelho, guardado no navegador. Sem esse registro, abrem no claro;
  - no celular, a barra do navegador e a abertura do app instalado (PWA) seguem o tema.
- **RF-ACE-13 [I]** Exigir o 2FA da equipe (decidido em 15/12/2026):
  - em Administração › Usuários, o dono marca os papéis que precisam do 2FA: donos, recepção e profissionais. Por padrão, nenhum;
  - qualquer dono liga e desliga, confirmando com a senha, e a mudança vai para a auditoria;
  - antes de salvar, o dono vê quem dos papéis marcados ainda não tem o 2FA. A lista de usuários mostra quem tem;
  - quem não tem precisa configurar já no próximo login, ou ao reabrir a página: a tela "A clínica exige o 2FA" leva à configuração (RF-ACE-07), e a pessoa só entra depois de concluir (RN-ACE-17);
  - ao ligar a exigência, quem é daquele papel e não tem o 2FA recebe um aviso no sino (decidido em 23/12/2026).

**Regras**
- **RN-ACE-10:** a senha segue a política herdada do DaskFinances: no mínimo 8 caracteres, com maiúscula, minúscula, número e símbolo.
- **RN-ACE-11:** convites e senhas temporárias expiram. Um convite vencido pode ser reenviado. No convite vencido, o botão "Pedir um convite novo" avisa o dono.
- **RN-ACE-12:** trocar o e-mail em "Meu perfil" só vale depois de confirmar um código enviado ao e-mail novo. O código segue os números do cadastro (15 minutos, 5 tentativas, reenvio depois de 60 segundos, no máximo 3 por hora). Depois da troca, o e-mail antigo recebe um aviso de segurança com o link "não fui eu".
  - começar a troca pede a senha atual, e 5 senhas erradas em 15 minutos encerram a sessão. Já 5 códigos errados só matam o código: a pessoa pede outro (decidido em 22/12/2026, como os itens abaixo);
  - se o e-mail novo já é de outra conta, a tela não diz: segue igual, e quem usa o e-mail recebe uma mensagem;
  - confirmada a troca, todos os outros aparelhos saem;
  - o "não fui eu" desfaz a troca: volta o e-mail antigo, encerra todas as sessões, bloqueia a senha e leva a criar outra. Vale 24 horas e uma vez.
- **RN-ACE-13:** só o titular cria, promove, rebaixa ou desativa donos. Os outros donos convidam, mudam o papel e desativam recepção e profissionais.
- **RN-ACE-14:** o tema escuro muda só a aparência do sistema. Ficam sempre no claro:
  - o link público, a página pública do orçamento, o termo pelo link e a pesquisa de satisfação;
  - o modo paciente (RF-ATD-16);
  - a declaração de comparecimento, as orientações em PDF e o vale-presente;
  - o recibo, o PDF do orçamento, os relatórios em PDF, as exportações, a impressão de qualquer tela e os e-mails;
  - as prévias do que a paciente vê, dentro do sistema: o link público em Configurações, as mensagens de WhatsApp e o logo em Dados da clínica.

  O tema nunca altera as fotos do atendimento, e o visualizador usa um fundo neutro.
- **RN-ACE-15:** cores no tema escuro.
  - Cada cor das 8 situações da agenda e da paleta das profissionais tem um par pronto para o escuro. A dona escolhe a cor uma vez, e o sistema usa o par certo em cada tema.
  - Na agenda, nos dois temas, o bloco leva a cor da profissional (no escuro, num tom escuro da mesma cor), e a situação aparece na etiqueta. Só Solicitado (contorno tracejado) e Cancelado (bloco apagado) mudam o bloco.
  - Os gráficos usam a paleta escura do DaskFinances, com o ciano como primeira cor.
  - Os botões em ciano têm texto escuro (#0B0D10), porque o branco sobre o ciano fica ilegível. O vermelho #FF5252 fica nos botões, selos e no número do sino, sempre com texto escuro; o texto de erro usa #FF8A80.
  - A borda dos campos é #80848D, porque a #3A3D44 do DaskFinances não chega a 3:1.
  - As faixas de alerta (somente leitura, acesso de suporte "ver como" e manutenção) mantêm a cor de alerta, ajustada ao escuro.
  - Todos os pares de cor passam no contraste AA (RNF-10). As cores dos dois temas estão na seção 8, em "Cores dos temas".
- **RN-ACE-16:** editar os dados de outra pessoa da equipe (decidido em 14/12/2026, na revisão da versão final do mockup):
  - qualquer dono edita o nome, o celular e o e-mail de acesso de recepção e profissionais; os dados de outros donos, só o titular (RN-ACE-13);
  - salvar pede a senha de quem edita. A mudança vai para a auditoria, e a pessoa recebe um aviso de segurança;
  - nome e celular são da conta, então a mudança aparece em todas as clínicas da pessoa;
  - o e-mail novo só passa a ser o login depois que a pessoa confirma o código enviado a ele, com os números da RN-ACE-12. Até lá, ela continua entrando com o e-mail antigo, que recebe o aviso com o link "não fui eu";
  - o e-mail do código leva ao "Meu perfil", onde a pessoa o digita. Vencido o código, a troca continua aguardando, e a pessoa pede outro. O dono pode cancelar a troca em Usuários (decidido em 23/12/2026);
  - o "não fui eu" de uma troca pedida pela clínica e ainda não confirmada só cancela a troca, e quem pediu é avisado no sino. A senha e as sessões ficam (decidido em 23/12/2026);
  - no convite pendente, corrigir o e-mail cancela o link anterior e manda um convite novo para o endereço certo;
  - o super admin só troca o e-mail de acesso, e só no suporte: para quem perdeu o acesso ao e-mail e a clínica não consegue resolver, como o próprio titular. Ele faz isso na aba Equipe da página da clínica (RF-ADM-01), depois de confirmar a identidade, com a senha e o motivo. A troca vai para a auditoria da clínica e da plataforma, e a pessoa recebe o aviso. O atendente não troca.
  - na troca feita pelo suporte (decidido em 23/12/2026): o e-mail novo recebe um link, que vale 24 horas, e a página pede só um clique em "Confirmar", sem senha. O e-mail antigo e o sino avisam na hora do pedido, com o "não fui eu", que cancela a troca e avisa no sino o super admin que pediu;
  - na mesma aba, o super admin desliga o 2FA de quem perdeu o celular e os códigos, com a identidade confirmada, o motivo e a senha. A pessoa é avisada (decidido em 23/12/2026).
- **RN-ACE-17:** exigência do 2FA pela clínica (RF-ACE-13, decidido em 15/12/2026):
  - o 2FA é da conta. Por isso, quem tem um papel exigido em qualquer uma das suas clínicas passa a usar o 2FA no login, e ele vale em todas elas;
  - enquanto alguma clínica exigir, a pessoa não consegue desligar o próprio 2FA em "Meu perfil";
  - quem perde o aparelho segue a RF-ACE-07 e configura o 2FA de novo no próximo login;
  - quem já está com o sistema aberto continua até reabrir a página ou entrar de novo (decidido em 23/12/2026);
  - ao reabrir a página, a configuração pede a senha antes do QR code, para ninguém ligar o 2FA de outra pessoa num aparelho deixado aberto. Logo depois do login, não pede (decidido em 23/12/2026).
- **RN-ACE-18:** permissões personalizadas (RF-ACE-11, decidido em 17/12/2026):
  - **Quem ajusta:** qualquer dono, só de recepção e profissionais. Os donos não têm ajuste: têm tudo do papel de dono.
  - **Linhas fixas,** que nunca mudam:
    - a ficha, as fotos e os termos nunca vão para quem não atende a paciente (RN-ATD-01);
    - o que é só do titular nunca é liberado: Meu plano, vagas, titularidade, criar e mudar donos (RN-ACE-13);
    - as permissões de "Todos os usuários" nunca são tiradas.
  - **Mudar o papel:** antes de salvar o papel novo, a tela avisa quantos e quais ajustes serão apagados. A pessoa começa do padrão do papel novo.
  - **A pessoa fica sabendo:** recebe um aviso no sino quando as suas permissões mudam (4.17). O Meu perfil tem "O que eu posso fazer", com a lista do papel e as diferenças marcadas.
  - **Em todo o sistema:** os menus, os botões, os avisos (RN-NOT-01) e a API seguem as permissões da pessoa, ou seja, o papel com os ajustes.
  - **Auditoria:** toda mudança vai para a auditoria, com o antes e o depois de cada linha.
  - **Desenho (mockup de 18/12/2026):**
    - em Usuários, o botão "Permissões" aparece só para as pessoas ativas da recepção e os profissionais ativos. Convites e desativados não têm. A etiqueta "Ajustado · N" abre a janela "Ajustes de…", com cada linha diferente (o padrão do papel, o valor da pessoa e a marca "Liberado" ou "Tirado") e com quem mudou e quando;
    - ao mudar o papel de quem tem ajustes, a janela ganha uma 2ª etapa, "O que muda". Ela lista os ajustes que serão apagados, com o valor de hoje e o padrão do papel novo;
    - a página das permissões tem um cartão por grupo, com os níveis em botões, e cada linha mostra o padrão do papel. As linhas diferentes também aparecem num cartão "Diferente do papel", no topo. As fixas ficam reunidas por motivo, dentro de cada grupo;
    - os níveis de cada linha são os da matriz 3.3 para o papel da pessoa, mais "Não" quando faz sentido. Por exemplo, em "Ver a agenda", a recepção tem "Não / Todas" e a profissional tem "Só a própria / Todas". A lista completa, com as 59 linhas, está na tela `vf-r19b-permissoes-pessoa`;
    - além das linhas fixas da regra, também são fixas:
      - as que são só dos donos: Usuários, desligar e exigir o 2FA, ajustar as permissões e contratar espaço extra;
      - para a recepção, "Criar orçamento a partir da avaliação", porque o orçamento nasce da avaliação, dentro da ficha;
      - também para a recepção, "Escrever a versão própria do protocolo", porque só quem realiza o serviço escreve a sua versão.

      Com isso, a recepção tem 16 linhas fixas e a profissional, 14;
    - as mudanças se juntam numa barra "N mudanças não salvas", com Descartar e Salvar, e há também "Voltar tudo ao padrão". Salvar abre uma janela em 2 etapas:
      - revisar o antes e o depois de cada linha e o que muda para a pessoa (por exemplo, "o menu dela ganha Estoque");
      - confirmar com a senha de quem muda;
    - o aviso "Suas permissões mudaram" diz o que foi liberado ou tirado e leva ao "O que eu posso fazer". É fixo: não pode ser desligado nas preferências;
    - o "O que eu posso fazer" existe para a recepção e os profissionais; os donos não têm. Ele mostra:
      - o papel, quantos ajustes a pessoa tem e a última mudança;
      - as diferenças num cartão em destaque, cada uma com "O que muda para você" (o que libera e onde aparece);
      - os grupos em cartões e as fixas reunidas;
      - o filtro "Todas / Só as diferentes / Só as fixas" e a busca.

      A pessoa só vê. Para pedir uma mudança, ela fala com um dono.

### 4.3 Configurações da clínica (CFG)

- **RF-CFG-01 [E]** Dados da clínica: nome, nome no link (`daskclinic.com.br/nome-da-clinica`), logo, cor, CNPJ ou CPF, endereço, telefone/WhatsApp, Instagram e fuso horário. A cor da clínica vale para o link público, a página pública do orçamento e os PDFs (recibo, orçamento, declaração de comparecimento, orientações e vale-presente). Dentro do sistema, as cores continuam as da DaskClinic.
  - **Preenchimento** (decidido em 25/12/2026): só o nome, o fuso e o nome no link são obrigatórios. O resto pode ficar vazio, mas o que for preenchido precisa ser válido.
  - **CEP** (decidido em 25/12/2026): a rua, o bairro e a cidade vêm do ViaCEP, consultado pela nossa API. Sem resposta, a pessoa preenche à mão.
  - **Logo** (decidido em 25/12/2026): PNG ou JPG de até 2 MB, inteiro e sem corte. Vale na hora, sem passar pela barra de salvar. Os dados escondidos no arquivo, como o aparelho e o local, são apagados.
  - **"Para revisar agora"** (decidido em 25/12/2026): uma linha para o logo, o documento, o contato e o endereço vazios, com um botão que leva ao campo. O cartão some quando tudo está preenchido. As outras áreas acrescentam os seus itens quando existirem.
- **RF-CFG-02 [E]** Horário de funcionamento por dia da semana, com um ou dois períodos. A clínica nova abre de segunda a sexta, das 08:00 às 18:00 (decidido em 25/12/2026). Dois períodos podem ser colados, mas não se cruzar.
- **RF-CFG-03 [E]** Feriados: os nacionais já vêm cadastrados e a clínica decide se fecha. Também é possível bloquear um período para a clínica toda, como um recesso. Os feriados estaduais e municipais a clínica cadastra à mão.
  - Os nacionais não incluem o Carnaval nem o Corpus Christi, e todos começam em "Fecha" (decidido em 25/12/2026).
- **RF-CFG-04 [E]** Formas de pagamento aceitas: dinheiro, PIX, débito, crédito à vista, crédito parcelado e outras. Cada uma pode ser ativada ou desativada.
- **RF-CFG-05 [E]** Limite de desconto da recepção, em %.
- **RF-CFG-06 [E]** Regras da avaliação: se é cobrada e, se for, se o valor é descontado do procedimento.
- **RF-CFG-07 [E]** Regras do link público (ver 4.8), com o link da clínica para avaliações no Google (RF-LNK-10).
- **RF-CFG-08 [E]** Modo do caixa: único ou um por profissional.
- **RF-CFG-09 [E]** Modelos de ficha e de termos (ver 4.9).
- **RF-CFG-10 [E]** Modelos de mensagens de WhatsApp (ver 4.16).
- **RF-CFG-11 [I]** Taxas de cartão por bandeira e número de parcelas. É uma tabela só, de débito e de crédito por bandeira e parcelas, sem separar por maquininha.
- **RF-CFG-12 [I]** Base de cálculo da comissão: valor pago (padrão) ou valor líquido.
- **RF-CFG-13 [I]** Parâmetros do painel de dinheiro parado:
  - paciente sumido: padrão de 90 dias sem atendimento;
  - pacote parado: padrão de 30 dias sem sessão feita e nenhuma sessão marcada (o pacote com a próxima sessão já marcada não conta como parado);
  - lembrete de orçamento aberto: padrão de 5 dias.
- **RF-CFG-14 [E]** Antecedência do aviso de paciente próximo do horário: padrão de 15 minutos, de 5 a 60 (RF-NOT-05).
- **RF-CFG-15 [I]** Parâmetros financeiros e de estoque: o dia do pagamento das comissões (padrão: dia 5, RN-COM-05), o saldo inicial do fluxo de caixa (RN-FIN-09) e o prazo do alerta de validade (padrão: 60 dias, RF-EST-04). O dia do pagamento das comissões é um campo só, que aparece também em Configurações › Comissões.
- **RF-CFG-16 [I]** Faltas (decidido em 15/12/2026): o número de faltas e o período que dão a etiqueta "Faltosa" (padrão: 2 faltas em 6 meses, RN-AGE-10), e a taxa de falta, desligada por padrão, com o valor em R$ (RN-AGE-11).
- **RF-CFG-17 [I]** Metas do mês, da clínica e de cada profissional, em Configurações › Metas (RF-REL-13).
- **RF-CFG-18 [D]** Agenda no calendário do celular (RF-AGE-16): vem ligada, e o dono pode desligar para a clínica toda.
- **RF-CFG-19 [I]** Validade padrão do vale-presente: 12 meses (RF-FIN-12).
- **RF-CFG-20 [I]** Salas e equipamentos (RF-AGE-12, decidido em 17/12/2026): uma página própria em Configurações, com a tabela de nome, tipo (sala ou equipamento), quantidade (só nos equipamentos), serviços que usam e situação. Ativar e desativar seguem a RN-AGE-16.

**Regras**
- **RN-CFG-01:** o nome no link é único na plataforma. Se mudar, o endereço antigo deixa de funcionar, e o sistema avisa antes de salvar. Os links de agendamento e de orçamento já enviados não dependem do nome no link e continuam funcionando.
  - O nome antigo fica reservado por 90 dias, e só a própria clínica pode voltar a ele (decidido em 25/12/2026).
  - São até 3 trocas em 90 dias, contando a volta a um nome antigo. Depois, a tela diz a data em que a próxima fica livre (decidido em 25/12/2026).
- **RN-CFG-02:** só o dono altera o horário de funcionamento e os feriados. As exceções do dia a dia são feitas com bloqueios na agenda (RF-AGE-06), que a recepção também pode criar.
- **RN-CFG-03:** antes de salvar uma mudança no horário de funcionamento, um feriado ou um recesso, o sistema mostra o que fica de fora. Os agendamentos já marcados continuam marcados e ficam destacados para remarcar. As partes das grades dos profissionais que ficarem fora do novo horário deixam de valer: elas são cortadas de vez, e a janela de salvar lista quem perde horários (decidido em 25/12/2026).
- **RN-CFG-05** (decidido em 25/12/2026): feriados e recessos.
  - Só entram datas de hoje em diante. O que já terminou sai da lista e fica guardado.
  - Um dia só tem um feriado, contando os nacionais, e dois recessos não se cruzam. O repetido é recusado com aviso. Um recesso pode passar por um feriado.
  - Remover um recesso em andamento o termina ontem: a clínica volta a abrir hoje, e os dias que passaram continuam registrados.
  - Com um feriado ou um recesso preenchido e não adicionado, a tela avisa e não abre a janela de salvar.
- **RN-CFG-04:** toda mudança de configuração vai para a auditoria, com o antes e o depois. A mudança não altera o que já foi calculado: uma regra de comissão nova vale para os atendimentos finalizados a partir dela, e as fichas já preenchidas mantêm a versão do modelo em que foram feitas. O CPF é gravado na auditoria pela metade, como `***.982.247-**` (decidido em 25/12/2026); o CNPJ, inteiro.
- **RN-CFG-06** (decidido em 25/12/2026): a foto da conta, no Meu perfil, é cortada em quadrado e não conta no espaço de nenhuma clínica. A do perfil profissional conta no espaço da clínica.

### 4.4 Profissionais (PRO)

- **RF-PRO-01 [E]** Perfil profissional de cada usuário com agenda: nome de exibição, especialidade, registro no conselho (CRM, CRBM, COREN etc., opcional), foto e cor na agenda.
- **RF-PRO-02 [E]** Grade de horários por dia da semana, com intervalos, sempre dentro do horário de funcionamento da clínica.
- **RF-PRO-03 [E]** Serviços que o profissional realiza.
- **RF-PRO-04 [E]** Se o profissional aparece ou não no link público.
- **RF-PRO-05 [I]** Regras de comissão por profissional e por serviço, em percentual ou valor fixo.
- **RF-PRO-06 [I]** Sala preferida, opcional (decidido em 17/12/2026): quando o serviço aceita várias salas, o sistema escolhe primeiro a dela (RN-AGE-16).

**Regras**
- **RN-PRO-01:** um profissional só pode ser agendado nos serviços que realiza.
- **RN-PRO-02:** o profissional edita, em "Meu perfil", o próprio perfil profissional (foto, nome de exibição, especialidade e registro no conselho) e a própria grade de horários, sempre dentro do horário de funcionamento da clínica. Os serviços que realiza, a comissão, a cor na agenda e a presença no link público ficam com o dono. O dono que também atende edita o próprio perfil profissional e a própria grade do mesmo jeito, em "Meu perfil"; os serviços, a comissão, a cor e o link público dele ficam em Configurações › Profissionais.
- **RN-PRO-03:** se uma mudança na grade deixar agendamentos fora dela, eles continuam marcados e ficam destacados na agenda. A mudança de grade fica registrada na auditoria.
- **RN-PRO-04** (decidido em 25/12/2026): quem passa a atender (convite aceito, conta criada ou "Eu também atendo") ganha o perfil com o nome da conta, a primeira cor livre, a grade vazia, sem serviços e fora do link público.
- **RN-PRO-05** (decidido em 25/12/2026): um profissional pode ficar sem serviços, e um serviço, sem ninguém. A tela só avisa que assim não dá para agendar.
- **RN-PRO-06** (decidido em 25/12/2026): ao desmarcar um serviço, o preço, a duração e a versão do protocolo próprios ficam guardados e voltam se ele for marcado de novo. Se, nesse meio-tempo, a espera do serviço muda e não cabe mais na duração guardada, só essa duração é apagada, e a pessoa volta com a do serviço.
- **RN-PRO-07** (decidido em 25/12/2026): o aviso "Sem registro no conselho" aparece só para quem faz algum serviço ativo de Injetáveis, mesmo com a categoria renomeada. O registro continua opcional.
- **RN-PRO-08** (decidido em 25/12/2026): quem deixa de atender ou tem o acesso desativado fica com o perfil guardado. Ao voltar, tudo volta como estava, também a presença no link público.
- **RN-PRO-09** (decidido em 25/12/2026): os limites. Nome de exibição até 120 letras, especialidade até 80 e registro até 40; até 2 períodos por dia na tela. Preço e duração próprios têm os limites do serviço (RN-SRV-07), e a espera precisa caber na duração própria.

### 4.5 Serviços (SRV)

- **RF-SRV-01 [E]** Catálogo único em que cada serviço tem um tipo: **Consulta** (avaliação, retorno ou outra) ou **Procedimento**.
- **RF-SRV-02 [E]** Campos: nome, categoria (facial, corporal, injetáveis, capilar, outros, editável), duração, preço padrão, cor, profissionais que realizam, ativo ou inativo. Os limites e o nome repetido estão na RN-SRV-06 e na RN-SRV-07 (decidido em 25/12/2026).
  - As categorias são sempre as 5, e a clínica só muda o nome delas. Não pode haver duas com o mesmo nome, e ele tem até 40 letras. "Renomear categorias" tem o "Cancelar" (decidido em 25/12/2026).
- **RF-SRV-03 [E]** Tempo de preparo (bloqueia a agenda depois do atendimento) e tempo de espera (início e duração do intervalo em que o profissional fica livre). Os dois são opcionais.
- **RF-SRV-04 [E]** Orientações de antes e depois do procedimento, em texto, que podem ser enviadas pelo WhatsApp.
- **RF-SRV-05 [E]** No link público: se o serviço aparece online e se o preço é mostrado.
  - Num serviço novo, escolher Consulta e Avaliação liga "Aparece no link público", e os outros tipos a desligam, até a pessoa mexer na chave (decidido em 25/12/2026).
- **RF-SRV-06 [I]** Prazo de retorno (por exemplo, retoque em 15 dias ou manutenção em 4 meses), que alimenta a lista de retornos a contatar.
- **RF-SRV-07 [I]** Número de sessões sugerido.
- **RF-SRV-08 [I]** Termo de consentimento vinculado ao serviço. O termo pode ser marcado como obrigatório (RF-ATD-14), e o dono escolhe quanto tempo a assinatura vale: uma vez, até o texto do termo mudar (padrão), ou a cada sessão.
- **RF-SRV-09 [I]** Insumos consumidos e a quantidade padrão de cada um (ver 4.14).
- **RF-SRV-10 [D]** Protocolo do procedimento, para consulta durante o atendimento (decidido em 17/12/2026):
  - **Formato:** passos numerados, cada um com o seu texto. Exemplo: 1. Higienizar a pele; 2. Marcar os pontos; 3. Aplicar; 4. Orientar a paciente. Na 1ª versão o protocolo é só texto, sem anexos.
  - **Protocolo da clínica:** a dona escreve, numa seção "Protocolo" da tela do serviço.
  - **Versão da profissional:** cada profissional pode ter a sua versão de um serviço que realiza (RN-SRV-05).
  - **No atendimento:** o botão "Ver protocolo" fica perto da "Evolução de hoje" e só aparece quando há protocolo. No computador, abre um painel ao lado, sem sair da evolução. No celular, abre uma folha que sobe.
  - **Quem vê:** quem atende o serviço. A recepção não vê.
- **RF-SRV-11 [I]** Contraindicações (decidido em 15/12/2026): as respostas da anamnese que geram alerta para o serviço, cada uma com o nível "Atenção" ou "Contraindicado" (RN-ATD-08). Exemplos: toxina com gestação ou doença neuromuscular; ácidos com isotretinoína; preenchimento com anticoagulante. Os serviços pré-carregados no passo a passo inicial (RF-PLT-03) já vêm com sugestões conforme o tipo de clínica, que o dono revisa.
- **RF-SRV-12 [I]** Pós-atendimento (decidido em 15/12/2026): quantos dias depois do atendimento a paciente entra na fila de pós-atendimento (RF-AGE-17). O padrão é 1 dia nos procedimentos; nas consultas, vem desligado.
- **RF-SRV-13 [I]** O que o serviço usa (decidido em 17/12/2026): na seção "Tempo na agenda", o campo "Usa" escolhe as salas e os equipamentos do serviço (RN-AGE-16). Só aparece quando a clínica tem salas ou equipamentos cadastrados.

**Regras**
- **RN-SRV-01:** o preço padrão pode ser alterado no atendimento.
- **RN-SRV-02:** serviços nunca são excluídos, só inativados, mesmo os criados por engano. Um serviço inativo não aparece em novos agendamentos, mas continua no histórico. A lista de serviços tem um filtro para mostrar os inativos, e dali dá para reativar. Ao inativar, o sistema mostra quantos agendamentos futuros e quantos pacotes já vendidos usam o serviço; eles continuam valendo.
- **RN-SRV-03:** um retorno pode ser vinculado ao procedimento de origem e ter valor zero.
- **RN-SRV-04:** o serviço tem preço e duração padrão, e pode ter, opcionalmente, outro preço e outra duração para um profissional. A agenda, o link público, a cobrança e o orçamento usam o valor do profissional quando ele existe.
- **RN-SRV-05:** a versão do protocolo da profissional (RF-SRV-10, decidido em 17/12/2026):
  - ela escreve a sua no grupo Atendimento do Meu perfil, para os serviços que realiza, partindo de uma cópia do protocolo da clínica;
  - a dona vê as versões de todas as profissionais na tela do serviço e também pode editar;
  - no atendimento, o "Ver protocolo" abre na versão da profissional, com o seletor "Meu protocolo / Da clínica" no alto do painel. Sem versão própria, abre o da clínica;
  - quando a dona muda o protocolo da clínica, quem tem versão própria daquele serviço recebe um aviso para conferir a sua (4.17). Quem fez a mudança e também tem versão própria não recebe o aviso: vê só o selo "Conferir" (decidido em 25/12/2026);
  - toda mudança de protocolo, da clínica ou de uma profissional, vai para a auditoria (RF-AUD-01);
  - detalhes decididos no mockup (17/12/2026):
    - só os procedimentos têm protocolo; as consultas, como a avaliação e o retorno, não têm;
    - sem protocolo da clínica, não há versão própria: o serviço aparece como "A clínica ainda não escreveu o protocolo", e o "Ver protocolo" não aparece no atendimento;
    - quem recebe o aviso compara as duas versões, lado a lado, com o que mudou marcado. "Marcar como conferida" mantém a versão dela, e salvar uma edição também conta como conferida. Se a clínica muda o protocolo de novo com a comparação aberta, a versão não fica conferida: a janela avisa e mostra a mudança mais recente (decidido em 25/12/2026). Apagar o protocolo da clínica não avisa; escrevê-lo de novo avisa. Enquanto não confere, o item "Protocolos" do Meu perfil mostra o selo "Conferir";
    - "Voltar a usar o da clínica" apaga a versão própria, com confirmação;
    - quando a dona edita a versão de uma profissional, a profissional não recebe aviso. A mudança fica na auditoria;
    - a dona que atende também tem as suas versões no Meu perfil, e de lá tem o atalho para o protocolo da clínica, na tela do serviço;
    - no atendimento, o protocolo abre sempre em "Meu protocolo" e é só para consulta, sem marcar passos. No computador, o cartão do protocolo entra no topo da coluna da paciente, sem cobrir nada, e os cartões dela descem. No celular, a folha mostra um passo por vez, com "Anterior", "Próximo" e "Ver todos".
- **RN-SRV-06** (decidido em 25/12/2026): o nome do serviço é único na clínica, contando os inativos e sem diferenciar maiúsculas nem acentos. Se o igual estiver inativo, o aviso sugere reativá-lo.
- **RN-SRV-07** (decidido em 25/12/2026): os limites de um serviço.
  - Nome até 120 letras; duração de 5 a 720 minutos; preparo de 0 a 240 minutos.
  - A espera pede o começo e a duração e precisa caber no atendimento.
  - Preço de R$ 0,00 a R$ 99.999,99. É obrigatório, menos no retorno, em que o preço em branco vale zero.
  - Prazo de retorno de 1 a 730 dias; sessões sugeridas de 1 a 100.
  - Orientações de até 2.000 letras cada; protocolo de até 50 passos, com até 1.000 letras cada.
- **RN-SRV-08** (decidido em 25/12/2026): inativar tira o serviço do link público, e reativar não o põe de volta: a clínica liga a chave de novo.
- **RN-SRV-09** (decidido em 25/12/2026): quando um procedimento vira consulta, os passos do protocolo ficam guardados e escondidos. Eles voltam se o tipo voltar a ser procedimento, e a janela "veja o que muda" avisa antes de salvar.

### 4.6 Pacientes (PAC)

- **RF-PAC-01 [E]** Cadastro rápido, com nome e celular, e a origem opcional, numa linha de botões (decidido em 15/12/2026). Ao agendar um serviço com termo obrigatório, ele pede também o CPF e a data de nascimento (RN-AGE-12).
- **RF-PAC-02 [E]** Cadastro completo:
  - celular, obrigatório (no caso de menor de idade, pode ser o do responsável);
  - CPF, data de nascimento, sexo (opcional), e-mail e endereço;
  - origem (Instagram, indicação, Google, passagem, agendamento online, outra), observações e etiquetas. "Agendamento online" é dada pelo sistema a quem se cadastra pelo link (RN-LNK-05);
  - "Não quer receber promoções" (RF-PAC-14);
  - **alergias e contraindicações**, exibidas em destaque.
- **RF-PAC-03 [E]** Menor de idade: os dados do responsável legal (nome, CPF, celular e parentesco) são obrigatórios. É ele quem assina os termos.
- **RF-PAC-04 [E]** Lista de cadastros incompletos: os que não têm CPF ou data de nascimento, e os de menor de idade sem responsável.
- **RF-PAC-05 [E]** Busca por nome, CPF ou celular, na lista e na barra do topo (decidido em 26/12/2026):
  - a do topo sugere até 8 pacientes enquanto a pessoa digita, os ativos primeiro. O inativo vem com a etiqueta "Inativo". Escolher um abre a página dele;
  - o Enter sem escolher ninguém abre Pacientes com o texto na busca;
  - sem resultado, dono e recepção veem "Cadastrar novo paciente".
- **RF-PAC-06 [E]** Página do paciente com:
  - dados e próximos agendamentos;
  - histórico, saldo pendente e pacotes;
  - os termos pendentes (RN-ATD-09), as etiquetas "Faltosa" (RN-AGE-10) e "Não quer receber promoções" (RF-PAC-14) e as respostas do pós-atendimento (RF-AGE-17);
  - a ficha, só para quem tem permissão;
  - o botão "Editar", que abre o cadastro num modal por cima da própria página, já preenchido (RN-PAC-09);
  - a visão de cada papel, na RN-PAC-14.
- **RF-PAC-07 [E]** Desativar paciente, sem pedir motivo: a janela só diz o que acontece. Reativar é direto. Os dois vão para a auditoria (decidido em 26/12/2026).
- **RF-PAC-08 [E]** Exportar os dados de um paciente, para entregar a ele uma cópia (LGPD). O arquivo é um ZIP com um PDF fácil de ler (cadastro, atendimentos e pagamentos), planilhas CSV e as fotos. Cada exportação fica registrada na auditoria.
- **RF-PAC-09 [E]** Anonimização (LGPD), feita só pelo dono.
- **RF-PAC-10 [I]** Importação de pacientes e serviços por planilha CSV. Os saldos de pacotes usam a mesma tela (RF-PCT-06):
  - só os cadastros: o histórico de atendimentos e os agendamentos não são importados;
  - as linhas com erro ficam de fora e vão para um relatório, para corrigir e importar de novo;
  - um paciente que já existe só tem os campos vazios preenchidos;
  - aceita a coluna "não quer receber promoções" (RF-PAC-14).
- **RF-PAC-11 [I]** Juntar cadastros duplicados (ver RN-PAC-06).
- **RF-PAC-12 [I]** Indicações: quem indicou quem. Quem indicou pode ser um paciente cadastrado ou um nome digitado.
- **RF-PAC-13 [I]** Lista de aniversariantes.
- **RF-PAC-14 [I]** "Não quer receber promoções" (decidido em 15/12/2026): marcação permanente no cadastro, ligada pela clínica, a pedido da paciente, ou pela própria paciente no link do agendamento (RF-LNK-03). As regras estão na RN-PAC-10.
- **RF-PAC-15 [E]** Etiquetas dos pacientes (decidido em 26/12/2026). As regras estão na RN-PAC-11.

**Regras**
- **RN-PAC-01:** o CPF é opcional. Quando preenchido, precisa ser válido e não pode se repetir dentro da clínica. Ao agendar um serviço com termo obrigatório, o sistema pede o CPF, com a saída "Ela não informou agora" (RN-AGE-12). Se o CPF é de um cadastro inativo, o aviso diz de quem é e oferece reativar ou abrir o cadastro.
- **RN-PAC-02:** se o celular já estiver cadastrado, o sistema avisa que pode ser um duplicado, mas não impede o cadastro.
- **RN-PAC-03:** a mesma pessoa em duas clínicas tem dois cadastros separados, porque cada clínica é dona dos próprios dados.
- **RN-PAC-04:** a anonimização:
  - remove nome, CPF, contatos, data de nascimento, endereço, dados do responsável, fotos e imagens de assinatura;
  - troca o nome por "Paciente anonimizado nº N";
  - mantém os agendamentos passados, os recebimentos e o conteúdo clínico;
  - é irreversível: pede a senha do dono de novo, mostra um aviso, oferece exportar os dados do paciente antes (RF-PAC-08) e fica registrada na auditoria;
  - o registro na auditoria não guarda o nome, só "Paciente anonimizado nº N".
- **RN-PAC-05:** um paciente com agendamentos futuros só pode ser desativado ou anonimizado depois que eles forem cancelados. O profissional recebe o aviso de cancelamento, como em qualquer outro.
- **RN-PAC-06:** juntar cadastros duplicados:
  - o sistema aponta como possível duplicado o cadastro com o mesmo celular, ou com o mesmo nome e a mesma data de nascimento. O pré-cadastro criado pelo link público (RN-LNK-05) também entra nessa lista;
  - só o dono junta. Agendamentos, atendimentos, fotos e pagamentos passam para o cadastro que fica;
  - dá para desfazer em até 7 dias: cada registro volta para o cadastro de onde veio, e o que foi criado depois da junção fica no cadastro que ficou. Depois de 7 dias, a junção é definitiva;
  - juntar e desfazer ficam registrados na auditoria.
- **RN-PAC-07:** menor de idade:
  - o cadastro rápido não pede a data de nascimento. Por isso, ao iniciar o primeiro atendimento de quem não tem data de nascimento, ou de menor sem responsável, o sistema pede esses dados antes de seguir;
  - o celular de contato é o do responsável, e o da paciente é opcional. O responsável pode ser alguém que também é paciente da clínica: a busca mostra só maiores de 18 anos e preenche nome, CPF e celular. Se ele mudar um desses dados no próprio cadastro, o do menor acompanha, com registro na auditoria (decidido em 26/12/2026);
  - aos 18 anos, o responsável deixa de ser exigido e continua no histórico.
- **RN-PAC-08:** o pedido de exclusão dos dados (LGPD) fica registrado no cadastro, com a data. Se ele não for atendido no prazo, que é de 15 dias por padrão e configurável, o dono recebe um aviso.
- **RN-PAC-09:** editar o cadastro:
  - quem pode: o dono e a recepção; o profissional só consulta (matriz da seção 3.3);
  - o modal "Editar cadastro" tem os mesmos campos do cadastro completo, em seções que podem ser abertas em qualquer ordem, sem passo a passo e sem a escolha rápido/completo;
  - valem as mesmas validações do cadastro: nome e celular obrigatórios, CPF válido e único na clínica (RN-PAC-01) e responsável legal do menor (RF-PAC-03). Um menor que já estava sem responsável pode ter outras mudanças salvas e segue incompleto (decidido em 26/12/2026);
  - cada alteração fica na auditoria, com o campo, o valor de antes e o de depois (RF-AUD-01);
  - "Abrir o cadastro completo", na lista de cadastros incompletos (RF-PAC-04), abre o mesmo modal, com os campos que faltam destacados. Quando o cadastro fica completo, ele sai da lista.
- **RN-PAC-10:** "Não quer receber promoções" (RF-PAC-14, decidido em 15/12/2026):
  - dono e recepção marcam. Fica registrado quem marcou e quando, ou "marcado pela paciente", pelo link;
  - na página do paciente, quem marca diz como foi o pedido: pessoalmente, pelo WhatsApp ou por telefone (decidido em 26/12/2026);
  - desmarcar pede a confirmação de que a paciente pediu e vai para a auditoria. Pelo link, ela mesma pode desmarcar;
  - a paciente sai das listas de pacientes sumidos e de aniversariantes (RN-REL-03 e RN-REL-06), e o envio automático de aniversário (RF-WPP-04) também a pula;
  - ela continua nas listas de orçamentos abertos, retornos vencidos e pacotes parados, que são do tratamento dela, com a etiqueta "Não quer promoções", para a recepção falar só do tratamento;
  - continua recebendo confirmação, lembrete, orientações, pós-atendimento e pesquisa de satisfação.
- **RN-PAC-11:** etiquetas (decidido em 26/12/2026):
  - toda clínica começa com VIP, Harmonização, Corporal, Pós-operatório e Primeira visita;
  - dono e recepção criam outra no próprio cadastro. Renomear e apagar, só os donos. Apagar tira a etiqueta de todos os pacientes;
  - até 50 etiquetas por clínica, com até 30 letras cada, e até 10 por paciente.
- **RN-PAC-12:** a lista de pacientes (decidido em 26/12/2026):
  - o profissional vê todos os pacientes da clínica, só para consultar: busca e filtros, sem cadastrar, editar nem desativar, e sem o saldo pendente;
  - mostra 50 pacientes por página;
  - a faixa de possível duplicado aparece só para os donos, que são quem junta (RN-PAC-06). A etiqueta em cada pessoa aparece para todos;
  - no acesso de suporte, as alergias e as contraindicações ficam ocultas. O resto do cadastro aparece.
- **RN-PAC-13:** limites do cadastro (decidido em 26/12/2026): nome e quem indicou, 120 letras; outras alergias, 300; endereço, 200; observações, 2.000; nascimento, de 1900 até hoje.
- **RN-PAC-14:** a página do paciente (decidido em 26/12/2026):
  - dono e recepção abrem no Resumo. O profissional abre na Ficha, só consulta o cadastro e não vê os quadros de saldo, pacote e crédito;
  - alergia aparece numa faixa vermelha, com a orientação das 5 alergias da lista (lidocaína, látex, ácido hialurônico, iodo e dipirona). As digitadas aparecem sem orientação. Só contraindicação: faixa amarela. Nada preenchido: "Alergias não informadas", com "Preencher" para dono e recepção;
  - "Dados do cadastro" é igual para todos. As observações ficam no Resumo e, para o profissional, nesta aba. Dono e recepção veem quem as editou por último e quando;
  - "Indicou" mostra as 5 pessoas mais recentes e "Ver todos";
  - avisos de menor de idade e de cadastro incompleto. O de possível duplicado, só para os donos.

### 4.7 Agenda (AGE)

- **RF-AGE-01 [E]** Visão por dia, com uma coluna por profissional, e por semana. Filtros por profissional e por serviço.
- **RF-AGE-02 [E]** Grade de 15 minutos.
- **RF-AGE-03 [E]** Novo agendamento:
  - paciente (busca ou cadastro rápido) e um ou mais serviços;
  - profissional, data e hora, com o botão "Próximos horários livres" (RF-AGE-15);
  - observação;
  - o aviso de saúde do serviço (RN-ATD-08) e a etiqueta "Faltosa" (RN-AGE-10), quando houver;
  - o CPF e a data de nascimento, quando um serviço tem termo obrigatório (RN-AGE-12).
- **RF-AGE-04 [E]** Arrastar para remarcar.
- **RF-AGE-05 [E]** Situações: Solicitado, Agendado, Confirmado, Chegou, Em atendimento, Finalizado, Faltou e Cancelado. No cancelamento, o sistema registra quem cancelou (clínica ou paciente) e o motivo.
- **RF-AGE-06 [E]** Bloqueios de horário de um profissional ou da clínica toda.
- **RF-AGE-07 [E]** Aviso de conflito e encaixe com confirmação.
- **RF-AGE-08 [E]** Lista de faltas: a qualquer hora do dia, mostra os agendamentos cujo horário já passou sem chegada registrada, para marcar as faltas de uma vez. O que não for tratado continua na lista nos dias seguintes. Ao marcar a falta, a recepção decide se lança a taxa de falta (RN-AGE-11).
- **RF-AGE-09 [E]** Fila de confirmações: os agendamentos dos próximos dias, cada um com o botão "Enviar no WhatsApp" e o link do agendamento.
- **RF-AGE-10 [E]** Solicitações online pendentes, quando a clínica exige aprovação: aprovar ou recusar, com aviso ao paciente pelo WhatsApp.
- **RF-AGE-11 [E]** Destaque para os agendamentos futuros de profissionais desativados.
- **RF-AGE-12 [I]** Salas e equipamentos, com conflito por sala (decidido em 17/12/2026):
  - o cadastro fica em Configurações › Salas e equipamentos (RF-CFG-20), e cada serviço diz o que usa (RF-SRV-13);
  - ao agendar, o sistema reserva uma sala livre e os equipamentos do serviço, e quem agenda pode trocar a sala;
  - na agenda, cada agendamento mostra a sala, por exemplo "sala 1", e a agenda ganha o filtro "Sala". As colunas continuam sendo das profissionais;
  - as regras de ocupação e de conflito estão na RN-AGE-16;
  - a clínica que não cadastra salas nem equipamentos não vê nada disso, e o serviço que não diz o que usa não reserva nada.
- **RF-AGE-13 [I]** Agendamentos recorrentes e todas as sessões de um pacote marcadas de uma vez.
- **RF-AGE-14 [D]** Lista de espera: quando abre uma vaga, a recepção vê quem está esperando (decidido em 17/12/2026):
  - a lista fica numa seção nova, "Lista de espera", nas Filas da recepção, com a contagem e a visão em cartões ou tabela;
  - o botão "Adicionar à lista de espera" fica também na ficha da paciente e no novo agendamento, quando não há horário bom;
  - cada linha guarda a paciente, o serviço, a profissional (ou "qualquer uma"), os dias da semana e os períodos que servem (manhã, tarde, noite), até quando ela espera (opcional) e uma observação;
  - a paciente também pode entrar sozinha, pelo link público (RF-LNK-12);
  - as regras estão na RN-AGE-17.
- **RF-AGE-15 [I]** Próximos horários livres (decidido em 15/12/2026): no novo agendamento, depois de escolher o serviço e a profissional (ou "qualquer profissional"), o botão mostra os 6 primeiros horários livres, com filtro de manhã, tarde ou noite, a partir de uma data, e "ver mais". Clicar num horário preenche o agendamento. O botão "Copiar para o WhatsApp" monta a mensagem com até 3 horários marcados. Também no celular. As regras estão na RN-AGE-13.
- **RF-AGE-16 [D]** Agenda no calendário do celular (decidido em 15/12/2026): em "Meu perfil", quem atende gera um link secreto para assinar a própria agenda no Google ou no iPhone, com as instruções de cada um. As regras estão na RN-AGE-14.
- **RF-AGE-17 [I]** Fila de pós-atendimento (decidido em 15/12/2026): as filas da recepção ganham a aba "Pós-atendimento", com quem foi atendida há N dias (RF-SRV-12). Cada linha tem a mensagem pronta do "como você está?", com o link da pesquisa de satisfação (RF-LNK-10), e os botões "Enviar no WhatsApp", "Tudo bem" e "Tem queixa". A profissional vê só as próprias pacientes, no Início, e pode mandar ela mesma. As regras estão na RN-AGE-15.

**Regras**
- **RN-AGE-01:** o agendamento ocupa a agenda pela duração dos serviços.
  - Com vários serviços, eles são feitos em sequência e a duração total é a soma de todos. A cobrança lista cada um.
  - O **tempo de espera** de cada serviço libera o profissional nesse intervalo, e ele pode receber outro agendamento. Só o dono e a recepção agendam nesse intervalo; o link público não o oferece como horário livre.
  - O **tempo de preparo** bloqueia a agenda logo depois do atendimento. Com vários serviços, vale o maior tempo de preparo entre eles.
- **RN-AGE-02:** não pode haver horários sobrepostos. O **encaixe** é permitido para dono e recepção, com confirmação explícita e registro na auditoria.
- **RN-AGE-03:** agendar fora da grade do profissional ou do horário de funcionamento exige a mesma confirmação do encaixe. Agendar sobre um bloqueio também: o dono e a recepção podem, com confirmação explícita e registro na auditoria, e o bloqueio continua visível na agenda.
- **RN-AGE-04:** a falta é marcada à mão e conta no histórico do paciente.
- **RN-AGE-05:** o profissional só mexe na própria agenda.
- **RN-AGE-06:** as datas são gravadas em UTC e mostradas no fuso da clínica.
- **RN-AGE-07:** mudanças de situação permitidas:

| De | Para | Quem pode |
|---|---|---|
| Solicitado | Agendado (aprovar) ou Cancelado (recusar) | Dono, recepção |
| Agendado | Confirmado | Paciente (pelo link), dono, recepção, profissional (na própria agenda) |
| Agendado ou Confirmado | Chegou | Dono, recepção |
| Chegou | Em atendimento | Dono que atende, profissional (os próprios) |
| Em atendimento | Finalizado (gera a cobrança) | Dono que atende, profissional (os próprios) |
| Agendado ou Confirmado | Faltou | Dono, recepção |
| Agendado ou Confirmado | Cancelado | Dono, recepção, profissional (na própria agenda), paciente (pelo link, dentro do prazo) |
| Faltou ou Cancelado | Agendado (desfazer engano) | Dono, recepção, com registro na auditoria |

- **RN-AGE-08:** os agendamentos futuros de um profissional desativado (RF-AGE-11) podem passar para outra pessoa da equipe:
  - só aparece quem faz o mesmo serviço e está livre no horário;
  - depois da troca, a recepção avisa a paciente pelo WhatsApp, com a mensagem pronta.
- **RN-AGE-09:** um pedido online em "Solicitado" reserva o horário até a clínica responder: ninguém mais agenda ali, a não ser por encaixe (RN-AGE-02), com a mesma confirmação, e a fila de solicitações mostra há quanto tempo cada pedido espera. Ao recusar, a mensagem para a paciente pode sugerir outro horário. A paciente pode desistir do pedido pelo link.
- **RN-AGE-10:** etiqueta "Faltosa" (decidido em 15/12/2026):
  - a paciente ganha a etiqueta sozinha ao chegar ao número de faltas no período (padrão: 2 faltas em 6 meses, RF-CFG-16). A etiqueta sai sozinha quando as faltas ficam mais antigas que o período;
  - só "Faltou" conta. Cancelamento fora do prazo não conta, e desfazer a falta (RN-AGE-07) a tira da conta;
  - a etiqueta aparece na agenda, no agendamento, na página e na lista de pacientes, e a profissional também a vê;
  - dono e recepção podem tirar a etiqueta, com motivo, que vai para a auditoria;
  - no link público, nada muda para ela, para não revelar quem é paciente da clínica (RN-LNK-06). Quando ela agenda pelo link, a recepção e o dono recebem um aviso para confirmar mais cedo.
- **RN-AGE-11:** taxa de falta (decidido em 15/12/2026):
  - a clínica liga a taxa e define o valor (RF-CFG-16). Com ela ligada, a política de cancelamento mostrada no link (RF-LNK-08) ganha uma linha com o valor da taxa;
  - ao marcar a falta, a recepção escolhe se lança a taxa. Ela vira uma cobrança pendente da paciente (RF-FIN-03), que o dono pode dispensar, com motivo, registrado na auditoria;
  - a taxa de falta não gera comissão (RN-COM-06).
- **RN-AGE-12:** CPF ao agendar um serviço com termo obrigatório (decidido em 15/12/2026):
  - ao agendar um serviço com termo obrigatório (RF-ATD-14) que ainda não vale para a paciente (RN-ATD-09), a equipe precisa informar o CPF e a data de nascimento dela: no cadastro rápido feito no próprio agendamento, ou completando o cadastro que não tem esses dados, antes de salvar. Assim, a paciente pode assinar o termo pelo link (RN-LNK-16);
  - no caso de menor, pede também os dados do responsável (RF-PAC-03), que é quem assina;
  - vale em todo agendamento feito pela equipe, inclusive na marcação das sessões de um pacote. O link público já pede esses dados (RF-LNK-02);
  - se a paciente não informar na hora, o botão "Ela não informou agora" salva o agendamento. O termo fica para ser assinado na clínica, na tela ou no papel, e o cadastro entra na lista de incompletos (RF-PAC-04).
- **RN-AGE-13:** próximos horários livres (RF-AGE-15):
  - a busca respeita a grade, a duração somada dos serviços, o tempo de preparo, os bloqueios, os feriados e os pedidos em "Solicitado" (RN-AGE-09);
  - nunca sugere encaixe nem horário fora da grade;
  - só sugere horários com uma sala e os equipamentos do serviço livres (RN-AGE-16);
  - com "qualquer profissional", cada horário mostra o nome da profissional.
- **RN-AGE-14:** agenda no calendário do celular (RF-AGE-16):
  - um link secreto por pessoa e por clínica, só para leitura;
  - mostra os horários agendados e confirmados e os bloqueios. Cada evento traz só o primeiro nome da paciente e o horário, sem o serviço, como no push (RN-NOT-04). Os cancelados somem;
  - "Gerar novo link" desliga o anterior, e desativar a pessoa desliga o link;
  - a tela avisa que o Google atualiza esse tipo de agenda só a cada algumas horas;
  - vem ligada, e o dono pode desligar para a clínica (RF-CFG-18). Desligada, os links param de funcionar.
- **RN-AGE-15:** fila de pós-atendimento (RF-AGE-17):
  - recepção e dono veem a fila inteira. A profissional vê só as próprias pacientes, no Início. O que um marca some para todos, com o nome de quem enviou;
  - a mensagem vem de um modelo em Mensagens (RF-WPP-02), com o primeiro nome da paciente e o link da pesquisa. Ela sai pelo WhatsApp do aparelho de quem clica;
  - depois de enviar, quem trabalha a fila marca a resposta: "Tudo bem" ou "Tem queixa". "Tem queixa" pede uma nota curta, avisa a profissional no sino e fica no histórico da paciente. A profissional decide se registra uma intercorrência na ficha;
  - cada linha sai da fila ao ser marcada ou depois de 3 dias;
  - quando o envio automático (RF-WPP-04) estiver ligado, a fila mostra o que foi enviado sozinho;
  - também no celular.

- **RN-AGE-16:** salas e equipamentos (RF-AGE-12, decidido em 17/12/2026):
  - **O que o serviço usa:** quando lista salas, qualquer uma delas serve; quando lista equipamentos, todos são necessários. Com vários serviços no mesmo agendamento, a sala precisa servir para todos, e os equipamentos de todos são reservados.
  - **Qual sala o sistema escolhe:** primeiro a sala preferida da profissional (RF-PRO-06), se estiver livre e servir para o serviço; senão, a primeira sala livre da lista do serviço.
  - **Quanto tempo a sala fica ocupada:**
    - a duração do atendimento, incluindo o tempo de espera (RN-AGE-01), porque a paciente continua na sala; nesse intervalo, a profissional pode atender outra pessoa, em outra sala;
    - e também o tempo de preparo, porque é quando a sala é limpa e organizada;
    - os equipamentos ficam ocupados só durante o atendimento, sem o preparo.
  - **Equipamentos iguais:** o equipamento tem uma quantidade, por exemplo "Laser de diodo · 2 unidades", e só há conflito quando os agendamentos no mesmo horário passam dela. A sala não tem quantidade: cada sala é um cadastro.
  - **Conflito:** usar uma sala ocupada, ou mais equipamentos do que a quantidade, pede a confirmação do encaixe (RN-AGE-02), com registro na auditoria.
  - **Trocar a sala:** o dono, a recepção e a profissional, na própria agenda. A troca fica no histórico do agendamento.
  - **Pedido pelo link sem sala livre (RN-LNK-02):**
    - entra como "Solicitado", mesmo que a clínica confirme os pedidos sozinha, com a etiqueta "Sem sala livre" na fila de solicitações;
    - ao aprovar, a recepção escolhe a sala: pode trocar a sala do agendamento que a ocupa ou aprovar como encaixe, com a confirmação;
    - também pode recusar e sugerir outro horário (RN-AGE-09).
  - **Desativar uma sala ou um equipamento:** se há agendamentos futuros que o usam, o sistema mostra a lista e sugere outra sala livre para cada um, como na RN-AGE-08. A sala só fica inativa quando a lista acaba.
  - **Detalhes decididos no mockup (17/12/2026):**
    - o equipamento fica ocupado o atendimento inteiro, inclusive a espera, e fica livre no preparo;
    - a sala aparece em cada agendamento como uma etiqueta ("Sala 1"); o serviço que não usa nada, como o Retorno, não mostra sala;
    - o filtro "Sala" da agenda é uma fileira de chips; os agendamentos de outras salas ficam em cinza, e os da sala escolhida, em destaque;
    - dá para trocar a sala só nos agendamentos em "Solicitado", "Agendado", "Confirmado" e "Chegou"; quando o serviço usa uma sala só, não aparece o botão de trocar, só a frase "usa só a Sala 3";
    - a troca e a escolha da sala no novo agendamento abrem as salas em cartões, marcando livre ou ocupada; a sala ocupada abre a confirmação do encaixe;
    - a sala inativa não aparece nas escolhas do serviço, da sala preferida nem da troca;
    - quem define a sala preferida é o dono, no perfil profissional; a profissional a vê no Meu perfil, em "Definido pela dona". Se a sala não serve para algum serviço dela, a tela avisa que ali a agenda escolhe a primeira sala livre;
    - no pedido sem sala livre, a saída sugerida vem primeiro: trocar a sala do agendamento que ocupa, quando outra sala que serve está livre;
    - desativar não exclui a sala nem o equipamento, como nos serviços; o botão mostra "Faltam N agendamentos" até a lista acabar.

- **RN-AGE-17:** lista de espera (RF-AGE-14, decidido em 17/12/2026):
  - **Vaga aberta:** quando um agendamento é cancelado ou remarcado, e o horário que ficou livre combina com alguém da lista (serviço, profissional, dia, período e prazo):
    - a recepção recebe um aviso no sino, por exemplo "Vaga às 14h com a Dra. Ana: 2 na espera" (4.17);
    - o horário livre mostra "2 na espera" na agenda, e clicar abre quem combina.
  - **Ordem:** quem entrou primeiro aparece primeiro, com há quantos dias espera. A ordem só sugere: a recepção pode oferecer para outra.
  - **Oferecer a vaga:**
    - cada linha tem "Oferecer a vaga", com a mensagem pronta (RF-WPP-02), que sai do WhatsApp do aparelho, como no pós-atendimento;
    - o horário não fica reservado enquanto ela não responde;
    - quando ela aceita, quem ofereceu agenda ali mesmo.
  - **Saída da lista:**
    - sai sozinha quando é agendada naquele serviço, por qualquer caminho, inclusive pelo link;
    - a recepção também pode tirá-la, com o motivo: desistiu, agendou em outro lugar ou outro;
    - sem prazo anotado, a linha vence depois de 60 dias. Uma semana antes, a recepção recebe um aviso para perguntar se ela ainda quer;
    - com prazo anotado, a linha só combina com vagas até essa data. No dia do prazo, a recepção recebe um aviso para perguntar se ela quer continuar esperando. No dia seguinte, a linha sai sozinha, com o motivo "Prazo passou" (decidido em 17/12/2026);
    - quem sai fica no histórico da paciente.
  - **Quem vê:** dono e recepção veem e trabalham a lista inteira. A profissional adiciona e vê só quem espera por ela.
  - **Detalhes decididos no mockup (17/12/2026):**
    - a lista não entra na contagem de "coisas para resolver" das Filas; a seção tem a contagem própria;
    - "Não quis" deixa a paciente na lista, e a próxima passa a ser a sugerida. Dá para oferecer a mesma vaga a mais de uma paciente; quando uma é agendada, a tela lembra de avisar as outras;
    - "Manter na lista", a resposta ao aviso de vencimento, renova a linha por 60 dias a partir daquele dia;
    - é uma linha por paciente e serviço: adicionar de novo o mesmo serviço pede para editar a linha que já existe. Editar não muda a data de entrada nem a posição na fila;
    - são obrigatórios o serviço, pelo menos um dia e pelo menos um período; o prazo e a observação são opcionais;
    - a profissional vê as linhas com o nome dela e as "qualquer uma" dos serviços que ela faz. Quando ela adiciona, a profissional da linha é ela mesma. Ela pode tirar da lista uma linha "qualquer uma", e então a paciente sai da lista da clínica toda;
    - pelo link, os dias em que ninguém atende e a "Noite" sem horário aparecem apagados, com o motivo; o link não pede prazo nem observação, e para sair da lista a paciente fala com a clínica pelo WhatsApp. O serviço sem horário nos próximos 60 dias mostra "Quero entrar na lista de espera"; o serviço com horários mostra "Nenhum horário serve?";
    - no celular, a agenda mostra o "2 na espera" e oferece a vaga numa folha, até agendar. O Início da profissional no celular só mostra quem espera por ela; adicionar e tirar da lista ficam no computador.
  - **Pelo link (RF-LNK-12):** a clínica pode desligar a entrada pelo link nas regras do link público (RF-CFG-07). A entrada pelo link conta no limite de agendamentos por CPF (RN-LNK-03) e tem a mesma proteção contra robôs (RN-LNK-11).

### 4.8 Link público (LNK)

Endereço: `daskclinic.com.br/nome-da-clinica`. É pensado primeiro para o celular, porque o paciente abre pelo WhatsApp.

- **RF-LNK-01 [E]** Página da clínica: logo, cor, endereço, telefone/WhatsApp e os serviços disponíveis online, com o preço quando a clínica permitir.
- **RF-LNK-02 [E]** Agendamento:
  1. O paciente escolhe o serviço, o profissional (ou "qualquer um"), o dia e um horário livre.
  2. Informa nome, CPF, celular e data de nascimento. Se for menor de idade, informa também os dados do responsável.
  3. Aceita a política de privacidade (RN-LNK-13).
  4. Vê a confirmação na tela, com o link do agendamento.
- **RF-LNK-03 [E]** Link do agendamento (endereço único e secreto): o paciente vê os dados, confirma presença, cancela, remarca e lê as orientações de antes do procedimento. Também assina os termos pendentes (RF-LNK-09), vê os pacotes e marca a próxima sessão (RF-LNK-11) e pode marcar "Não quero receber promoções" (RF-PAC-14).
- **RF-LNK-04 [E]** Confirmação pelo link geral da clínica: o paciente informa CPF e data de nascimento, vê os dados parcialmente ocultos e, em cada horário, confirma, cancela ou remarca. Cancelar e remarcar seguem as regras do link do agendamento (RN-LNK-04): o prazo da clínica, o motivo opcional, a troca de dia, hora e profissional, e o aviso à clínica. Depois do prazo, só falando com a clínica. Abaixo dos horários, a paciente vê os pacotes dela (RF-LNK-11). Decidido em 14/12/2026, sabendo que quem tiver o CPF e a data de nascimento da paciente consegue cancelar; o captcha, o limite de tentativas (RN-LNK-07) e o registro de que foi a paciente, pelo link, reduzem esse risco.
- **RF-LNK-05 [I]** Anamnese preenchida pelo próprio paciente antes da consulta, pelo link do agendamento:
  - as perguntas vêm do modelo de anamnese da clínica (RF-ATD-09), que já começa com um modelo padrão;
  - não é obrigatória: se a paciente não preencher, a profissional preenche na consulta;
  - a paciente pode corrigir pelo link até o atendimento começar. Depois, só a profissional altera, com histórico de versões;
  - no caso de menor de idade, quem preenche e declara é o responsável;
  - para a paciente, em todo o link, ela se chama "ficha de saúde". Dentro do sistema, a equipe continua vendo "anamnese".
- **RF-LNK-06 [D]** Sinal por PIX no agendamento online, opcional para cada clínica.
- **RF-LNK-07 [I]** Apresentação da clínica na página do link: texto "Sobre a clínica", foto de capa, link do Instagram e botão "Como chegar", que abre o endereço no mapa do celular.
- **RF-LNK-08 [E]** Textos da clínica para o paciente:
  - política de cancelamento, mostrada antes de confirmar o agendamento;
  - instruções gerais depois de agendar (por exemplo, "chegue 10 minutos antes"), mostradas na confirmação e no link do agendamento. As orientações de cada serviço continuam no RF-SRV-04.
- **RF-LNK-09 [I]** Termo assinado pelo link, no celular da paciente (decidido em 15/12/2026). A assinatura na tela da clínica e no papel continua (RF-ATD-12).
  - O link do agendamento ganha a seção "Termos para assinar", com os termos dos serviços do agendamento que ainda não valem para a paciente (RN-ATD-09).
  - A clínica também pode enviar um termo avulso pelo WhatsApp, com um link só dele, para reenviar ou resolver uma pendência. Qualquer termo pode ir assim, inclusive o de uso de imagem. Enviam o dono, a recepção e a profissional.
  - A paciente confirma a identidade, lê o texto inteiro, assina com o dedo e baixa uma cópia em PDF. As regras estão na RN-LNK-16.
  - "Tenho dúvidas" abre o WhatsApp da clínica.
- **RF-LNK-10 [I]** Pesquisa de satisfação (decidido em 15/12/2026):
  - depois do atendimento, a paciente recebe um link com nota de 1 a 5 estrelas e comentário opcional de até 500 caracteres;
  - o link vai na mensagem do pós-atendimento (RF-AGE-17), e também há o botão "Enviar pesquisa" no atendimento finalizado e na página do paciente;
  - depois de responder, toda paciente vê o convite "Avalie a clínica no Google", qualquer que seja a nota, com o link que a clínica cadastra em Configurações › Link público (RF-CFG-07);
  - o relatório está no RF-REL-14, e as regras, na RN-LNK-17.
- **RF-LNK-11 [I]** Pacotes da paciente no link (decidido em 15/12/2026): na confirmação pelo CPF (RF-LNK-04) e no link do agendamento, a seção "Seus pacotes" mostra o nome do serviço, as sessões feitas e as restantes e a validade de cada pacote, com o botão "Marcar próxima sessão". As regras estão na RN-LNK-18.
- **RF-LNK-12 [D]** Entrar na lista de espera pelo link (decidido em 17/12/2026): quando o link não tem horário nos próximos dias, ou a paciente não acha um que sirva, aparece "Quero entrar na lista de espera". Ela escolhe os dias e os períodos que servem e informa os mesmos dados do agendamento online. A linha entra na lista de espera da clínica (RN-AGE-17). Vem ligado, e a clínica pode desligar.

**Regras**
- **RN-LNK-01:** por padrão, só as avaliações aparecem online. A clínica pode liberar outros serviços.
- **RN-LNK-02:** a clínica escolhe se o agendamento online entra direto como "Agendado" ou como "Solicitado", aguardando aprovação. O pedido em "Solicitado" reserva o horário até a clínica responder (RN-AGE-09). O horário em que a profissional está livre, mas nenhuma sala do serviço está, também aparece no link, e o pedido entra sempre como "Solicitado" (RN-AGE-16).
- **RN-LNK-03:** limites configuráveis:
  - antecedência mínima (padrão: 2 horas);
  - quantos dias à frente o paciente pode marcar (padrão: 60);
  - agendamentos futuros por CPF: até 12 (padrão). A clínica pode reduzir esse número. O limite vale só para o link público; a equipe agenda sem limite.
- **RN-LNK-04:** o paciente cancela ou remarca pelo link até o prazo da clínica (padrão: 24 horas antes). Depois disso, só falando com a clínica.
  - Ao remarcar, a paciente pode trocar o dia, a hora e a profissional, entre as que fazem o mesmo serviço. A confirmação de presença volta a ficar pendente. Na clínica que aprova antes (RN-LNK-02), a remarcação vira uma nova solicitação.
  - Ao cancelar, o motivo é opcional, e o sistema registra que quem cancelou foi a paciente, pelo link.
  - Quem agenda um horário que já está dentro do prazo (por exemplo, para hoje) vê, antes de confirmar, o aviso de que não poderá cancelar nem remarcar pelo link.
- **RN-LNK-05:** se o CPF já estiver cadastrado, o agendamento vai para esse cadastro sem mostrar nem alterar os dados que estão lá. Se não estiver, o sistema cria um pré-cadastro. Se o pré-cadastro tiver o mesmo celular de outro cadastro, ele entra na lista de possíveis duplicados (RN-PAC-06). O pré-cadastro ganha a origem "Agendamento online" (RF-PAC-02). O link nunca troca uma origem já preenchida.
- **RN-LNK-06:** a resposta é a mesma com CPF cadastrado ou não, para o link não revelar quem é paciente da clínica. Por isso, quando o CPF atinge o limite de agendamentos futuros (RN-LNK-03), a mensagem é genérica: "Não foi possível concluir o agendamento online. Fale com a clínica pelo WhatsApp". É a mesma mensagem dos limites por IP e por celular (RN-LNK-11).
- **RN-LNK-07:** na confirmação pelo link geral, os dados aparecem parcialmente ocultos (nome abreviado, CPF parcial), com limite de tentativas e captcha:
  - a partir da 3ª tentativa errada, aparece o desafio do captcha; na 5ª, o acesso fica pausado por 15 minutos;
  - se a pessoa tiver mais de um horário futuro, todos aparecem, para confirmar um a um.
- **RN-LNK-08:** o link do agendamento usa um código aleatório e deixa de funcionar depois do atendimento ou do cancelamento.
- **RN-LNK-09:** paciente sem CPF só confirma pelo link do agendamento.
- **RN-LNK-10:** com a clínica em "somente leitura", o link para de aceitar agendamentos novos: a página da clínica continua no ar, sem agendar, e com a saída para o WhatsApp. Quem já tem horário ainda confirma e cancela pelo link, para não prejudicar a paciente.
- **RN-LNK-11:** proteção contra robôs no agendamento online, porque o limite por CPF sozinho não basta (qualquer um gera CPFs válidos):
  - captcha Turnstile no modo invisível: o paciente comum não vê nada, e o desafio só aparece quando o acesso parece suspeito;
  - limite de agendamentos por IP e por celular dentro de um período.
- **RN-LNK-12:** o logo e a foto de capa da clínica são públicos, ao contrário das fotos de pacientes, que só saem pela API com login (RN-ATD-03).
- **RN-LNK-13:** a política de privacidade do link é um texto único da DaskClinic, que a clínica não edita. O texto é preenchido automaticamente com os dados da clínica, como nome, CNPJ ou CPF e contato, porque é a clínica quem responde pelos dados dos pacientes. O aceite fica registrado com data, hora e a versão do texto. A redação depende dos documentos jurídicos (P-11).
- **RN-LNK-14:** com "Qualquer profissional", o sistema escolhe, entre as profissionais livres no horário que fazem o serviço, a que tem menos agendamentos no dia. O nome dela aparece antes de a paciente confirmar.
- **RN-LNK-15:** a cor da clínica nunca prejudica a leitura. O sistema escolhe sozinho o texto branco ou escuro sobre ela e escurece os destaques quando preciso, para manter o contraste AA (RNF-10).
- **RN-LNK-16:** termo assinado pelo link (RF-LNK-09, decidido em 15/12/2026):
  - antes de assinar, a paciente confirma o CPF e a data de nascimento. No caso de menor, quem assina é o responsável, que confirma o CPF dele e a data de nascimento da paciente;
  - a paciente sem CPF no cadastro não assina pelo link: a assinatura é feita na clínica, na tela ou no papel, e o botão de enviar mostra o motivo. O agendamento pede o CPF antes, para isso ser raro (RN-AGE-12);
  - depois de 5 tentativas erradas, o link pausa por 15 minutos;
  - o botão de assinar só libera depois que ela rola o texto até o fim;
  - o registro guarda a data, a hora, o aparelho, o IP, a versão do texto, a imagem da assinatura e "assinado pela paciente, pelo link" (RN-ATD-04). Se ela assinar depois que o atendimento começou, o registro mostra isso;
  - o link avulso vale até o termo ser assinado, inclusive para resolver um "assinar depois" (RN-ATD-09). Depois do atendimento, só ele serve, porque o link do agendamento deixa de funcionar (RN-LNK-08);
  - a assinatura aparece na hora na tela do atendimento.
- **RN-LNK-17:** pesquisa de satisfação (RF-LNK-10):
  - uma resposta por atendimento, e o link vale 7 dias;
  - o convite ao Google aparece para todas, porque o Google proíbe pedir avaliação só de quem gostou;
  - nota 1 ou 2 avisa o dono no sino;
  - no caso de menor, quem responde é o responsável;
  - a página fica sempre no tema claro, com a cor da clínica (RN-ACE-14).
- **RN-LNK-18:** pacotes no link (RF-LNK-11):
  - a tela não mostra valores nem dívidas. O pacote vencido aparece com "fale com a clínica";
  - "Marcar próxima sessão" mostra os horários livres das profissionais que fazem o serviço, com as regras do link: antecedência, prazo (RN-LNK-03) e "Solicitado" ou "Agendado" (RN-LNK-02);
  - a marcação respeita a validade do pacote, conta no limite de agendamentos por CPF (RN-LNK-03) e vale mesmo que o serviço não esteja liberado no link (RN-LNK-01).

### 4.9 Atendimento e ficha estética (ATD)

- **RF-ATD-01 [E]** Tela de atendimento aberta a partir do agendamento:
  - dados do paciente e alertas (alergias, contraindicações);
  - histórico;
  - orientações do serviço;
  - termos pendentes e alertas de contraindicação do serviço (RN-ATD-09 e RN-ATD-08).
- **RF-ATD-02 [E]** Anamnese (modelo configurável): queixa principal, alergias, medicamentos em uso (anticoagulantes, isotretinoína…), gestação ou amamentação, doenças relevantes, procedimentos anteriores e hábitos.
- **RF-ATD-03 [E]** Avaliação: tipo de pele, fototipo, áreas e observações.
- **RF-ATD-04 [E]** Plano sugerido: serviços e número de sessões. Pode virar orçamento (ver 4.13).
- **RF-ATD-05 [E]** Evolução de cada sessão: o que foi feito, áreas, produto, lote e quantidade, intercorrências e orientações dadas. O botão "Copiar da sessão anterior" preenche a evolução a partir da última sessão (RF-ATD-13).
- **RF-ATD-06 [E]** Medidas corporais (peso e circunferências) a cada sessão. O gráfico da evolução é [I].
- **RF-ATD-07 [E]** Fotos enviadas pelo celular ou pelo computador, comprimidas no navegador antes do envio e organizadas por data e área.
- **RF-ATD-08 [E]** Histórico de versões de cada evolução.
- **RF-ATD-09 [E]** Modelos de ficha: o padrão vem conforme o tipo de clínica, e o dono pode criar e editar campos. A clínica tem uma anamnese única, a mesma que a paciente preenche pelo link (RF-LNK-05). A avaliação e a evolução têm um modelo por categoria de serviço (facial, corporal, injetáveis…), escolhido sozinho pelo serviço do agendamento. Editar um modelo cria uma versão nova.
- **RF-ATD-10 [E]** Finalizar o atendimento gera a cobrança, com os serviços e os valores, que podem ser editados.
- **RF-ATD-11 [I]** Comparação de antes e depois, lado a lado, com controle deslizante. Dali, "Montar para divulgação" leva ao RF-ATD-15.
- **RF-ATD-12 [I]** Termos de consentimento por procedimento e termo de uso de imagem. O paciente pode assinar de três jeitos:
  - **na tela** (tablet ou celular), com o dedo ou uma caneta, inclusive no modo paciente (RF-ATD-16);
  - **no papel**: o sistema gera o PDF para imprimir e depois anexa a foto do termo assinado;
  - **pelo link**, no próprio celular (RF-LNK-09).
- **RF-ATD-13 [I]** Copiar da sessão anterior (decidido em 15/12/2026): na evolução, o botão preenche os campos com a última sessão do mesmo serviço escrita pela própria profissional, mostrando a data de origem. As regras estão na RN-ATD-07.
- **RF-ATD-14 [I]** Termo obrigatório (decidido em 15/12/2026): o termo vinculado ao serviço pode ser marcado como obrigatório (RF-SRV-08). Ao iniciar o atendimento sem ele valendo, aparece "Termo pendente", com as formas de assinar. As regras estão na RN-ATD-09.
- **RF-ATD-15 [D]** Antes e depois para divulgação (decidido em 15/12/2026): na comparação de antes e depois (RF-ATD-11), "Montar para divulgação" abre uma janela para escolher as 2 fotos, o formato (quadrado, para o feed, ou vertical, para os stories) e a posição do logo da clínica. O resultado é uma imagem para baixar. As regras estão na RN-ATD-11.
- **RF-ATD-16 [I]** Modo paciente (decidido em 15/12/2026): em "Assinar na tela" e na ficha de saúde, a opção "Entregar o aparelho à paciente" abre uma tela cheia e travada, só com o documento. Serve para assinar termos e para preencher a ficha de saúde (anamnese) de quem não preencheu pelo link. As regras estão na RN-ATD-10.
- **RF-ATD-17 [I]** Documentos do atendimento, em PDF (decidido em 15/12/2026):
  - **declaração de comparecimento:** paciente, data, horários de chegada e saída, dados da clínica, nome e registro no conselho da profissional e espaço para assinatura;
  - **orientações:** o texto de "depois" de cada serviço feito (RF-SRV-04), num documento só;
  - os botões ficam na tela do atendimento, no detalhe do agendamento finalizado e na página do paciente. As regras estão na RN-ATD-12.

**Regras**
- **RN-ATD-01:** quem vê a ficha, as fotos e os termos:
  - o dono vê a de todos os pacientes;
  - o profissional vê só a dos pacientes que já atendeu ou que têm um agendamento com ele (não cancelado). Quando um paciente passa a outro profissional, este ganha acesso ao histórico completo assim que houver o agendamento;
  - a recepção nunca vê.

  Alergias e contraindicações ficam no cadastro do paciente (RF-PAC-02), visíveis para toda a equipe.
- **RN-ATD-02:** a evolução pode **sempre** ser editada, mas só por quem a escreveu. Cada edição gera uma versão, com quem alterou, quando e o conteúdo anterior.
- **RN-ATD-03:** as fotos só são entregues pela API, com login e permissão. Nunca ficam públicas. As fotos tiradas pelo sistema no celular vão direto para o servidor e não ficam salvas na galeria do aparelho.
- **RN-ATD-04:** cada termo assinado registra data, hora, quem colheu a assinatura e a versão do texto do termo. No caso de menor de idade, quem assina é o responsável.
- **RN-ATD-05:** o termo de uso de imagem fica registrado no paciente e indica se as fotos podem ser usadas em divulgação.
- **RN-ATD-06:** quando o módulo de estoque estiver ativo, finalizar o atendimento dá baixa nos insumos (ver 4.14). O estoque é opcional: vem desligado e a clínica liga em Configurações. Desligado, somem o item Estoque do menu, os insumos dos serviços e a baixa automática.
- **RN-ATD-07:** copiar da sessão anterior (RF-ATD-13, decidido em 15/12/2026):
  - copia só das evoluções que a própria profissional escreveu. Se a paciente trocou de profissional, não há o que copiar;
  - traz as áreas, o produto, a quantidade, as orientações e os outros campos do modelo. Nunca copia o lote, as intercorrências nem as fotos;
  - os campos copiados ficam marcados até ela revisar;
  - se o modelo da evolução mudou (RF-ATD-09), copia só os campos que ainda existem.
- **RN-ATD-08:** alerta de contraindicação (RF-SRV-11, decidido em 15/12/2026):
  - **Atenção** só avisa. **Contraindicado** pede a confirmação da profissional, com justificativa, que vai para a ficha e para a auditoria;
  - o alerta aparece ao agendar, ao iniciar e na tela do atendimento. A profissional e o dono veem o motivo;
  - a recepção nunca vê a anamnese. Ao agendar, ela vê só o aviso genérico "Há um alerta de saúde para este serviço; a profissional avalia no atendimento";
  - o link público não mostra alerta à paciente.
- **RN-ATD-09:** termo obrigatório (RF-ATD-14, decidido em 15/12/2026):
  - a assinatura vale conforme o serviço (RF-SRV-08): uma vez, até o texto do termo mudar (padrão), ou a cada sessão;
  - ao iniciar o atendimento sem o termo valendo, aparece "Termo pendente", com os botões para assinar na tela, no modo paciente, pelo link ou no papel. Dá para seguir com o atendimento;
  - ao finalizar ainda sem o termo, é preciso escolher "Assinar depois", com motivo, que fica registrado. Isso deixa um aviso para a profissional até o termo ser assinado;
  - a recepção vê só que há termo pendente e o nome dele, sem o texto, para pedir a assinatura na chegada;
  - o termo pendente aparece na página do paciente e no painel do dia.
- **RN-ATD-10:** modo paciente (RF-ATD-16, decidido em 15/12/2026):
  - entregam o aparelho o dono, a recepção e a profissional. A recepção abre o modo pela página do paciente ou pelo painel do dia, nos termos pendentes e na ficha de saúde ainda não preenchida, e não vê o conteúdo depois;
  - tela cheia, sem menu e sem como voltar. Mostra só o nome da paciente e o documento;
  - no fim, aparece "Devolva o aparelho à clínica". Para sair, é preciso a senha de quem entregou o aparelho;
  - trava sozinho depois de 5 minutos parado, e também pede a senha;
  - sempre no tema claro. Funciona no tablet e no celular.
- **RN-ATD-11:** antes e depois para divulgação (RF-ATD-15, decidido em 15/12/2026):
  - o botão só se libera se o termo de uso de imagem da paciente permitir divulgação (RN-ATD-05). Sem isso, aparece com cadeado e o motivo;
  - montam o dono e a profissional que vê a ficha da paciente (RN-ATD-01);
  - a imagem sai sem tarja e sem o nome da paciente, com o logo da clínica;
  - cada montagem vai para a auditoria;
  - um lembrete diz que a divulgação segue as regras do conselho de cada profissional.
- **RN-ATD-12:** documentos do atendimento (RF-ATD-17, decidido em 15/12/2026):
  - emitem o dono, a recepção e a profissional, esta só dos próprios atendimentos;
  - os horários da declaração vêm de "Chegou" e "Finalizado" e podem ser ajustados antes de gerar;
  - a declaração não cita o procedimento. A marcação "Incluir o procedimento" o acrescenta, quando a paciente pede;
  - os dois PDFs seguem o modelo do recibo (RF-FIN-06), sempre no claro e com a cor da clínica (RN-ACE-14). Pelo WhatsApp, vai o texto das orientações, como hoje (RF-WPP-01);
  - cada declaração emitida vai para a auditoria.

### 4.10 Financeiro (FIN)

- **RF-FIN-01 [E]** Cobrança do atendimento: serviços realizados, desconto e total. A venda de produtos é [I].
- **RF-FIN-02 [E]** Recebimento com uma ou mais formas de pagamento. Pode ser parcial, e o que falta fica como saldo pendente do paciente.
- **RF-FIN-03 [E]** Lista de valores a receber, por paciente.
- **RF-FIN-04 [E]** Estorno, total ou parcial, com motivo.
- **RF-FIN-05 [E]** Caixa diário:
  - abertura, com o valor inicial em dinheiro;
  - entradas e saídas, incluindo retiradas e reforços em dinheiro;
  - fechamento com conferência por forma de pagamento.
- **RF-FIN-06 [I]** Recibo em PDF para o paciente.
- **RF-FIN-07 [I]** Taxas de cartão aplicadas a cada recebimento, para mostrar o valor líquido.
- **RF-FIN-08 [I]** Contas a pagar e a receber, com categorias, vencimento e repetição mensal.
- **RF-FIN-09 [I]** Fluxo de caixa e resultado do período (demonstrativo simplificado).
- **RF-FIN-10 [D]** Lucro por procedimento: preço − taxa do cartão − comissão − custo dos insumos. Quando o pagamento mistura formas, vale a taxa real de cada forma, proporcional ao valor pago em cada uma.
- **RF-FIN-11 [D]** Emissão de nota fiscal de serviço (adicional pago).
- **RF-FIN-12 [I]** Vale-presente (decidido em 15/12/2026):
  - **venda:** um valor em R$ ou um serviço, o comprador, o presenteado, a validade (padrão de 12 meses, RF-CFG-19) e uma mensagem. O pagamento segue o normal e entra no caixa. O sistema gera um código curto e único, uma imagem para mandar pelo WhatsApp e um PDF para imprimir, no claro e com a cor da clínica;
  - **uso:** na cobrança, "Vale-presente" é uma forma de pagamento que pede o código. O vale em R$ pode ser usado em partes, sem troco em dinheiro. O vale de um serviço cobre aquele serviço;
  - **lista:** vales ativos, usados e vencidos, com o saldo de cada um;
  - as regras estão na RN-FIN-10.

**Regras**
- **RN-FIN-01:** a recepção dá desconto até o limite definido pelo dono. Acima disso, só o dono:
  - a recepção pede a aprovação, a cobrança fica pendente e o dono recebe um aviso no sino para aprovar ou recusar;
  - o desconto é calculado sobre o preço dos serviços, e o crédito da avaliação (RN-FIN-06) é descontado depois;
  - o mesmo limite vale para o profissional que cria um orçamento (RN-VEN-03) e para a recepção na venda de pacote (RN-PCT-05).
- **RN-FIN-02:** dono e recepção podem estornar a qualquer momento, sempre com motivo obrigatório e registro na auditoria. O estorno pode ser de parte do valor, e a comissão é ajustada na mesma proporção (RN-COM-03).
- **RN-FIN-03:** se o recebimento estornado é de um caixa já fechado, o estorno entra como saída no caixa aberto do dia. O caixa fechado não muda.
- **RN-FIN-04:** o caixa é único ou um por profissional, conforme a configuração da clínica. No modo por profissional, a gaveta de dinheiro continua sendo uma só, que a recepção abre e fecha com o troco. O caixa de cada profissional só separa as entradas dela, e as retiradas e as despesas da clínica saem do caixa geral.
- **RN-FIN-05:** no fechamento, a pessoa informa quanto contou de cada forma de pagamento. O sistema compara com o esperado, registra a diferença e pede justificativa quando ela existe. Uma forma com esperado negativo, por causa de um estorno, aparece como saída e não pede contagem.
- **RN-FIN-06:** quando a avaliação é cobrada e a clínica desconta o valor do procedimento, o que o paciente pagou na avaliação vira **crédito**. Esse crédito é usado automaticamente na próxima cobrança de procedimento, qualquer que seja o procedimento, e não tem validade: fica no cadastro até ser usado.
- **RN-FIN-07:** o profissional não registra recebimentos. Ele só vê os valores dos próprios atendimentos.
- **RN-FIN-08:** quando o dono que também atende finaliza o próprio atendimento, a cobrança vai para a fila da recepção, como as dos outros profissionais, mas o dono pode registrar o recebimento ali mesmo, se quiser.
- **RN-FIN-09:** o fluxo de caixa (RF-FIN-09):
  - parte de um saldo inicial (banco e dinheiro), que o dono informa uma vez, e mostra o saldo do dia e o projetado;
  - o pagamento com cartão entra na data da venda, pelo valor líquido, já sem a taxa;
  - marcar uma comissão como paga lança uma saída;
  - uma conta paga com dinheiro da gaveta também entra como retirada no caixa do dia.
- **RN-FIN-10:** vale-presente (RF-FIN-12, decidido em 15/12/2026):
  - vendem o dono e a recepção. O vale não é vendido pelo link público;
  - o vale de um serviço garante o serviço, mesmo que o preço suba;
  - no faturamento, o vale conta na venda, como o pacote (RN-PCT-07): o valor entra todo no mês da venda, e o uso não soma de novo. A comissão sai no uso (RN-COM-06);
  - o dono pode prorrogar um vale, inclusive vencido, com motivo. O vencido fica na lista como "Vencido", com o saldo que sobrou. O destino desse saldo depende da revisão jurídica (P-11);
  - só o vale que não foi usado pode ser estornado (RN-FIN-02);
  - venda, uso, prorrogação e estorno vão para a auditoria.

### 4.11 Pacotes de sessões (PCT)

- **RF-PCT-01 [I]** Modelos de pacote: serviço, número de sessões, preço, validade e intervalo sugerido entre as sessões, usado para propor as datas na marcação em série. Editar um modelo vale só para as próximas vendas: os pacotes já vendidos mantêm as condições da compra.
- **RF-PCT-02 [I]** Venda do pacote ao paciente, paga na compra: à vista, parcelado ou com saldo pendente.
- **RF-PCT-03 [I]** Uso: ao finalizar um atendimento de um serviço coberto pelo pacote, o sistema desconta uma sessão, sem nova cobrança.
- **RF-PCT-04 [I]** Saldo de sessões e histórico no cadastro do paciente.
- **RF-PCT-05 [I]** Todas as sessões do pacote marcadas de uma vez (RF-AGE-13).
- **RF-PCT-06 [I]** Importação de saldos de pacotes de outro sistema (decidido em 17/12/2026):
  - **pela planilha:** a tela "Importar planilha" ganha a 3ª opção, "Saldos de pacotes", com as mesmas etapas dos pacientes e dos serviços (RF-PAC-10): planilha modelo, arquivo, ligação das colunas, prévia por grupos e relatório das linhas que ficaram de fora;
  - **um a um:** na ficha da paciente, "Lançar pacote trazido", para a clínica que tem só alguns;
  - **colunas:** CPF ou celular da paciente, serviço, sessões compradas, sessões já usadas, valor da venda, valor que falta pagar (opcional), data da compra (opcional) e validade;
  - as regras estão na RN-PCT-08.

**Regras**
- **RN-PCT-01:** cada pacote tem a validade definida pela clínica, contada a partir da compra.
  - Vencido, ele não pode mais ser usado, e o valor das sessões que sobraram fica com a clínica.
  - O dono pode prorrogar, mesmo depois de vencido: +30, +60 ou +90 dias, ou uma data livre, sempre com motivo, sem mudar o preço e com registro na auditoria. A recepção pede a prorrogação ao dono pelo sino.
  - 15 dias antes de vencer, a recepção recebe um aviso para lembrar a paciente pelo WhatsApp.
- **RN-PCT-02:** quando o paciente cancela um pacote com sessões não usadas, o sistema calcula a devolução: o valor pago menos as sessões feitas × o valor da sessão no pacote (preço efetivamente vendido ÷ número de sessões). Num pacote não quitado, a mesma conta é feita sobre o que foi pago. O **dono decide**:
  - **devolver o dinheiro**, lançado como estorno; ou
  - **transformar em crédito** do paciente.

  A multa é opcional: o padrão é sem multa, e o dono pode aplicar um percentual sobre o valor das sessões não usadas. A decisão fica registrada na auditoria.
- **RN-PCT-03:** a comissão é **por sessão realizada**, para quem fez a sessão, sobre o valor proporcional: o preço efetivamente vendido, já com o desconto, ÷ o número de sessões (por exemplo, R$ 2.565 ÷ 3 = R$ 855). Se o pacote ainda não estiver pago, a comissão fica pendente até o pagamento.
- **RN-PCT-04:** um pacote vendido com saldo pendente libera todas as sessões. O saldo vai para Valores a receber (RF-FIN-03), e a comissão das sessões feitas espera o pagamento (RN-PCT-03).
- **RN-PCT-05:** na venda de pacote, a recepção dá desconto até o limite dela. Acima disso, pede a aprovação do dono (RN-FIN-01).
- **RN-PCT-06:** na marcação de todas as sessões de uma vez (RF-PCT-05), o sistema propõe as datas pelo intervalo sugerido do modelo e aponta conflitos e feriados. A sessão que passaria da validade não é marcada, e o sistema avisa.
- **RN-PCT-07:** nos relatórios de faturamento (RF-REL-02), o pacote conta **na venda**: o valor vendido, já com o desconto, entra todo no mês da venda. As sessões de pacote contam como atendimentos, mas não somam valor de novo. A comissão continua por sessão feita (RN-PCT-03), e o recebimento segue o que foi pago (RF-FIN-02 e RN-PCT-04).

- **RN-PCT-08:** pacotes trazidos de outro sistema (RF-PCT-06, decidido em 17/12/2026):
  - **Quem lança:** só o dono, pela planilha ou um a um. Tudo vai para a auditoria.
  - **Paciente e serviço:**
    - a linha acha a paciente pelo CPF e, sem CPF, pelo celular. A paciente já precisa existir: a linha que não a acha vai para o grupo "com problema" da prévia, e a tela orienta importar os pacientes antes;
    - o serviço é achado pelo nome, e a coluna pode ser ligada aos serviços da clínica na etapa das colunas;
    - o pacote trazido não precisa de modelo de pacote (RF-PCT-01).
  - **Sessões:** entram o total comprado e quantas já foram usadas, por exemplo "pacote de 10, usou 4". A ficha mostra "4 feitas no sistema antigo", sem data nem profissional, e as 6 que faltam.
  - **Dinheiro:**
    - o valor da venda é obrigatório. Ele não entra no faturamento (RN-PCT-07) nem no caixa, porque foi recebido no outro sistema;
    - o valor serve para a comissão e para a devolução, se a paciente cancelar (RN-PCT-02), com o valor da sessão = valor da venda ÷ sessões compradas;
    - o que falta pagar vira uma cobrança em Valores a receber (RF-FIN-03). Quando a paciente paga, o recebimento entra no caixa como qualquer outro.
  - **Comissão:** as sessões feitas na DaskClinic geram comissão pela regra normal (RN-PCT-03). Se ainda há valor a receber, a comissão espera o pagamento.
  - **Validade:** vem da planilha. Na prévia, o dono decide dois grupos:
    - "Sem validade": usar X meses a partir de hoje, ou pular;
    - "Já vencidos": trazer vencidos, que ele pode prorrogar pela regra normal (RN-PCT-01), ou pular.
  - **Desfazer:** em até 7 dias, o histórico de importações tem "Desfazer esta importação", que tira os pacotes daquele arquivo e a cobrança do que faltava pagar. Os pacotes com sessão já usada ou agendada ficam, e a tela lista quais. Vai para a auditoria.
  - **Desenho (mockup de 18/12/2026):**
    - a tela "Importar planilha" tem duas abas, "Nova importação" e "Importações feitas". O histórico mostra as importações de pacientes, serviços e saldos, e cada uma guarda o relatório das linhas que ficaram de fora. Só a de saldos de pacotes pode ser desfeita;
    - o nome da paciente na planilha serve só para conferir: a busca é pelo CPF e, sem CPF, pelo celular. A prévia conta quantas foram achadas pelo celular e diz que isso não é erro;
    - a prévia separa as linhas em "Prontas para entrar", "Com problema" (paciente não encontrada, sem valor da venda) e "Pedem decisão". Em "Sem validade", o dono escolhe 3, 6, 12, 18 ou 24 meses a partir de hoje (12 já vem marcado), e "Já vencidos" começa em "trazer". O cartão "Resumo, com as suas decisões" e o botão "Importar N pacotes" mudam conforme as decisões;
    - no resultado, a tela mostra até que dia e hora dá para desfazer;
    - o desfazer abre uma janela em 2 etapas. A 1ª mostra o que sai (pacotes e cobranças) e o que fica, com o motivo (sessão feita aqui ou marcada); a 2ª pede a confirmação. A importação continua no histórico, marcada como desfeita, e quem ficou pode ser cancelado depois, um a um, pela regra normal (RN-PCT-02);
    - o pacote trazido tem a etiqueta "Trazido do sistema antigo" na ficha e no saldo de pacotes, que ganhou o filtro "Trazidos do sistema antigo". As sessões usadas aparecem como "Feita no sistema antigo", sem data nem profissional;
    - o pacote trazido não tem intervalo sugerido, porque não tem modelo. Ele conta como parado a partir da data da importação;
    - um a um: "Lançar pacote trazido" fica em "Mais ações" e na aba Pacotes da ficha. A janela tem 3 etapas (O pacote, Valores e validade, Conferir) e avisa quando as usadas passam das compradas, quando a validade já passou (o pacote entra vencido) e quando há valor a pagar (vira cobrança);
    - importar não gera aviso no sino.

### 4.12 Comissões (COM)

- **RF-COM-01 [I]** Regras por profissional e por serviço, em percentual ou valor fixo. Cada profissional tem um percentual geral e, se a clínica quiser, exceções por serviço, em percentual ou valor fixo (por exemplo, Beatriz: 35% e R$ 120 por preenchimento). A exceção vale no lugar do percentual geral.
- **RF-COM-02 [I]** Cálculo automático.
- **RF-COM-03 [I]** Relatório de comissões por período e por profissional, com a marcação de "paga".
- **RF-COM-04 [I]** O profissional vê as próprias comissões.

**Regras**
- **RN-COM-01:** a base do cálculo é escolhida pela clínica: **valor pago**, já com desconto (padrão), ou **valor líquido**, descontando também a taxa do cartão.
- **RN-COM-02:** a comissão só é devida sobre o que o paciente efetivamente pagou. Um pagamento parcial gera uma comissão proporcional, inclusive quando a regra é de valor fixo (por exemplo, R$ 120 × 60% pago).
- **RN-COM-03:** um estorno, total ou parcial, cancela a comissão correspondente na mesma proporção. Se ela já tiver sido paga, entra como desconto na próxima apuração.
- **RN-COM-04:** a avaliação não gera comissão sozinha. Quando o crédito da avaliação (RN-FIN-06) é usado, ele conta como pago no procedimento, e a comissão sai sobre o total. Assim, a comissão não é paga duas vezes.
- **RN-COM-05:** pagamento e acompanhamento:
  - o dia do pagamento é configurado pela clínica (padrão: dia 5 do mês seguinte);
  - quando a base é o valor líquido, a profissional vê as taxas descontadas;
  - na tela de comissões da profissional, o botão "Tenho uma dúvida" avisa o dono no sino.
- **RN-COM-06:** vale-presente e taxa de falta (decidido em 15/12/2026):
  - o atendimento pago com vale-presente gera comissão no uso, sobre o valor coberto pelo vale, para quem fez o atendimento, como num pagamento comum;
  - a taxa de falta (RN-AGE-11) não gera comissão.

### 4.13 Orçamentos e funil da avaliação (VEN): diferencial

- **RF-VEN-01 [I]** Orçamento ou plano de tratamento criado a partir da avaliação: serviços, sessões, valores, desconto e validade. Num item avulso, a quantidade de sessões pode ser ajustada e multiplica o preço; num item de pacote, as sessões seguem o modelo, e para mudá-las escolhe-se outro modelo. Pode ser gerado em PDF e enviado pelo WhatsApp.
- **RF-VEN-02 [I]** Situações do orçamento:
  - Aberto;
  - Aceito pela paciente, quando ela aceita pela página do orçamento (RF-VEN-06) e a clínica ainda não confirmou;
  - Aprovado;
  - Recusado, com motivo (preço, "vou pensar", foi para outra clínica, outro);
  - Vencido.
- **RF-VEN-03 [I]** Um orçamento aprovado vira venda (cobrança e/ou pacote) e agendamentos.
- **RF-VEN-04 [I]** Lembrete de acompanhamento de orçamentos abertos há X dias (RF-CFG-13).
- **RF-VEN-05 [I]** Funil: avaliações feitas → orçamentos → aprovados, por profissional e por período, com a taxa de conversão e os motivos de perda. Conta pelo mês da avaliação, e os "abertos" são os que estavam sem resposta no último dia do período.
- **RF-VEN-06 [I]** Página pública do orçamento: o botão do WhatsApp manda à paciente um link para ver o orçamento e baixar o PDF.
  - O link é único por orçamento, como o do agendamento, e expira junto com a validade.
  - A paciente pode aceitar tudo ou só alguns itens. Para aceitar, ela confirma a data de nascimento.
  - O aceite deixa o orçamento "Aceito pela paciente" e avisa a clínica no sino. A clínica confirma, cobra e marca as sessões, e só então ele vira Aprovado.
  - O histórico do orçamento mostra quando a paciente abriu a página.
  - Para menor de idade, o link vai para o responsável, que é quem aceita.

**Regras**
- **RN-VEN-01:** uma avaliação finalizada que não gerou orçamento aparece no funil como "sem proposta".
- **RN-VEN-02:** o orçamento é criado pelo profissional ou pelo dono. A recepção acompanha: vê os serviços, os valores e a situação, envia pelo WhatsApp e registra a aprovação ou a recusa. Ela nunca vê a ficha e não muda itens, valores nem desconto do orçamento; um desconto a mais só na cobrança, até o limite dela (RN-FIN-01).
- **RN-VEN-03:** o profissional dá desconto no orçamento até o mesmo limite da recepção. Acima disso, o orçamento só é enviado depois que o dono aprova pelo sino. O dono não tem limite.
- **RN-VEN-04:** aprovação:
  - pode ser por item: o que a paciente não aceitou fica registrado como recusado, com motivo, e volta ao Plano sugerido da ficha;
  - quem registra a aprovação escolhe entre cobrar tudo na hora, pela fila de cobrança, ou cobrar cada item avulso no dia do atendimento dele; o pacote é pago na compra (RF-PCT-02).
- **RN-VEN-05:** a recusa sempre pede o motivo (RF-VEN-02), inclusive quando é registrada pela lista de contato.
- **RN-VEN-06:** o orçamento vencido pode ser renovado pelo dono ou por quem o criou, por mais 15 dias, com registro no histórico.

### 4.14 Estoque (EST)

- **RF-EST-01 [D]** Cadastro de produtos e insumos: unidade e estoque mínimo.
- **RF-EST-02 [D]** Entradas com lote, validade, custo e fornecedor.
- **RF-EST-03 [D]** Baixa automática ao finalizar o atendimento, pelos insumos do serviço. A quantidade pode ser ajustada. Um insumo usado aos poucos (anestésico em bisnaga, óleo em litro) tem cadastrada a fração que cada serviço gasta (por exemplo, 0,1 bisnaga).
- **RF-EST-04 [D]** Alertas de estoque mínimo e de validade próxima. O prazo da validade próxima é configurado pela clínica (padrão: 60 dias antes de vencer).
- **RF-EST-05 [D]** Rastreabilidade: em quais pacientes cada lote foi usado.
- **RF-EST-06 [D]** Venda de produtos ao paciente.

**Regras**
- **RN-EST-01:** na baixa, o sistema sugere o lote com a validade mais próxima.
- **RN-EST-02:** só o dono faz ajuste de estoque, sempre com motivo obrigatório.
- **RN-EST-03:** na entrada de um produto com custo, o dono pode marcar para gerar a conta a pagar correspondente (RF-FIN-08).

### 4.15 Painéis e relatórios (REL)

- **RF-REL-01 [E]** Tela inicial (painel do dia), com uma versão por perfil:
  - **Dono:** números do dia e do mês (atendimentos, faturamento, faltas), caixa do dia, solicitações online, dinheiro parado em R$ (RF-REL-09), conversão das avaliações, aniversariantes, metas do mês com a projeção (RF-REL-13), termos pendentes dos agendamentos de hoje (RN-ATD-09), avisos de assinatura e primeiros passos (RF-PLT-12). Se ele atende, também a própria agenda de hoje.
  - **Recepção:** agenda do dia em lista (próximos, chegaram, atrasados), confirmações pendentes, solicitações online, atendimentos finalizados esperando cobrança, termos pendentes dos agendamentos de hoje, só com o nome do termo (RN-ATD-09), caixa do dia, aniversariantes e listas de contato.
  - **Profissional:** próximo paciente em destaque, com os alertas de alergia e contraindicação, agenda de hoje, quem já chegou, números do mês (atendimentos e comissões), os orçamentos dele em aberto, os termos pendentes e o pós-atendimento das próprias pacientes (RF-AGE-17).
  - **Super admin:** visão da plataforma (RF-ADM-07).
  - No celular, cada versão vira uma coluna única, com o mais urgente no topo. Os blocos que dependem de módulos Importantes ou Desejáveis só aparecem quando esses módulos existirem.
  - Enquanto o sistema é construído, cada cartão que ainda não tem dados aparece no lugar dele, com "Em breve" (decidido em 23/12/2026).
  - A saudação segue a hora da clínica: "Bom dia" das 5h às 11:59, "Boa tarde" das 12h às 17:59 e "Boa noite" das 18h às 4:59 (decidido em 23/12/2026).
- **RF-REL-02 [E]** Faturamento por período, profissional, serviço e forma de pagamento. Quando uma cobrança junta serviços de mais de um profissional, cada forma de pagamento é dividida entre eles pelo valor de cada item, como as taxas (RF-FIN-10).
- **RF-REL-03 [E]** Faltas e cancelamentos, com as taxas.
- **RF-REL-04 [E]** Conversão de avaliações em procedimentos (versão simples). O funil completo está no RF-VEN-05.
- **RF-REL-05 [E]** Pacientes novos e recorrentes.
- **RF-REL-06 [E]** "Meus números", para o profissional: atendimentos e valores dele, mais os orçamentos dele, as faltas dos pacientes dele e a ocupação da agenda dele. Sempre só os dele. Também mostra a própria meta (RF-REL-13) e a média e os comentários das pesquisas de satisfação dos próprios atendimentos (RF-REL-14).
- **RF-REL-07 [I]** Ocupação da agenda.
- **RF-REL-08 [I]** Ticket médio e serviços mais vendidos.
- **RF-REL-09 [I]** Painel do **dinheiro parado**:
  - mostra orçamentos abertos, retornos vencidos, pacotes parados e pacientes sumidos;
  - traz o valor estimado de cada grupo;
  - cada item tem o botão do WhatsApp.
- **RF-REL-10 [I]** Aniversariantes no painel.
- **RF-REL-11 [I]** Exportação de relatórios em CSV e PDF:
  - o dono exporta todos os relatórios;
  - o profissional exporta só "Meus números", em PDF;
  - a recepção não exporta, porque não vê relatórios;
  - toda exportação vai para a auditoria, com o relatório, o período e o formato (RF-AUD-01).
- **RF-REL-12 [I]** Origem das pacientes (decidido em 15/12/2026): para cada origem (RF-PAC-02), os pacientes novos no período, quantos fizeram procedimento, o faturamento e o ticket médio deles, com as linhas "Agendamento online" e "Sem origem". A seção "Quem mais indicou" (RF-PAC-12) mostra o faturamento das indicadas. As regras estão na RN-REL-08.
- **RF-REL-13 [I]** Metas do mês (decidido em 15/12/2026): meta de faturamento da clínica e de cada profissional, definida pelos donos em Configurações › Metas (RF-CFG-17). O Início da dona mostra a barra da clínica e a de cada profissional, com o percentual e a projeção. A profissional vê só a própria barra, em "Meus números". O relatório de faturamento (RF-REL-02) mostra a meta de cada mês. As regras estão na RN-REL-07.
- **RF-REL-14 [I]** Satisfação (decidido em 15/12/2026): média das notas da pesquisa (RF-LNK-10) por profissional, serviço e período, com os comentários. O relatório é só do dono.

**Regras**
- **RN-REL-01:** o profissional vê só os próprios números. A recepção não vê relatórios de faturamento: vê o painel do dia, o caixa e as listas de contato (orçamentos abertos, retornos vencidos, pacotes parados, pacientes sumidos). Nas listas, ela vê o valor de cada orçamento (RN-VEN-02), mas não os totais nem as estimativas em R$ do painel. O painel da recepção não mostra alergias nem nada da ficha.
- **RN-REL-02:** valores estimados do dinheiro parado (RF-REL-09):
  - paciente sumido: o ticket médio por atendimento dos últimos 12 meses (nos relatórios, uma nota explica a diferença para o ticket do mês);
  - retorno vencido: o preço atual do serviço de manutenção (um retoque sem custo conta R$ 0);
  - pacote parado: as sessões restantes × o valor da sessão no pacote.
- **RN-REL-03:** listas de contato:
  - o item sai sozinho quando se resolve: orçamento respondido ou vencido; pacote com sessão feita, cancelado ou vencido; retorno ou paciente sumido com horário marcado;
  - "Não atendeu" volta à lista no dia seguinte;
  - "Não quero mais" tira a paciente da lista por 6 meses. A opção "Nunca mais" liga a marcação "Não quer receber promoções" (RF-PAC-14);
  - a paciente com "Não quer receber promoções" não aparece em pacientes sumidos e aparece nas outras listas com a etiqueta (RN-PAC-10).
- **RN-REL-04:** período e comparação. Os relatórios abrem no mês atual até hoje, comparado com os mesmos dias do mês anterior (por exemplo, de 1 a 8 de dezembro contra de 1 a 8 de novembro). O mês anterior fica a um clique.
- **RN-REL-05:** como cada número é calculado:
  - taxa de faltas: faltas ÷ (atendidos + faltas);
  - taxa de cancelamentos: cancelamentos ÷ horários marcados;
  - ocupação: tempo marcado ÷ horas abertas na grade, sem contar bloqueios e feriados;
  - paciente novo: o que teve o primeiro atendimento no período.
- **RN-REL-06:** aniversariantes (RF-REL-10 e RF-PAC-13): a recepção vê a lista; a idade só aparece no relatório do dono; a mensagem para um paciente menor de idade vai para o responsável. A paciente com "Não quer receber promoções" fica fora da lista (RN-PAC-10).
- **RN-REL-07:** metas (RF-REL-13, decidido em 15/12/2026):
  - a meta mede só o faturamento. Ela se repete todo mês até ser mudada;
  - a meta da profissional usa a mesma conta do faturamento por profissional (RF-REL-02);
  - a projeção soma o faturado até hoje e o que está agendado até o fim do mês, pelo preço dos serviços;
  - a recepção não vê metas;
  - ao bater a meta, a barra fica verde, e um aviso vai para os donos e, na meta de uma profissional, também para ela.
- **RN-REL-08:** origem (RF-REL-12, decidido em 15/12/2026):
  - a origem conta pelo cadastro da paciente. Quem se cadastra pelo link fica com "Agendamento online" (RN-LNK-05), e o link nunca troca uma origem já preenchida;
  - o relatório é só do dono e exporta em CSV e PDF (RF-REL-11).

### 4.16 Comunicação (WPP)

- **RF-WPP-01 [E]** Botão "Enviar no WhatsApp": abre a conversa com o paciente e a mensagem já escrita (link `wa.me`). Serve para confirmação, lembrete, orientações, link do agendamento e orçamento.
- **RF-WPP-02 [E]** Modelos de mensagem editáveis, com variáveis como `{paciente}`, `{data}`, `{hora}`, `{profissional}` e `{link}`. Modelos novos de 15/12/2026: pós-atendimento, com o link da pesquisa (RF-AGE-17); envio de termo para assinar (RF-LNK-09); horários livres (RF-AGE-15); e pesquisa de satisfação (RF-LNK-10). Modelos novos de 17/12/2026: vaga da lista de espera e "ainda quer esperar?", para a linha perto de vencer (RN-AGE-17).
- **RF-WPP-03 [E]** E-mails do sistema para os usuários (pelo Resend): convite, confirmação de cadastro, recuperação de senha, faturas e avisos de segurança.
- **RF-WPP-04 [I]** Envio automático pela API oficial do WhatsApp (Meta), com o número da própria clínica. Cobre lembrete, confirmação com botões, pós-atendimento, retorno e aniversário. A clínica paga as mensagens direto à Meta. O aniversário automático respeita a marcação "Não quer receber promoções" (RN-PAC-10).
- **RF-WPP-05 [D]** Assistente de IA no WhatsApp, que responde e agenda sozinho (adicional pago).

### 4.17 Notificações (NOT)

A base é o módulo de notificações do DaskFinances: avisos em tempo real, marcação de lidos e modelos de texto.

**Requisitos**
- **RF-NOT-01 [E]** Ícone de sino no topo de todas as telas, no computador e no celular, com o número de avisos não lidos. Os avisos chegam em tempo real, sem recarregar a página.
- **RF-NOT-02 [E]** Lista de avisos: cada um com ícone, texto, horário e link para o que ele trata (o agendamento, a cobrança, o chamado). Dá para marcar como lido, marcar todos como lidos e filtrar por tipo.
  - O painel do sino mostra os mais recentes. São até 20, com rolagem. Clicar num aviso abre a tela e o marca como lido. O link "Ver todos os avisos" abre a **central de avisos**, uma página com a lista completa, no modelo da central de notificações do DaskFinances.
  - **Abas:** Todos, Não lidos, Lidos e Adiados, cada uma com a contagem. Os avisos são agrupados por dia (Hoje, Ontem, segunda 07/12…).
  - **Páginas:** 20 avisos por página, com "Anterior" e "Próxima" quando há mais de uma. Trocar de página limpa a seleção e volta ao alto da lista.
  - **Filtros:** por tipo (agenda, pacientes, dinheiro, vendas, estoque, equipe, assinatura, suporte, segurança, conforme o papel), busca no texto e período (desde e até).
  - **Em cada aviso:** marcar como lido ou não lido, adiar, remover e abrir o que ele trata.
    - Adiar tem as opções daqui a 1 hora, amanhã às 9h ou data e hora livres. O aviso vai para a aba Adiados e volta como não lido na hora marcada.
    - Remover tira o aviso da lista, com a opção "Desfazer".
  - **Seleção em lote:** caixa de seleção em cada aviso e "selecionar todos desta página", com as ações marcar como lidos, adiar e remover. Com a barra da seleção aberta, o aviso curto aparece acima dela.
  - **No celular,** os botões de cada aviso ficam embaixo do texto.
  - Também há "Marcar todos como lidos", "Limpar lidos" e o link para as preferências de avisos do Meu perfil (RF-NOT-04).
  - Os avisos de segurança e de assinatura não podem ser removidos nem adiados (RF-NOT-04).
  - A equipe da plataforma (super admin e atendente) tem a mesma central, com os avisos dela. Ela também recebe os avisos de segurança da própria conta, no sino e por e-mail, com o tipo "Segurança" na central.
  - **Aviso novo:** muda só o número do sino e as listas abertas, sem som nem janela. Sem o tempo real, o sistema consulta os avisos a cada 1 minuto.
  - **Quem tem várias clínicas** recebe o aviso de segurança em todas. Lido numa, fica lido em todas.
  - **Guarda:** nenhum aviso é apagado por enquanto. O prazo é decidido antes do lançamento.
- **RF-NOT-03 [E]** Avisos separados por papel, conforme a tabela abaixo.
- **RF-NOT-04 [E]** Preferências em "Meu perfil": cada pessoa liga ou desliga os avisos que o papel permite. Os avisos de segurança e de assinatura não podem ser desligados.
- **RF-NOT-05 [E]** Antecedência do aviso "paciente próximo do horário": padrão de 15 minutos, que a clínica ajusta de 5 a 60 minutos.
- **RF-NOT-06 [I]** Notificação push no celular e no computador, mesmo com o sistema fechado. Cada pessoa ativa no próprio aparelho. No iPhone, ela exige o sistema instalado na tela inicial (PWA).

**Avisos por papel**

Legenda: **Sim** = ligado por padrão · **Opcional** = desligado por padrão, a pessoa pode ligar · **Não** = o papel não recebe.

| Aviso | Dono | Recepção | Profissional |
|---|---|---|---|
| Novo agendamento pelo link público | Sim | Sim | Sim, os dele |
| Solicitação online para aprovar | Sim | Sim | Não |
| Agendamento criado, remarcado ou cancelado por outra pessoa na agenda dele | Sim, se atende | Não | Sim |
| Paciente confirmou presença pelo link | Sim | Sim | Sim, os dele |
| Paciente cancelou ou remarcou pelo link | Sim | Sim | Sim, os dele |
| Paciente com a etiqueta "Faltosa" agendou pelo link (RN-AGE-10) | Sim | Sim | Não |
| Paciente próximo do horário (RF-NOT-05) | Sim, os dele, se atende | Sim, de todos | Sim, os dele |
| Paciente chegou | Sim, os dele, se atende | Não | Sim, os dele |
| Termo deixado para assinar depois, até ser assinado (RN-ATD-09) | Sim, os dele, se atende | Não | Sim, os dele |
| Queixa registrada no pós-atendimento (RN-AGE-15) | Sim, os dele, se atende | Não | Sim, os dele |
| Protocolo da clínica mudou num serviço em que a pessoa tem versão própria (RN-SRV-05) | Sim, se atende | Não | Sim |
| Lista de espera: vaga aberta que combina com alguém, entrada pelo link e linha perto de vencer (RN-AGE-17) | Opcional | Sim | Opcional, só da própria agenda |
| As suas permissões foram ajustadas (RN-ACE-18) | Não | Sim, fixo | Sim, fixo |
| Atendimento finalizado, pronto para cobrar | Opcional | Sim | Não |
| Titularidade: pedido, resposta e cancelamento (RF-ACE-10) | Sim, só quem está no pedido | Não | Não |
| A clínica passou a exigir o 2FA (RF-ACE-13) | Sim, fixo, só quem não tem | Sim, fixo, só quem não tem | Sim, fixo, só quem não tem |
| Pagamento recebido | Sim | Não | Opcional, dos próprios atendimentos |
| Pedido de desconto acima do limite (RN-FIN-01) | Sim | Sim, a resposta ao pedido | Sim, a resposta ao pedido |
| Estorno feito, com valor e motivo | Sim | Não | Não |
| Caixa fechado com diferença, com a justificativa | Sim | Não | Não |
| Conta a pagar vencendo em 3 dias ou vencida | Sim | Não | Não |
| Comissão do período marcada como paga | Não | Não | Sim, as próprias |
| Dúvida de profissional sobre uma comissão (RN-COM-05) | Sim | Não | Não |
| Lista de faltas ainda com pendências no horário de fechamento (RF-AGE-08) | Opcional | Sim | Não |
| Agendamentos de profissional desativado para remarcar | Sim | Sim | Não |
| Orçamento aprovado ou recusado | Sim | Não | Sim, os próprios |
| Orçamento aceito pela paciente na página do orçamento (RF-VEN-06) | Sim | Sim | Sim, os próprios |
| Pedido de prorrogação de pacote (RN-PCT-01) | Sim | Sim, a resposta ao pedido | Não |
| Pacote de paciente vencendo em 15 dias (RN-PCT-01) | Não | Sim | Não |
| Orçamento aberto há X dias (RF-CFG-13) | Opcional | Sim | Sim, os próprios |
| Pesquisa de satisfação com nota 1 ou 2 (RN-LNK-17) | Sim | Não | Não |
| Meta do mês batida (RN-REL-07) | Sim | Não | Sim, a própria |
| Estoque baixo e validade próxima | Sim | Não | Não |
| Pedido de exclusão de dados (LGPD) perto do prazo ou vencido (RN-PAC-08) | Sim, fixo | Não | Não |
| Fatura gerada, vencendo, vencida, entrada em "somente leitura" e mudança de preço (RN-PLT-12) | Sim, fixo | Não | Não |
| Quantidade de vagas mudada pelo suporte (RN-PLT-14) | Sim, fixo, só o titular | Não | Não |
| Espaço para fotos em 80%, 95% e 100% da cota (RN-PLT-15) | Sim, fixo | Não | Não |
| Espaço extra para fotos contratado por outro dono (RN-PLT-18) | Sim, fixo, só o titular | Não | Não |
| Acesso de suporte iniciado ou encerrado, com o motivo (RF-ADM-06) | Sim, fixo | Sim, fixo, se for o usuário visto | Sim, fixo, se for o usuário visto |
| Chamado: resposta do suporte, resolvido, lembrete de que espera a resposta e fechamento automático (RF-SUP-07) | Sim, quem abriu | Sim, quem abriu | Sim, quem abriu |
| Segurança: acesso por aparelho novo, senha trocada, 2FA alterado, dados da conta alterados por outra pessoa (RN-ACE-16) | Sim, fixo | Sim, fixo | Sim, fixo |

**Equipe da plataforma:**
- O super admin recebe: nova clínica cadastrada, chamado novo ou respondido, prazo de chamado perto de vencer, fatura de clínica vencida, pedido de cancelamento de clínica, clínica que entra na lista de clínicas em risco (RN-ADM-06) e alertas de saúde do sistema, quando abrem e quando se resolvem. O "Já paguei" chega como um chamado financeiro novo.
- O atendente recebe só os avisos de chamados (RN-ADM-04).
- Avisos de chamados para a equipe da plataforma (RF-SUP-04):
  - chamado novo: toda a equipe;
  - resposta ou reabertura pelo usuário, prazo perto de vencer ou vencido, nota interna com menção: o responsável e quem segue o chamado; sem responsável, toda a equipe;
  - chamado atribuído ou transferido: o novo responsável e o anterior;
  - avaliação 1 ou 2: o responsável e o super admin.

**Regras**
- **RN-NOT-01:** ninguém recebe aviso do que as suas permissões não permitem ver: o papel, com os ajustes da pessoa (RN-ACE-18). O profissional só recebe avisos dos próprios agendamentos e atendimentos, e nenhum aviso mostra conteúdo da ficha.
- **RN-NOT-02:** o dono que também atende recebe os avisos de dono e, sobre a própria agenda, os de profissional.
- **RN-NOT-03:** os avisos são por clínica. Quem tem mais de uma clínica vê no seletor de clínicas quais têm avisos não lidos.
- **RN-NOT-04:** a notificação push não mostra dados sensíveis na tela bloqueada do aparelho: só o primeiro nome do paciente e o horário, nunca o serviço ou o procedimento.

### 4.18 Auditoria (AUD)

- **RF-AUD-01 [E]** Registro das ações sensíveis:
  - **Acesso e usuários:** login, mudanças de usuários e papéis, alterações de configuração (inclusive a exigência do 2FA, RF-ACE-13) e acessos do suporte.
  - **Agenda:** encaixes, cancelamentos, correções de situação, a etiqueta "Faltosa" tirada à mão e a taxa de falta dispensada.
  - **Financeiro:** descontos, estornos e vale-presente (venda, uso, prorrogação e estorno).
  - **Atendimento:** contraindicação confirmada com justificativa (RN-ATD-08), "Assinar depois" de um termo (RN-ATD-09), montagem do antes e depois para divulgação (RN-ATD-11) e declaração de comparecimento emitida (RN-ATD-12).
  - **Relatórios:** toda exportação, com o relatório, o período e o formato (RF-REL-11).
  - **Dados dos pacientes:** acesso e edição de fichas, alterações do cadastro (campo, antes e depois), exportações, anonimizações e "Não quer receber promoções" desmarcado (RN-PAC-10).
  - **Contas e entradas** (decidido em 22/12/2026):
    - quem tem mais de uma clínica aparece na auditoria de cada uma só quando a abre, no login ou na troca de clínica;
    - trocar ou redefinir a senha, ligar ou desligar o 2FA, renovar ou usar códigos de recuperação e encerrar outros aparelhos aparecem em todas as clínicas da pessoa;
    - as senhas e os códigos errados aparecem junto da entrada. Sem entrada, só o bloqueio (5 senhas ou 10 códigos) vira registro;
    - os encerramentos de segurança feitos pelo sistema também são registrados. O "Sair" comum, não;
    - a equipe da plataforma segue as mesmas regras, na auditoria da plataforma.
- **RF-AUD-02 [E]** Tela de auditoria para o dono, com filtros por pessoa, ação e período.
- As ações da equipe da plataforma ficam na auditoria da plataforma (RF-ADM-12).

**Regras**
- **RN-AUD-01:** os registros de auditoria não podem ser alterados nem apagados. Cada um guarda quem, quando, o quê e de qual IP, com o endereço inteiro também no IPv6. A ação e o registro são gravados juntos: sem o registro, a ação não vale (decidido em 22/12/2026).

### 4.19 Painel do super admin (ADM)

A base é o painel admin do DaskFinances (impersonação, faturas, cupons, manutenção, avisos e saúde do sistema). O painel fica numa área própria da mesma aplicação, usada pela equipe da plataforma: o super admin e os atendentes (RF-ADM-13).

**Requisitos**
- **RF-ADM-01 [E]** Clínicas:
  - **Lista:** nome, titular, situação, ciclo e valor por mês, vagas (em uso e contratadas), data de criação e última atividade. Filtros por situação e ciclo; busca por nome, CNPJ ou e-mail do titular. A clínica de demonstração fica fora da lista.
  - **"Para agir agora", em cima da lista** (decidido em 23/12/2026): só os cartões com caso real, que são os testes que terminam em até 3 dias, as tolerâncias que terminam hoje ou amanhã e as clínicas novas do dia. Sem nenhum, a seção some. Com mais de uma clínica nova, o botão ordena a lista pelas mais novas.
  - **Atendente:** vê a mesma lista e o mesmo detalhe, só com o ciclo, sem valores nem ações.
  - A lista em cartões ou tabela fica gravada na conta. A dos aceites dos documentos, não (decidido em 23/12/2026).
  - **Detalhe, sem nenhum dado de paciente:** dados da clínica e de cobrança, donos e titular, equipe (papel, último acesso e 2FA), assinatura (com as vagas), desconto e faturas, uso em números (pacientes, agendamentos no mês e espaço para fotos usado contra a cota, RN-PLT-15), chamados, acessos do suporte, contatos registrados pela lista de clínicas em risco (RF-ADM-15), aceites dos documentos (RF-ADM-14), indicações (RF-ADM-16) e histórico de ações. Na equipe, o super admin pode trocar o e-mail de acesso de alguém, só no suporte (RN-ACE-16).
- **RF-ADM-02 [E]** Criar uma clínica e convidar o dono: nome da clínica, tipo, nome e e-mail do dono, quantidade de vagas (padrão 1), ciclo e desconto opcional (RF-ADM-11). O convite vale 7 dias e pode ser reenviado. O teste começa quando o dono aceita (RF-PLT-02).
  - Decidido em 23/12/2026:
    - tipos: estética facial e corporal, harmonização facial, estética corporal, micropigmentação e sobrancelhas, depilação a laser, dermatologia estética e outro tipo;
    - reenviar gera um link novo, com mais 7 dias, e o anterior para de valer. Vale também para o convite vencido ou recusado, com 1 minuto entre os envios e até 3 por hora;
    - "Copiar o link do convite" só aparece logo depois de criar ou de reenviar naquela tela;
    - até o aceite, a clínica fica na lista com a marca "Convite pendente", "Convite vencido" ou "Convite recusado". Dá para corrigir o nome e o e-mail, com a senha, mudar as vagas e bloquear. Bloqueada, o convite não pode ser aceito;
    - os super admins recebem no sino, sem e-mail, a clínica nova cadastrada, a recusa do convite e o pedido de um convite novo.
- **RF-ADM-03 [E]** Ações sobre a clínica:
  - **Bloquear e desbloquear,** conforme a RN-ADM-02. Bloquear pede a senha do super admin; desbloquear, não. O tipo (fraude, abuso ou ordem judicial) e a explicação vão no e-mail para o titular. Nas outras ações, o motivo fica só na auditoria da plataforma (decidido em 23/12/2026).
  - **Estender o teste:** +3, +7 ou +14 dias, ou até uma data, com motivo obrigatório. O titular é avisado. Também reabre o teste de quem caiu em "somente leitura" sem pagar. A conta parte do último dia do teste ou, se ele já acabou, de hoje. "Até uma data" vai no máximo a 90 dias de hoje (decidido em 23/12/2026).
  - **Mudar a quantidade de vagas,** com motivo obrigatório. A mudança vai para a auditoria da plataforma, e o titular é avisado (RN-PLT-14). Vale em todas as situações, menos na cancelada (decidido em 23/12/2026).
  - **Dar espaço extra para fotos,** com motivo obrigatório e registro na auditoria da plataforma (RN-PLT-15).
  - **Cancelar:** com motivo e a senha do super admin. Ele escolhe quando vale: no fim do período pago ou na hora. A eliminação dos dados conta a partir dessa data (RN-PLT-09).
- **RF-ADM-04 [E]** Planos e preços: valor base, valor por vaga adicional, descontos dos ciclos semestral e anual (em %, só sobre o valor base, RF-PLT-15), adicionais, espaço para fotos (GB com a 1ª vaga, GB por vaga a mais, tamanho e preço do bloco adicional, RN-PLT-15), instruções de pagamento (chave PIX e o texto que aparece em "Meu plano" e na fatura) e o histórico das tabelas de preço. A mudança de preço segue a RN-PLT-12. Uma tabela agendada não é editada: o super admin cancela a mudança, com a senha, e cria outra. Só dá para cancelar antes da data das clínicas novas. Os limites contra erro de digitação são R$ 0,01 a R$ 100.000,00 no valor base e descontos de 0% a 99% (decidido em 23/12/2026).
- **RF-ADM-05 [E]** Faturas de todas as clínicas:
  - situações: Aberta, Vencida, Paga e Cancelada. Quando o dono usa o "Já paguei", a fatura ganha a marca "comprovante enviado", com link para o chamado;
  - registrar pagamento: valor, data, forma (PIX, boleto, transferência ou cartão) e observação. Aceita pagamento parcial, e a fatura só fica paga com o total, como no DaskFinances;
  - cancelar, com motivo, e gerar uma fatura avulsa, com itens e vencimento;
  - a fatura não é editada: o super admin cancela e gera outra.
- **RF-ADM-06 [E]** Acesso de suporte, para o super admin e o atendente, com os números do DaskFinances:
  - **Entrada:** escolher "ver como" um usuário ativo da clínica, informar o motivo ou o número do chamado e confirmar com a senha ou o código do 2FA. Enquanto os chamados não existem, "Um chamado" aparece desligado, com "Em breve".
  - **Situações:** entra em qualquer clínica, até na bloqueada. Na bloqueada, na somente leitura e na cancelada, só vê: nem o suporte altera nada.
  - **Um acesso por pessoa da equipe:** com outro aberto, a tela avisa e oferece encerrar o outro. Duas pessoas do suporte podem estar na mesma clínica.
  - **Tempo:** 15 minutos, que podem ser renovados sem limite. No fim, a tela para e dá 5 minutos para renovar, sem senha e sem aviso novo. Sem resposta, o acesso termina.
  - **Alterações:** o acesso começa só para leitura. "Liberar alterações" pede a senha de novo e vale 5 minutos.
  - **O que fica fechado:** ficha, fotos e termos ficam ocultos (RN-ADM-03). Senha, 2FA, exportação e anonimização ficam sempre fechadas. Também ficam, mesmo com as alterações liberadas:
    - a conta da pessoa (nome, celular, e-mail, aparelhos e aceites), a titularidade, as vagas e os avisos do sino, que o suporte só vê;
    - em Usuários, criar conta com senha temporária, definir outra senha, exigir ou desligar o 2FA e trocar o e-mail de acesso.
  - **O que as alterações liberam em Usuários:** convidar por e-mail, corrigir nome e celular, mudar o papel, desativar e reativar.
  - **Pendências da pessoa vista** (senha temporária, 2FA, termos): o suporte pula e vê a clínica. O tema, o menu e o modo de ver a lista são os da pessoa, e mudá-los não grava nada.
  - **Pessoa vista desativada no meio:** o acesso termina na hora.
  - **"Sair":** encerra o acesso e volta à página da clínica no painel, ainda conectado.
  - **Faixa fixa no topo:** mostra que é um acesso de suporte, como quem ele está vendo e o tempo restante, com os botões Liberar alterações, Trocar usuário e Encerrar.
  - **Avisos:** todos os donos e o usuário visto recebem um aviso no sino ao começar e ao terminar, com o motivo. Na troca de usuário, os donos e a pessoa nova recebem o de início, e a anterior, o de fim.
  - **Histórico:** os 5 últimos acessos na tela de entrar, e todos na aba Suporte da clínica, de 20 em 20. O atendente vê os mesmos.
  - **Registro:** cada ação vai para a auditoria da clínica como "Suporte DaskClinic, vendo como …" e para a auditoria da plataforma (RF-ADM-12).
- **RF-ADM-07 [E]** Visão geral:
  - **números:** clínicas ativas, em teste, atrasadas, em "somente leitura" e bloqueadas; receita recorrente do mês; conversão dos testes em clientes pagantes;
  - **"Para agir agora":** testes que terminam em 3 dias, faturas vencidas, tolerâncias no fim, comprovantes para conferir, chamados perto do prazo e clínicas em risco (RF-ADM-15);
  - **evolução de 12 meses:** receita recorrente, clínicas novas e cancelamentos, mês a mês;
  - **motivos de cancelamento** escolhidos pelos titulares (RF-PLT-13), com a contagem de cada um;
  - **indicadores no topo,** como no DaskFinances: manutenção ativa, avisos no ar e acessos de suporte em andamento. Ficam nas telas do super admin, e a barra some quando não há nenhum.
- **RF-ADM-08 [I]** Avisos para as clínicas e modo de manutenção:
  - **Aviso** (faixa no topo, como os banners do DaskFinances):
    - campos: título, texto, tom (informativo, atenção, crítico ou novidade), link, início e fim;
    - público: todas as clínicas ou por situação da assinatura; só os donos ou todos os papéis;
    - pode ser dispensado, menos o crítico;
    - situações: no ar, agendado e encerrado.
  - **Manutenção:** ligar agora ou agendar, com atalhos de 30 min, 1 h, 2 h e 4 h, e uma mensagem. Ligar agora pede a senha.
    - A faixa avisa a partir de 24 horas antes.
    - Durante a manutenção, a equipe das clínicas só consulta, como em "somente leitura", e o link público mostra "agenda online em manutenção até HH:MM".
    - A equipe da plataforma continua usando tudo.
- **RF-ADM-09 [I]** Saúde do sistema, numa tela com abas:
  - situação da API, do banco, do armazenamento e da memória;
  - tarefas agendadas: geração de faturas, avisos de cobrança, lembretes, eliminação após 90 dias, backup diário e restauração da demonstração;
  - erros registrados;
  - envios de e-mail: enviados, com falha e suprimidos;
  - alertas com os limites do DaskFinances, que chegam no sino.
- **RF-ADM-10 [I]** Clínica de demonstração, com dados fictícios (pacientes, agenda, atendimentos, financeiro e vendas), para treinar, testar e mostrar o sistema. Só o super admin usa.
  - É uma clínica só, de harmonização facial.
  - O super admin troca de papel à vontade: dono, recepção ou um dos profissionais.
  - Um botão restaura os dados ao estado inicial, refeitos com as datas a partir de hoje.
  - Uma faixa fixa mostra "Demonstração · você está como … [trocar papel] · Restaurar · Sair".
- **RF-ADM-11 [I]** Condições especiais de preço (RN-PLT-13):
  - **Desconto por clínica:** em % ou em R$, com prazo opcional (por exemplo, 3 meses) e motivo. Aparece na fatura e em "Meu plano".
  - **Cupons,** como no DaskFinances: código; desconto em %, em R$ ou em dias extras de teste; duração em meses; limite de usos; validade; ativo ou não. O dono usa o cupom no cadastro ou em "Meu plano".
- **RF-ADM-12 [E]** Auditoria da plataforma, numa tela própria:
  - guarda as ações da equipe da plataforma: pagamentos, cancelamentos de fatura, bloqueios, testes estendidos, vagas, preços, descontos e cupons, avisos, manutenção, acessos de suporte, mudanças na equipe, versões dos documentos (RF-ADM-14), contatos com clínicas em risco (RF-ADM-15) e valores e créditos das indicações (RF-ADM-16);
  - filtros por pessoa, ação, clínica e período;
  - segue a RN-AUD-01. O que acontece dentro de uma clínica continua também na auditoria dela.
- **RF-ADM-13 [I]** Equipe da plataforma, com dois papéis: super admin e atendente (RN-ADM-04).
  - O primeiro super admin é criado por um comando no servidor.
  - Só o super admin convida, muda o papel e desativa. O convite vale 7 dias. Mudar o papel e desativar pedem a senha.
  - O super admin edita o nome e o e-mail de qualquer pessoa da equipe, pedindo a senha (decidido em 14/12/2026). O e-mail novo só vale depois que a pessoa confirma o código enviado a ele (RN-ACE-12); até lá, ela entra com o antigo. A mudança vai para a auditoria da plataforma, e a pessoa recebe um aviso de segurança.
  - O último super admin não pode ser desativado.
  - O 2FA é obrigatório para os dois papéis.
  - O "Meu perfil" é o mesmo dos usuários das clínicas, sem a parte das clínicas.
- **RF-ADM-14 [E]** Documentos (decidido em 15/12/2026): Termos de uso, Política de privacidade (incluída em 22/12/2026), Contrato de tratamento de dados e a política de privacidade do link (RN-LNK-13).
  - Cada versão tem o texto, o resumo do que mudou, a lista dos itens que mudaram (título e texto de cada um, decidido em 22/12/2026) e a data em que começa a valer. O super admin agenda a versão nova, que segue a RN-PLT-16.
  - Decidido em 23/12/2026: a data é a partir de amanhã, à 0h de Brasília; são de 1 a 10 itens do que mudou; e o texto novo parte do que está em vigor. A versão agendada pode ser editada até a véspera, e a auditoria guarda o antes e o depois. Não há como cancelá-la.
  - Para cada versão, a tela mostra quem aceitou e quem falta.
  - Os textos de verdade vêm da P-11. No mockup, textos de exemplo.
- **RF-ADM-15 [I]** Clínicas em risco (decidido em 15/12/2026): lista própria no menu da plataforma, com o motivo de cada clínica, há quanto tempo e o último contato. "Registrar contato" guarda o canal, o resumo e uma data para olhar de novo, e os contatos aparecem no detalhe da clínica. A contagem entra em "Para agir agora" (RF-ADM-07). As regras estão na RN-ADM-06.
- **RF-ADM-16 [D]** Indicações (decidido em 15/12/2026): quem indicou quem, a situação de cada indicada e os créditos dados, com os valores do programa (RN-PLT-17), que o super admin muda.

**Regras**
- **RN-ADM-01:** a clínica de demonstração não tem assinatura, fica fora dos números da plataforma e não envia nada para fora (e-mails, WhatsApp, push). O link público dela mostra que é uma demonstração.
- **RN-ADM-02:** o bloqueio é total, para casos de fraude, abuso ou ordem judicial.
  - Ninguém da equipe da clínica entra: depois do login aparece "Clínica bloqueada", com o botão para abrir chamado.
  - O link público sai do ar.
  - O motivo é obrigatório, e o titular recebe um e-mail.
  - Ao desbloquear, a clínica volta à situação anterior. Os dados nunca são apagados por causa do bloqueio (RN-PLT-08).
- **RN-ADM-03:** no acesso de suporte, a ficha, as fotos e os termos aparecem como "conteúdo clínico oculto no acesso de suporte", e o resto aparece igual ao que o usuário vê. A DaskClinic é operadora dos dados e não precisa ver dados de saúde para dar suporte (RNF-04).
- **RN-ADM-04:** o atendente vê as Clínicas (sem valores nem faturas), o Suporte e o acesso de suporte, e o painel dele abre em Chamados.
  - Também vê a lista de clínicas em risco, sem valores, e registra os contatos (RF-ADM-15). Documentos e Indicações ficam só com o super admin.
  - Ele pode liberar alterações no acesso de suporte com a senha, como o super admin.
  - No Meu plano da clínica, vê a situação, as datas e as vagas. No lugar dos preços: "Os valores ficam com o super admin."
  - A regra dos valores é a da assinatura: no acesso de suporte, ele vê os preços dos serviços da clínica (decidido em 25/12/2026).
  - No Suporte, ele atende a fila, cria e edita modelos de resposta e lê os artigos da central. Escrever artigos e mudar o horário de atendimento e os prazos é só do super admin.
  - Não bloqueia clínicas, não estende testes e não mexe em vagas, preços, cupons, descontos, faturas nem demonstração. O grupo Plataforma do menu (avisos, manutenção, saúde do sistema, auditoria, equipe e documentos) não aparece para ele.
  - No sino, recebe só os avisos de chamados.
- **RN-ADM-05:** o acesso de suporte não pode "ver como" um usuário desativado nem alguém da equipe da plataforma, e não pode ser aberto dentro de outro acesso de suporte.
- **RN-ADM-06:** clínicas em risco (RF-ADM-15, decidido em 15/12/2026):
  - os sinais são dois: nenhum dono entrou no sistema nos últimos 14 dias, ou houve nota 1 ou 2 num chamado dos últimos 30 dias (RF-SUP-08). O super admin pode mudar os números;
  - a fatura atrasada fica de fora, porque já aparece em "Para agir agora";
  - a clínica sai da lista sozinha quando o sinal some, e os contatos registrados continuam no detalhe dela;
  - a entrada de uma clínica na lista avisa o super admin no sino, com o motivo (4.17, decidido em 16/12/2026). O atendente não recebe esse aviso: ele abre a lista pelo menu;
  - as clínicas canceladas e bloqueadas e a de demonstração ficam fora.

### 4.20 Suporte (SUP)

Canal oficial entre os usuários das clínicas e o super admin. A base é o módulo de suporte do DaskFinances, adaptado para clínicas.

**Requisitos**
- **RF-SUP-01 [E]** Abrir chamado, para qualquer usuário de uma clínica:
  - assunto (5 a 200 caracteres), tipo (Erro, Dúvida, Sugestão, Financeiro ou Outro), urgência (Baixa, Média ou Alta; o padrão é Média) e descrição (5 a 5.000 caracteres). A urgência "Urgente" só a equipe da plataforma marca;
  - anexos: PDF e imagens (JPEG, PNG e WEBP), até 5 MB cada e até 5 por mensagem;
  - o chamado fica ligado à clínica em que o usuário estava;
  - cada pessoa abre até 5 chamados em 24 horas;
  - nos chamados de Erro, vão junto o navegador e a tela em que a pessoa estava. Esses dados são apagados 90 dias depois de o chamado fechar;
  - a tela mostra o prazo da primeira resposta para a urgência escolhida (RF-SUP-06).
- **RF-SUP-02 [E]** "Meus chamados": lista com a situação de cada um e a conversa, com mensagens e anexos. Quando o suporte responde, o usuário recebe aviso por e-mail e no sino. O e-mail só avisa: a resposta é sempre dada dentro do sistema.
- **RF-SUP-03 [E]** Situações: Aberto, Em andamento, Aguardando você, Resolvido e Fechado, como no DaskFinances.
  - A resposta da equipe passa o chamado para "Aguardando você", e a do usuário o devolve para "Em andamento".
  - Quem abriu pode cancelar enquanto não houver resposta.
  - Também pode confirmar a solução, avaliando (RF-SUP-08).
  - Pode reabrir um chamado resolvido em até 7 dias e um fechado em até 30 dias.
- **RF-SUP-04 [E]** Fila de chamados da equipe da plataforma (super admin e atendente):
  - **Responsável:** cada chamado tem um. Dá para assumir um chamado sem responsável, atribuir a alguém da equipe e transferir com motivo; o responsável anterior é avisado. Quem dá a primeira resposta num chamado sem responsável passa a ser o responsável.
  - **Filas prontas:** Todos em aberto, Minha fila, Sem responsável, Fora do prazo, Seguindo, Adiados e Avaliação baixa (notas 1 e 2 dos últimos 30 dias).
  - **Filtros:** situação, tipo, urgência, clínica, responsável e etiqueta.
  - **No chamado:** responder, escrever nota interna (o usuário não vê, e dá para mencionar alguém da equipe com @), mudar a situação e a urgência.
  - **Editar:** a mensagem enviada pode ser editada por 5 minutos, e o texto anterior fica no histórico.
- **RF-SUP-05 [E]** No detalhe do chamado, o super admin e o atendente veem a clínica, a situação da assinatura e o papel de quem abriu. Dali, podem entrar na clínica pelo acesso de suporte (RF-ADM-06).
- **RF-SUP-06 [I]** Prazo da primeira resposta e de cada resposta seguinte, por urgência, como no DaskFinances:
  - Urgente: 1 hora corrida, mesmo fora do horário;
  - Alta: 4 horas;
  - Média: 1 dia útil;
  - Baixa: 2 dias úteis.
  - O prazo conta só dentro do horário de atendimento. O padrão é de segunda a sexta, das 9h às 18h, sem os feriados nacionais, e o super admin pode mudá-lo numa tela do grupo Suporte.
  - O aviso sai aos 75% do prazo e quando ele vence. Vai para o responsável; sem responsável, para toda a equipe da plataforma.
- **RF-SUP-07 [I]** Lembrete e resolução automática:
  - depois de 3 dias em "Aguardando você", o usuário recebe um lembrete;
  - 4 dias depois do lembrete, sem resposta, o chamado é resolvido sozinho;
  - um chamado resolvido fecha sozinho depois de 7 dias;
  - esses prazos contam em dias corridos, inclusive fins de semana e feriados.
- **RF-SUP-08 [I]** Avaliação do atendimento: de 1 a 5 estrelas, com pontos positivos opcionais (Rapidez, Clareza, Cordialidade, Solução completa e Acompanhamento) e comentário de até 500 caracteres.
  - Avaliar um chamado resolvido o fecha. Um chamado fechado pode ser avaliado em até 30 dias.
  - Uma nota 1 ou 2 avisa o responsável e o super admin.
  - Em "Meus chamados", uma faixa mostra os chamados que esperam avaliação.
- **RF-SUP-09 [I]** Modelos de resposta, que o super admin e o atendente criam, editam, duplicam e excluem (com confirmação):
  - título, texto e categoria;
  - variáveis {{nome}}, {{chamado}}, {{assunto}}, {{atendente}} e {{clinica}};
  - ao ser usado, o modelo também pode marcar o chamado como Resolvido, mudar a urgência e pôr etiquetas;
  - a tela mostra quantas vezes cada modelo foi usado.
- **RF-SUP-10 [I]** Indicadores do suporte, para 7, 30 ou 90 dias:
  - chamados abertos e fila de agora;
  - tempo da primeira resposta e da solução (média, mediana e 90% dos casos);
  - % de respostas dentro do prazo;
  - nota média e % de notas 4 e 5;
  - reaberturas;
  - números por atendente, por tipo e por etiqueta.
- **RF-SUP-11 [I]** Central de ajuda, só para quem está logado:
  - artigos escritos pelo super admin: título, resumo, texto, categoria, etiquetas, rascunho ou publicado, e o público (todos ou só os donos);
  - busca sem acento e sem diferença entre maiúsculas e minúsculas;
  - "Este artigo ajudou?". O "Não" oferece "Abrir chamado sobre isso";
  - conta as visualizações.
  - Ao abrir um chamado, enquanto a pessoa digita o assunto, aparecem os 5 artigos mais parecidos. A tela de artigos mostra quantos chamados eles evitaram.
- **RF-SUP-12 [I]** Triagem da fila, como no DaskFinances:
  - **etiquetas:** internas, que o usuário não vê;
  - **seguir:** receber os avisos de um chamado sem ser o responsável;
  - **adiar:** tirar o chamado da fila até uma data, de 5 minutos a 90 dias;
  - **juntar duplicados:** dois chamados da mesma pessoa viram um, e o de origem fecha como "juntado";
  - **ações em massa:** fechar, atribuir, mudar a urgência e pôr ou tirar etiquetas em até 200 chamados de uma vez.
- **RF-SUP-13 [E]** Menu "Ajuda e suporte", para todos os usuários das clínicas: Central de ajuda, Meus chamados, Abrir chamado, Rever o tour e Primeiros passos (RF-PLT-11 e RF-PLT-12).

**Regras**
- **RN-SUP-01:** cada usuário vê os próprios chamados. O dono vê também os da equipe da clínica, só para leitura. O tipo "financeiro" (assinatura e faturas) só aparece para os donos.
- **RN-SUP-02:** abrir e responder chamados funciona mesmo com a clínica em "somente leitura" ou cancelada, para que ela sempre consiga pedir ajuda.
- **RN-SUP-03:** o chamado não é lugar para dados de pacientes. A tela de abertura avisa isso.
  - CPF e número de cartão são trocados sozinhos por "[CPF oculto]" e "[cartão final 1234 oculto]", no assunto e nas mensagens. A tela avisa antes de enviar.
  - O super admin e o atendente podem ocultar trechos ("[oculto pela equipe]") e remover anexos com dados sensíveis. O texto também sai dos avisos e do histórico.
  - A ação fica registrada, sem guardar o texto ocultado.
- **RN-SUP-04:** os anexos seguem as regras de arquivos do RNF-05.
- **RN-SUP-05:** um usuário desativado perde o acesso aos chamados da clínica. O histórico continua visível para o dono e para a equipe da plataforma. Quando alguém da equipe da plataforma é desativado ou muda de papel, os chamados abertos dele voltam para a fila sem responsável.
- **RN-SUP-06:** o dono vê os chamados da equipe numa tela própria de Administração, "Chamados da equipe", só para leitura. Em "Meus chamados" ficam só os dele.

### 4.21 Site de vendas (SITE)

Página pública, sem login. É a página inicial do próprio sistema: quem abre o endereço da DaskClinic, sem mais nada, vê o site (seção 8). É o primeiro contato da clínica com a DaskClinic. Decidido em 15/12/2026 e, sobre o lugar do site, em 23/12/2026.

**Requisitos**
- **RF-SITE-01 [E]** Página única, no computador e no celular, com estas seções:
  - abertura, com o botão do teste grátis de 7 dias sem cartão (RF-PLT-04) e o link para entrar;
  - funcionalidades: agenda, link público, ficha e fotos, financeiro, pacotes, comissões, relatórios e WhatsApp, cada uma com uma imagem das telas;
  - o diferencial: o funil avaliação → tratamento e o painel de dinheiro parado, explicados com um exemplo;
  - perfis de usuário (RF-SITE-02);
  - preços nos três ciclos, com o simulador (RF-SITE-03);
  - segurança e LGPD: dados separados por clínica, 2FA, fotos protegidas, exportação e exclusão dos dados;
  - perguntas frequentes: teste sem cartão, quem conta no preço, como pagar (PIX), cancelamento e exportação dos dados, mudar a quantidade de vagas.
  - Não há depoimentos enquanto não houver clientes reais.
- **RF-SITE-02 [E]** Perfis de usuário, explicados para quem ainda não conhece o sistema:
  - **Dono:** cuida de tudo na clínica. Pode atender ou não, e só ocupa uma vaga se atender;
  - **Recepção:** agenda de todos, pacientes, caixa e recebimentos. Não ocupa vaga e não tem limite;
  - **Profissional:** a própria agenda, as fichas e os números dos próprios atendimentos. Ocupa uma vaga.
- **RF-SITE-03 [E]** Simulador de preço, no formato "Monte sua equipe" (escolha de 15/12/2026):
  - a pessoa diz se o dono atende e quantos profissionais e quantas recepcionistas a clínica tem;
  - o site calcula as vagas (profissionais + dono que atende, no mínimo 1) e mostra que a recepção não muda o preço. Não há ajuste de vagas além da equipe: quem precisar de mais aumenta depois, em Meu plano;
  - vê o valor no mensal, no semestral e no anual, com o desconto de cada ciclo;
  - o botão do teste leva ao cadastro com a quantidade já preenchida (RF-PLT-01);
  - o total vai até 999 vagas, e as recepcionistas, até 999: é só proteção contra erro de digitação (23/12/2026).
- **RF-SITE-04 [E]** Os preços e o simulador usam a tabela de preços que vale para clínicas novas naquele dia (RF-ADM-04 e RN-PLT-12), lida do sistema. Quando uma tabela nova começa a valer (RN-PLT-12), o site muda sozinho, na hora. Os preços não pedem login, mas só as páginas da DaskClinic podem lê-los (decidido em 23/12/2026, no lugar da abertura a qualquer site, de 22/12/2026).
  - Com o sistema fora do ar, o site continua aberto e só os valores somem. No lugar deles, "Os preços aparecem aqui em instantes.", com nova busca a cada 10 segundos e sem aviso de erro.
- **RF-SITE-05 [E]** Quem já está conectado também vê o site (decidido em 23/12/2026). No lugar de "Entrar" e dos botões do teste grátis, aparece "Ir para o sistema".
- **RF-SITE-06 [E]** O site é sempre claro. O tema escolhido pela pessoa continua valendo no login e no sistema (decidido em 23/12/2026).

---

## 5. Requisitos não funcionais

- **RNF-01: isolamento por clínica.** Toda tabela com dados de clínica é protegida no próprio banco (Row Level Security do PostgreSQL). Testes automáticos tentam ler dados de outra clínica e precisam falhar.
- **RNF-02: autenticação segura**, herdada do DaskFinances:
  - sessão em cookies que o JavaScript não lê (HttpOnly, SameSite);
  - renovação da sessão com troca do token a cada uso;
  - proteção contra CSRF;
  - limite de tentativas e captcha Turnstile;
  - 2FA por aplicativo (TOTP) e senhas com bcrypt;
  - encerramento de sessões a qualquer momento.
- **RNF-03: cabeçalhos de segurança e CSP** configurados no servidor web, e CORS restrito ao domínio do sistema.
- **RNF-04: LGPD.**
  - A clínica é a **controladora** dos dados dos pacientes, e a DaskClinic é a **operadora**.
  - Dados de saúde são sensíveis, por isso cada papel vê só o necessário e o acesso às fichas fica na auditoria. O acesso de suporte não mostra ficha, fotos nem termos (RN-ADM-03).
  - O dono pode exportar e anonimizar os dados de um paciente.
  - Os logs não guardam dados pessoais, que são mascarados.
  - Haverá termos de uso, política de privacidade e contrato de tratamento de dados.
- **RNF-05: arquivos e fotos.**
  - Ficam no disco do servidor, fora da pasta pública, e só são entregues pela API com login.
  - O tipo real do arquivo é conferido pela assinatura dos bytes, e há um tamanho máximo.
  - As fotos são comprimidas no navegador antes do envio e reduzidas para no máximo 2.000 px no lado maior.
  - Cada PDF ou imagem tem até 5 MB, como nos chamados.
  - O código grava os arquivos por meio de uma peça única, para permitir trocar o disco pela nuvem no futuro.
  - Cada clínica tem uma cota de espaço para fotos (RN-PLT-15).
- **RNF-06: datas** gravadas em UTC e exibidas no fuso de cada clínica.
- **RNF-07: valores monetários** guardados em centavos (números inteiros), sem arredondamentos imprecisos.
- **RNF-08: nada é apagado de verdade.** Os registros são inativados. A única exceção é a anonimização.
- **RNF-09: celular e computador.** Todo o sistema é responsivo: qualquer tela funciona no celular.
  - As telas de uso diário têm um layout próprio para o celular: a agenda (um profissional por vez), a ficha e as fotos, o painel do dia e o caixa.
  - Telas pesadas, como relatórios e configurações, só se ajustam ao tamanho da tela.
  - A agenda com todas as colunas e o financeiro são pensados primeiro para o computador.
  - O link público é pensado primeiro para o celular.
  - O sistema pode ser instalado na tela inicial do celular (PWA), sem app de loja.
- **RNF-10: acessibilidade.** Contraste no nível WCAG AA, nos dois temas, e navegação completa pelo teclado. Texto comum precisa de 4,5:1; texto grande, ícones, bordas de campo e anel de foco, de 3:1. A versão final da rodada 11 corrigiu o claro: borda de campo #7D8696 (era #D0D5DD), exemplo dentro do campo #667085, âmbar e verde mais escuros em textos e gráficos, e a barra do período anterior #4F95E6 (seção 8, "Cores dos temas").
- **RNF-11: desempenho.** As telas principais (agenda do dia, painel) abrem em menos de 2 segundos numa conexão comum.
- **RNF-12: backup** diário do banco e dos arquivos, com teste de restauração.
- **RNF-13: testes automatizados.** Vitest no frontend, e Jest no backend (unitários e integração com banco real, incluindo o isolamento entre clínicas).
- **RNF-14: padrão brasileiro.** Português do Brasil, real (R$), e datas, CPF, CNPJ e telefones no formato brasileiro.
- **RNF-15: monitoramento.** Registro de erros e da saúde do sistema, consultável pelo super admin.
- **RNF-16: padrão das tabelas.**
  - Toda coluna tem título visível. A coluna que só tem botões ou links se chama "Ações". A de abrir o detalhe da linha se chama "Detalhe", e a de escolha, "Escolher".
  - Toda tabela que lista registros ordena por qualquer coluna de dado:
    - clicar no título ordena em ordem crescente, e clicar de novo inverte;
    - a coluna ativa mostra ↑ ou ↓, e as outras mostram ↕ em cinza claro;
    - número, dinheiro e data são comparados pelo valor, e texto, em ordem alfabética;
    - coluna com dois dados (ex.: "Paciente e serviço") ordena pelo primeiro;
    - vazios e linhas de total ficam sempre no fim;
    - a tabela abre na ordem de sempre, marcada na coluna correspondente.
  - Não ordenam as colunas Ações, Detalhe, Escolher e de seleção, nem estas tabelas:
    - documentos para imprimir (recibo, PDF do orçamento e do relatório);
    - tabelas que são formulário (itens do orçamento, horários de atendimento, avisos do Meu perfil);
    - tabelas de ordem fixa (DRE, mapa de calor da ocupação, comparação de planos, permissões da equipe da plataforma, antes e depois da auditoria).
  - Nenhuma tabela pode cortar conteúdo nem rolar para o lado no computador por causa do cabeçalho.
  - No celular, e onde a tabela não cabe, cada linha vira um cartão: o dado principal no topo, os outros em pares "título e valor" e as ações embaixo. O botão "Ordenar por" ordena por qualquer coluna de dado e inverte, como os títulos (decidido em 21/12/2026).
- **RNF-17: estados e janelas** (decidido em 21/12/2026).
  - Carregando: blocos cinza no formato do conteúdo. O botão que está salvando mostra um giro e "Salvando...".
  - Fechar uma janela, um painel ou uma folha com algo preenchido pergunta "Descartar o que você preencheu?", também no Voltar do navegador. Sem mudança, fecha direto.
  - Aviso curto: o de sucesso some em 6 segundos, com pausa enquanto o mouse ou o foco estão nele. O de erro fica até o OK.

---

## 6. Mapa de telas

**Públicas (sem login)**
- Site de vendas (4.21): página única, no computador e no celular, na página inicial do sistema
- Cadastro · Confirmar e-mail · Login · 2FA · Esqueci a senha · Redefinir senha · Aceitar convite
- Página da clínica e agendamento online
- Link do agendamento: confirmar, cancelar, remarcar, preencher anamnese, assinar os termos, ver os pacotes e marcar a próxima sessão, e não receber promoções
- Página do orçamento: ver, baixar o PDF e aceitar (RF-VEN-06)
- Confirmação de presença pelo CPF: confirmar, cancelar, remarcar e ver os pacotes, com "Marcar próxima sessão"
- Termo para assinar, pelo link avulso (RF-LNK-09) · Pesquisa de satisfação (RF-LNK-10)
- Termos de uso · Política de privacidade

**Comuns a todos os usuários logados**
- Escolha de clínica · Meu perfil (dados, senha, 2FA, sessões, tema, avisos; o grupo Atendimento, com o perfil profissional, a grade e a agenda no calendário do celular, só para quem atende) · Notificações (sino e lista de avisos)
- Modo paciente, em tela cheia (RF-ATD-16) · "Os termos mudaram" (RN-PLT-16) · "A clínica exige o 2FA" (RF-ACE-13)
- Botão de tema (sol e lua) na barra do topo, ao lado do sino (RF-ACE-12)
- Tour de boas-vindas (uma versão por perfil) e lista de primeiros passos
- Suporte: menu "Ajuda e suporte", central de ajuda e artigo, meus chamados, abrir chamado e conversa do chamado (📱)
- Clínica bloqueada (depois do login, com o botão para abrir chamado, RN-ADM-02)

**Dono**
- **Início:** passo a passo inicial e painel do dia, com as metas.
- **Agenda e pacientes:**
  - agenda e filas (confirmações, solicitações online, faltas e pós-atendimento);
  - pacientes: lista, cadastro, página do paciente e cadastros incompletos.
- **Atendimento:** tela de atendimento (ficha, evoluções, fotos e termos), montagem do antes e depois para divulgação, declaração de comparecimento e orientações em PDF.
- **Vendas:** orçamentos e funil, pacotes, vales-presente e dinheiro parado.
- **Financeiro e operação:**
  - financeiro: cobranças, valores a receber, caixa, contas a pagar e fluxo de caixa;
  - comissões, estoque e relatórios (com origem e satisfação).
- **Configurações:** clínica, horários e feriados, serviços, profissionais, modelos de ficha e termos, link público, formas de pagamento e taxas, comissões, mensagens de WhatsApp, faltas e metas.
- **Administração:** usuários (com a exigência do 2FA), auditoria, "Meu plano" (com "Indique uma clínica") e chamados de suporte da equipe.
- **Menu:** Configurações e Administração abrem, no próprio menu lateral, a lista das suas áreas, sem trocar de tela. Numa tela dessas áreas, a lista já vem aberta, com a área atual marcada. Com o menu recolhido, o ícone abre a lista flutuante ao lado. No celular, as duas ficam em "Mais" e abrem a lista das áreas na própria folha (21/12/2026).

**Recepção**
- Painel do dia · Agenda · Filas (confirmações, solicitações online, faltas e pós-atendimento)
- Pacientes (sem a ficha)
- Cobrança e caixa · Venda de pacotes e de vales-presente
- Orçamentos (acompanhamento) e listas de contato

**Profissional**
- Painel (minha agenda do dia e o pós-atendimento das minhas pacientes) · Minha agenda
- Pacientes (consulta) · Tela de atendimento e ficha
- Meus números (com a meta e a satisfação) e comissões
- Meu perfil, com o perfil profissional e a grade de horários

**Super admin**
- Visão geral (números) · Clínicas (lista, detalhe e nova clínica) · Clínicas em risco · Faturas · Planos e preços · Cupons · Indicações
- Acesso de suporte (com "ver como") · Clínica de demonstração (com troca de papel)
- Avisos · Manutenção · Saúde do sistema · Auditoria da plataforma · Equipe da plataforma · Documentos
- Chamados (fila, atendimento do chamado e indicadores) · Central de ajuda (artigos e edição do artigo) · Modelos de resposta · Horário e prazos
- **Menu:** área própria, sem seletor de clínica, com o menu lateral recolhível e os grupos que abrem no próprio menu, como o da dona: Visão geral · Clínicas · Clínicas em risco · Financeiro (Faturas, Planos e preços, Cupons, Indicações) · Suporte (Chamados, Central de ajuda, Modelos de resposta, Horário e prazos) · Plataforma (Avisos, Manutenção, Saúde do sistema, Auditoria, Equipe, Documentos) · Clínica de demonstração. No celular, a barra de baixo do super admin tem Visão geral, Clínicas, Financeiro, Suporte e Mais (com o resto), e a do atendente, os 5 itens dele (escolha do usuário em 21/12/2026).

**Atendente**
- Chamados (tela inicial) · Clínicas (sem valores nem faturas) · Clínicas em risco (sem valores) · Acesso de suporte · Central de ajuda (só leitura) · Modelos de resposta

### Rodadas do mockup

O mockup navegável fica no canvas "Mockups da DaskClinic" (https://claude.ai/artifact/GBdRgLHnXcXFyfiuBbEA6t), com uma página por rodada. A cor e a identidade visual já foram escolhidas (seção 8).

- Cada tela é desenhada na visão do **Dono**, que é a mais completa.
- Onde o conteúdo muda por perfil, as variações de **Recepção** e **Profissional** ficam lado a lado.
- As telas marcadas com 📱 também têm a versão de celular (RNF-09).
- **Cada rodada tem 2 versões do mockup navegável, A e B**, para o usuário escolher qual será a final.
  - As duas seguem a identidade visual escolhida e cobrem as mesmas telas, mas com organização e soluções diferentes.
  - Ficam lado a lado na página da rodada, e as duas são clicáveis.
  - Depois da escolha, a versão escolhida é marcada como final e é a que vale para a implementação. A outra fica no canvas só como registro.
  - A escolha fica marcada em dois lugares: na coluna "Versão escolhida" da tabela abaixo (☑ A ou ☑ B) e, no canvas, com o selo "Escolhida" na versão final.
- Cada rodada é validada antes da seguinte, e o que for decidido no mockup volta para este documento.

| Rodada | Perfis | Telas | Versão escolhida |
|---|---|---|---|
| **1. Agenda e atendimento** | D, R, P | **Moldura do sistema:** menu de cada perfil (📱), barra do topo com seletor de clínica e sino, lista de avisos de cada perfil (📱). **Agenda:** dia (📱), semana, novo agendamento (📱), detalhe do agendamento (📱), bloqueios de horário, filas da recepção (confirmações, solicitações online, faltas do fim do dia). **Atendimento:** tela de atendimento e ficha (📱), finalizar atendimento | ☑ Por tela (ver "Escolhas da versão final") |
| **2. Pacientes** | D, R, P | Lista e busca, cadastro rápido e completo, menor com responsável, página do paciente nas três visões, cadastros incompletos, exportar e anonimizar (LGPD), importar planilha, juntar duplicados | ☑ Por tela (ver "Escolhas da versão final") |
| **3. Link público** (só 📱) | Paciente | Página da clínica com a apresentação, agendamento passo a passo com a política de cancelamento, confirmação com as instruções, link do agendamento (confirmar, cancelar, remarcar, anamnese), confirmação pelo CPF, agenda indisponível | ☑ Por tela (ver "Escolhas da versão final") |
| **4. Financeiro e estoque** | D, R, P | Cobrança e recebimento, valores a receber, estorno, caixa (📱), recibo, contas a pagar, fluxo de caixa, comissões, estoque | ☑ Por tela (ver "Escolhas da versão final") |
| **5. Vendas** | D, R, P, Paciente | Criar orçamento a partir da avaliação, lista e funil, detalhe do orçamento, página pública do orçamento (📱), pacotes (modelos, venda, saldo de sessões), dinheiro parado | ☑ Por tela (ver "Escolhas da versão final") |
| **6. Painéis e relatórios** | D, R, P | Tela inicial de cada perfil (📱), com o cartão de primeiros passos, relatórios e "meus números" | ☑ Por tela (ver "Escolhas da versão final") |
| **7. Entrada e conta** | Todos | Cadastro, confirmar e-mail, login, 2FA, esqueci e redefinir a senha, aceitar convite, troca obrigatória da senha, escolha de clínica (com os avisos não lidos de cada uma), passo a passo inicial, tour de boas-vindas nas três versões, meu perfil (dados, senha, 2FA, sessões, tema, preferências de avisos e push; no profissional, também o perfil profissional e a grade), avisos de assinatura | ☑ Por tela (ver "Escolhas da versão final") |
| **8. Gestão da clínica** | D | **Configurações:** dados da clínica, horários e feriados, serviços (lista, criar, editar, inativar), profissionais, modelos de ficha e termos, link público (regras, apresentação e textos), pagamentos e taxas, comissões, mensagens de WhatsApp, parâmetros e antecedência dos avisos. **Administração:** usuários, auditoria, "Meu plano" (faturas, ciclo, dados de cobrança, prévia do custo, cancelamento), transferência de titularidade | ☑ Por tela (ver "Escolhas da versão final") |
| **9. Super admin** | SA, At | Menu, barra do topo, sino e avisos do super admin e do atendente, visão geral, clínicas (lista, detalhe, detalhe na visão do atendente, nova clínica), planos, preços e cupons, faturas, acesso de suporte com "ver como", clínica de demonstração com troca de papel, avisos, manutenção, saúde do sistema, auditoria da plataforma, equipe da plataforma | ☑ Por tela (ver "Escolhas da versão final") |
| **10. Suporte** | Todos, SA, At | **Usuário:** menu "Ajuda e suporte", central de ajuda, artigo, meus chamados, abrir chamado com artigos sugeridos, conversa (📱), clínica bloqueada. **Dono:** chamados da equipe. **Super admin e atendente:** fila, atendimento do chamado com nota interna, indicadores, artigos e edição do artigo, modelos de resposta, horário e prazos | ☑ Por tela (ver "Escolhas da versão final") |
| **11. Tema escuro** | Todos, SA | Quadro de conferência do tema escuro, com cópias escuras das telas escolhidas e o botão de tema na barra do topo. **Clínica:** agenda do dia, atendimento e ficha, página do paciente, caixa, fluxo de caixa, funil, início da dona, da recepção e da profissional, relatório de faturamento, Meu perfil (seção Tema), serviço e usuários. **Celular:** agenda, início da dona e caixa. **Plataforma:** visão geral e fila de chamados. **Comuns:** conversa do chamado e login. **Quadros extras:** estados (menu aberto e recolhido, lista do avatar, sino, diálogo, aviso, campo com erro, tela vazia, menu de ajuda) e paleta (cada cor no claro e no escuro, com o contraste medido) | ☑ B (ver "Escolhas da versão final") |
| **Central de avisos** | Todos, SA, At | Página aberta pelo "Ver todos os avisos" do sino, uma por papel: dona, recepção, profissional, super admin e atendente (RF-NOT-02) | ☑ Versão única, sem A e B (ver "Passada de consistência") |
| **Site de vendas** | Público | Página única do site (4.21), no computador e no celular: abertura com o teste grátis, funcionalidades, o diferencial, perfis de usuário, preços nos três ciclos com o simulador, segurança e LGPD, perguntas frequentes | ☑ B, com ajustes (ver "Site de vendas · escolha") |
| **Melhorias** (15/12/2026) | Todos, SA, At, Paciente | **Atendimento:** copiar da sessão anterior (📱), alerta de contraindicação, termo pendente e "Assinar depois", montar o antes e depois para divulgação, modo paciente no tablet (termo, ficha de saúde e devolver o aparelho), declaração de comparecimento e orientações em PDF. **Agenda:** novo agendamento com os próximos horários livres (📱), o CPF pedido pelo termo e "Ela não informou agora", o aviso de saúde e a etiqueta "Faltosa", falta com taxa, fila de pós-atendimento (📱). **Pacientes:** origem no cadastro rápido, "Não quer receber promoções", termos pendentes na página do paciente. **Link (📱):** termos para assinar e termo avulso, pesquisa de satisfação, pacotes na confirmação pelo CPF e no link do agendamento. **Vendas e relatórios:** vale-presente (vender, lista, o vale em imagem e PDF, cobrança com vale), metas no Início da dona e em Meus números, relatórios de origem e de satisfação. **Configurações e conta:** serviço (contraindicações, termo obrigatório e pós-atendimento), faltas, metas, mensagens, link do Google, exigir 2FA e a tela "A clínica exige o 2FA", agenda no calendário no Meu perfil, aceite dos termos no cadastro e no convite, "Os termos mudaram", "Indique uma clínica" em Meu plano. **Plataforma:** documentos, clínicas em risco e indicações | ✓ Escolhida em 16/12/2026: B em todas as telas com A e B, menos o celular do pós-atendimento (A); as 19 de versão única aprovadas, com 3 ajustes. Ver "Escolhas da rodada de melhorias". **Versão final montada e publicada em 16/12/2026:** as 19 telas novas estão na fileira "Melhorias" da página "Versão final", e as mudanças, nas telas vf- que já existiam. Publicada em 15/12/2026, nas páginas "Melhorias 1" a "Melhorias 9" do canvas. |

D = Dono · R = Recepção · P = Profissional · SA = Super admin · At = Atendente · 📱 = também na versão de celular

### Escolhas da versão final

Escolhas feitas pelo usuário em 08/12/2026, tela por tela, com os ajustes pedidos. No canvas, cada tela escolhida tem "Escolhida" no nome, e é ela que vale para a implementação.

**Valem para todas as telas internas (rodadas 1, 2 e 4):**
- **Menu lateral recolhível.** Ele mostra os ícones e os nomes, como na versão A, e tem um botão para recolher e ficar só com os ícones, como na versão B. O sistema lembra a escolha de cada pessoa.
- As telas de celular que ficaram sem escolha seguem a versão B: agenda e atendimento (rodada 1), caixa e recibo (rodada 4).

**Rodada 1 · Agenda e atendimento**

| Tela | Versão | Ajustes |
|---|---|---|
| Agenda do dia (dono) | B | — |
| Agenda da profissional | A | — |
| Agenda da semana | A | — |
| Filas da recepção | B | Com os filtros "Dia" e "Profissional" da A |
| Atendimento e ficha | B | Com as abas da A: Anamnese, Avaliação, Plano sugerido, Evolução, Medidas e Fotos |
| Finalizar atendimento | B | — |
| Celular: agenda e atendimento | B | — |
| Menus e avisos dos perfis | A | Com o menu recolhível |

**Rodada 2 · Pacientes**

| Tela | Versão | Ajustes |
|---|---|---|
| Lista e busca | A | Com um modo de visão igual ao da B, com a lista e a prévia lado a lado |
| Novo paciente | B | — |
| Paciente: visões da dona, da recepção e da profissional | A | — |
| Cadastros incompletos | A | — |
| Exportar, desativar e anonimizar | B | — |
| Importar planilha | B | — |
| Juntar duplicados | B | — |

**Rodada 3 · Link público**

| Tela | Versão | Ajustes |
|---|---|---|
| Página da clínica, agendamento, confirmação, ficha de saúde e confirmar pelo CPF | A | Para a paciente, "anamnese" vira "ficha de saúde" em todo o link. Dentro do sistema, a equipe continua vendo "anamnese" |
| Link do agendamento | A | O botão passa a ser "Preencher a ficha de saúde". "Para a avaliação facial, venha sem maquiagem" sai de "Antes da consulta" e vai para a aba "Da avaliação facial" |
| Agenda indisponível | B | — |

**Rodada 4 · Financeiro e estoque**

| Tela | Versão | Ajustes |
|---|---|---|
| Cobrar e receber | B | Com a opção de ver em tabela (grade), como na A |
| Valores a receber | B | Com a opção de ver em tabela, como na A |
| Estorno | B | Com a opção de ver em tabela, como na A |
| Caixa do dia, no computador e no celular | B | — |
| Recibo | B | — |
| Contas a pagar e a receber | B | Na conta nova, escolher se é a pagar ou a receber; opção de ver em tabela, como na A |
| Fluxo de caixa e resultado | B | Com a escolha de outros meses e os meses fechados, como na A |
| Comissões (dona) | B | Com o extrato da A: clicar na profissional abre cada atendimento com o valor pago, a base, a regra e a comissão, mais estornos e pagamentos |
| Comissões (profissional) | B | — |
| Estoque | B | Validade próxima e vencimento em destaque, com uma cor diferente |

**Rodada 5 · Vendas**

| Tela | Versão | Ajustes |
|---|---|---|
| Novo orçamento | A | Quantidade de sessões ajustável nos itens avulsos (RF-VEN-01). A "Prévia do total" usa o desenho do cartão da B |
| Orçamentos (dona) | B | — |
| Funil da avaliação | B | Com os cartões da A: Avaliações, Orçamentos, Aprovados, Avaliação → aprovado, Orçamento → aprovado e Valor aprovado |
| Detalhe e aprovação do orçamento | B | — |
| Página do orçamento (celular, paciente) | A | — |
| Orçamentos (recepção) | B | Com os cartões da A: Abertos, Para contatar hoje e Vencem nos próximos 10 dias |
| Orçamentos (profissional) | B | Com os cartões da A: Avaliações, Orçamentos, Aprovados, Avaliação → aprovado e Valor aprovado |
| Modelos de pacote | B | — |
| Vender pacote | B | — |
| Saldo e cancelamento de pacote | B | Com a opção de ver em tabela, como na A |
| Dinheiro parado (dona) | B | Com a opção de ver em tabela, como na A |
| Listas de contato (recepção) | B | Com a opção de ver em tabela, como na A |
| Orçamento (PDF) | A | O total a pagar com a mesma cor da B |

**Rodada 6 · Painéis e relatórios**

| Tela | Versão | Ajustes |
|---|---|---|
| Início (dona) | B | Com os 6 cartões da A no topo: atendimentos hoje, previsto para hoje, faltas hoje, atendimentos no mês, faturamento no mês e faltas no mês. Saem os blocos "Hoje na clínica" e "Dezembro até hoje", que repetiam esses números; o recebido × previsto vai para o cartão "Previsto para hoje" |
| Início (recepção) | B | Com os 6 cartões da A no topo: horários hoje, na clínica agora, atrasados, confirmações pendentes, solicitações online e esperando cobrança. "Para agir agora" e as listas continuam |
| Início (profissional) | B | — |
| Celular: início da dona, da recepção e da profissional | B | Na dona e na recepção, os 6 cartões da A entram numa faixa que rola para o lado, logo abaixo de "Para agir agora" |
| Relatórios (entrada) | B | Com o cartão "Por profissional" da A |
| Faturamento | B | — |
| Faltas e cancelamentos | B | — |
| Pacientes novos e recorrentes | B | — |
| Ocupação da agenda | B | — |
| Ticket médio e serviços | B | — |
| Meus números (profissional) | B | — |
| Faturamento (PDF) | B | — |

**Rodada 7 · Entrada e conta**

| Tela | Versão | Ajustes |
|---|---|---|
| Cadastro | A | — |
| Confirmar e-mail | B | — |
| Login | B | — |
| Login com 2FA | B | — |
| Esqueci a senha | B | — |
| Redefinir a senha | B | — |
| Aceitar convite | B | — |
| Troca obrigatória da senha (recepção) | B | — |
| Escolha de clínica | B | Com o "Último acesso" em cada clínica, como na A |
| Passo a passo inicial (dona) | B | Com os campos da A: Instagram da clínica, nome na agenda e no link público, cor na agenda e o papel Dono no convite à equipe, para quando a clínica tem mais de um dono |
| Tour de boas-vindas: dona, recepção e profissional | B | — |
| Meu perfil (dona) | A | — |
| Meu perfil (profissional) | A | — |
| Avisos de assinatura (dona) | B | Os cartões do início seguem o layout da A, que é o do início escolhido na rodada 6: Para agir agora, Sua agenda hoje, Caixa do dia, Dinheiro parado, Aniversariantes e Primeiros passos |

**Rodada 8 · Gestão da clínica**

Em todas as telas, a navegação entre as áreas fica no menu lateral (ver "Menu" no mapa de telas), e não num submenu da página. Todas as telas de configuração salvam como na B: barra fixa de "alterações não salvas" e o diálogo "Antes de salvar, veja o que muda".

| Tela | Versão | Ajustes |
|---|---|---|
| Dados da clínica | A | Campos no layout da B. No topo, a faixa "Para revisar agora" da B, sem os cartões das áreas |
| Horários e feriados | B | Cartões um embaixo do outro, como na A |
| Serviços | B | Botão para alternar entre os cartões e a tabela da A; o sistema lembra a escolha |
| Serviço (criar e editar) | B | Cartões um embaixo do outro, como na A |
| Profissionais | B | — |
| Profissional | B | Cartões um embaixo do outro, como na A |
| Modelos de ficha e termos | B | — |
| Link público | B | Cartões um embaixo do outro, como na A |
| Pagamentos e taxas | B | Cartões um embaixo do outro, como na A |
| Comissões | B | — |
| Mensagens de WhatsApp | B | Com a prévia do WhatsApp da A |
| Parâmetros e avisos | B | Cartões um embaixo do outro, como na A |
| Usuários | B | Botão para alternar entre os cartões e a tabela da A |
| Auditoria | B | Botão para alternar entre os cartões e a tabela da A |
| Meu plano | B | Cartões um embaixo do outro, como na A |
| Transferência de titularidade | B | — |

**Rodada 9 · Super admin**

Todas as telas ficaram com a B. Depois da escolha, o Cadastro (rodada 7) ganhou o campo "Tenho um cupom" e o Meu plano (rodada 8) ganhou "Aplicar cupom" (RF-PLT-01 e 05).

| Tela | Versão | Ajustes |
|---|---|---|
| Menus da plataforma | B | Na lista do avatar, "Super admin · equipe da DaskClinic", como na A (e "Atendente · equipe da DaskClinic") |
| Visão geral | B | "Para agir agora" em grade, como na A |
| Clínicas | B | — |
| Clínica (detalhe) | B | Abas Resumo, Equipe, Assinatura e faturas, Suporte e Histórico, com os cartões um embaixo do outro, como na A |
| Clínica · visão do atendente | B | Abas Resumo, Equipe, Chamados e acessos e Histórico, com os cartões um embaixo do outro, como na A |
| Nova clínica | B | Prévia do e-mail da A |
| Faturas | B | Cartões da A: Vencem em dezembro, Pagas, Abertas, Vencidas e Comprovantes para conferir |
| Planos e preços | B | Cartão "Prévia em Meu plano" da A |
| Cupons | B | Cartões da A: Cupons ativos, Usos no total, Descontos por clínica e Regra |
| Acesso de suporte · entrar | B | No passo "Ver como quem?", opção de ver em lista, como na A; cartão "Aviso que vai no sino" da A |
| Acesso de suporte · vendo como | B | — |
| Clínica de demonstração | B | — |
| Demonstração · por dentro | B | — |
| Avisos | B | — |
| Manutenção | B | — |
| Saúde do sistema | B | Cartões da A: Serviços, Disponibilidade em 30 dias, Erros abertos e Alertas abertos |
| Auditoria da plataforma | B | — |
| Equipe da plataforma | B | — |

**Rodada 10 · Suporte**

Todas as telas ficaram com a B. Na versão final, as telas já escolhidas das clínicas ganharam o menu "Ajuda e suporte" e o item "Chamados da equipe". As telas da plataforma ganharam o grupo Suporte do menu e os avisos de chamado no sino.

| Tela | Versão | Ajustes |
|---|---|---|
| Menus de ajuda e suporte | B | — |
| Central de ajuda | B | — |
| Artigo | B | — |
| Meus chamados | B | — |
| Abrir chamado | B | Com o cartão "Prazo da primeira resposta" da A |
| Conversa do chamado | B | — |
| Conversa no celular | B | — |
| Chamados da equipe | B | — |
| Clínica bloqueada | B | — |
| Fila de chamados | B | A visão em tabela é a da A |
| Atendimento do chamado | B | — |
| Indicadores do suporte | B | Com o cartão "Encerrados pela equipe" da A |
| Artigos da central | B | — |
| Editar artigo | B | — |
| Modelos de resposta | B | Com a opção de excluir um modelo, além de editar e duplicar |
| Horário e prazos | B | — |

**Rodada 11 · Tema escuro**

Todas as telas ficaram com a B, "Camadas de luz": superfícies em degraus, quase sem bordas, e o ciano no que está ativo. O usuário pediu para corrigir também o tema claro.

Na versão final:
- **Botão de lua nas telas claras escolhidas:** fica à esquerda do sino, também na plataforma e no celular. Nas telas que têm cópia escura, leva a ela; nas outras, mostra a dica "No protótipo, a versão escura está nas telas da página Rodada 11". Ficam sem o botão as telas antes do login, o link público, a página pública do orçamento, os documentos e os quadros de menus.
  - Na tela de atendimento, que não tem sino, o botão fica junto aos botões da direita. Também está em Finalizar atendimento, nas Filas da recepção e no Passo a passo.
- **Contraste do claro corrigido nas 129 telas escolhidas** (RNF-10):
  - borda de campo #7D8696 (era #D0D5DD, 1,47:1), e a busca da barra do topo ganhou contorno;
  - exemplo dentro do campo #667085 e ícones apagados #667085 (era #98A2B3);
  - âmbar #B54708 em textos e #DC6803 em ícones e gráficos (era #F79009); verde #067647 em textos e #079455 em ícones e gráficos (era #12B76A); verde cheio #15803D (era #16A34A);
  - barra do período anterior #4F95E6 (era #84B9F3); a escala do mapa de ocupação não mudou;
  - "Clinic" do logo em #1565C0 nas telas de fundo cinza; os atendimentos já passados no início da profissional sem transparência; o ✓ da cor do serviço maior e escuro sobre o laranja.
- **Agenda escura corrigida:** o bloco voltou a ter a cor da profissional, num tom escuro, como no claro. As versões A e B tinham pintado o bloco pela situação ou deixado neutro, por erro na orientação.
- **Meu perfil:** o texto do tema diz que a escolha vale em todos os aparelhos e em todas as clínicas da pessoa. Saiu o aviso "No protótipo, as telas continuam claras".

Decisões dos agentes aprovadas junto: o texto de erro do escuro em #FF8A80 (o #FF5252 fica nos preenchimentos), Finalizado como a única etiqueta clara da agenda escura, e a prévia do WhatsApp sempre clara, com a legenda "a paciente vê sempre assim".

| Tela | Versão | Ajustes |
|---|---|---|
| Agenda do dia | B | Bloco na cor da profissional, em tom escuro |
| Atendimento | B | — |
| Página do paciente | B | — |
| Caixa | B | — |
| Fluxo de caixa | B | — |
| Funil | B | — |
| Início da dona | B | — |
| Início da recepção | B | — |
| Início da profissional | B | — |
| Relatório de faturamento | B | — |
| Meu perfil (seção Tema) | B | Texto do tema: "em todos os aparelhos e em todas as suas clínicas" |
| Serviço | B | — |
| Usuários | B | — |
| Agenda no celular | B | Bloco na cor da profissional, em tom escuro |
| Início da dona no celular | B | — |
| Caixa no celular | B | — |
| Visão geral da plataforma | B | — |
| Fila de chamados | B | — |
| Conversa do chamado | B | — |
| Login | B | — |
| Quadro de estados | B | — |
| Quadro da paleta | B | Bloco das profissionais, coluna do claro com os valores corrigidos e o bloqueio como única listra |

**Passada de consistência e central de avisos**

Depois da rodada 11, os dados fictícios das telas escolhidas (claras e escuras) foram conferidos e acertados. Agora todas contam a mesma história, a de um único dia na Clínica Modelo: terça, 08/12/2026, às 09:20. Isso vale para preços, durações, comissões, totais, datas e dias da semana, pacientes, orçamentos, pacotes, chamados e avisos do sino.

A conferência achou 92 divergências. O usuário decidiu as 42 que tinham mais de uma saída, e três delas viraram regra:
- **RN-PCT-07:** o pacote entra no faturamento na venda, e as sessões contam como atendimentos sem valor;
- **RF-CFG-13:** o pacote com a próxima sessão marcada não conta como parado;
- **RF-NOT-02:** o "Ver todos os avisos" abre a central de avisos.

Outros acertos nos dados de exemplo, que servem de base para os dados de demonstração:
- **Catálogo:**
  - entram o Skinbooster (Beatriz, R$ 650) e o Tratamento de acne (Dra. Ana, 6 sessões por R$ 900);
  - o bioestimulador fica em R$ 950 avulso e R$ 2.700 o pacote de 3;
  - a avaliação corporal fica gratuita;
  - a limpeza de pele fica com 60 min mais 15 de preparo, com qualquer profissional;
  - a limpeza de pele não é serviço da Dra. Ana.
- **Fluxo de caixa:** as entradas são pelo valor líquido, como já dizia a RN-FIN-09.
- **Sino:** cada papel vê os mesmos avisos em todas as telas, com 5 não lidos para a dona, 4 para a recepção e 3 para a profissional.
- **Suporte:** os chamados foram renumerados pela data de abertura.
- **Plataforma:**
  - a Clínica Modelo é cliente desde 09/03/2026;
  - as clínicas atuais passam à Tabela 3 em 01/04/2027, e o cupom BEMVINDA30 vale de janeiro a março.

**Central de avisos:** versão única, desenhada a partir da central de notificações do DaskFinances, no estilo das telas escolhidas.
- Abas Todos, Não lidos, Lidos e Adiados.
- Filtros por tipo, busca e período.
- Seleção em lote.
- Em cada aviso: marcar como lido ou não lido, adiar, remover com "Desfazer" e abrir o que ele trata.
- Os avisos de segurança, de acesso do suporte e de assinatura são fixos, com um cadeado e uma nota acima da lista.
- O sino da própria página acompanha as ações.
- Todos os "Ver todos os avisos" das telas escolhidas levam à central do papel.

| Tela | Papel | Ajustes |
|---|---|---|
| Central de avisos | Dona | Tipos: agenda, pacientes, dinheiro, vendas, estoque, equipe, assinatura, suporte e segurança |
| Central de avisos | Recepção | — |
| Central de avisos | Profissional | — |
| Central de avisos | Super admin | Tipos: chamados, clínicas, faturas e saúde do sistema |
| Central de avisos | Atendente | Tipos: chamados novos, prazos e respostas |

**Versão final navegável (14/12/2026).** A página "Versão final" do canvas tem o mapa de navegação e cópias das 156 telas escolhidas (prefixo `vf-`), ligadas só entre si. As páginas das rodadas ficam como registro. Daqui em diante, os ajustes são feitos nas cópias da versão final.

**Revisão da versão final (14/12/2026).** Ajustes pedidos pelo usuário depois de navegar. As decisões de regra estão na RN-ACE-16, no RF-ADM-01, no RF-ADM-13, no RF-LNK-04 e na linha de segurança da 4.17.

| # | Tela | Ajuste |
|---|---|---|
| 1 | Administração › Usuários (dona) | Botão "Editar dados" em cada pessoa: nome, celular e e-mail de acesso, com a senha (RN-ACE-16). Também na cópia escura |
| 1 | Plataforma › Clínica, aba Equipe | "Trocar e-mail de acesso", só no suporte, com senha e motivo (RN-ACE-16) |
| 2 e 3 | Início da recepção | Cartões um embaixo do outro: Agenda de hoje na largura toda, sem rolagem para o lado na visão em tabela; Caixa do dia ao lado de Filas; Listas de contato ao lado de Aniversariantes. Também na cópia escura e no tour da recepção |
| 4 | Início da profissional | Cartões um embaixo do outro: Minha agenda de hoje na largura toda; Meus números ao lado de Meus orçamentos em aberto. Também na cópia escura |
| 5 | Plataforma › Equipe | Botão "Editar dados" em cada pessoa: nome e e-mail, com a senha (RF-ADM-13) |
| 6 | Plataforma › Visão geral | "Para agir agora" com altura fixa e rolagem vertical. Também na cópia escura |
| 7 | Novo paciente | Saiu o texto "(opcional para menor de idade)" do celular. A regra não mudou: o celular da própria paciente menor continua opcional (RN-PAC-07) |
| 8 | Paciente (visão da recepção) | Cartão "Dados do cadastro" com Editar, como na visão da dona. A matriz já permitia |
| 9 | Confirmar presença pelo CPF | Em cada horário: confirmar, cancelar e remarcar (RF-LNK-04) |
| 10 | Estoque › Registrar entrada | "Quantidade (frascos)" numa linha só; o exemplo do lote em minúsculas |
| 11 | Vender pacote | "Frequência" numa linha só |
| 12 | Meu perfil (recepção) | Tela nova, com a Fernanda: igual à da dona, sem o grupo Atendimento e com os avisos da recepção. O avatar e o nome no menu das telas da recepção levam a ela |
| 13 | Configurações › Serviços | Categorias no topo e Como funciona no fim, nas duas visões; a lista ocupa a largura toda |

**2ª revisão da versão final (14/12/2026).** As regras estão na RN-PAC-09, no RF-PAC-06, no RF-AUD-01 e no RNF-16.

| # | Tela | Ajuste |
|---|---|---|
| 1 | Todas as tabelas | A coluna de botões tem o título visível "Ações". Antes, em 34 colunas, o título era só para leitor de tela ou dizia "Ação", "Abrir" ou "WhatsApp". A de expandir virou "Detalhe", a de escolha, "Escolher", e a 1ª da DRE, "Conta" (RNF-16) |
| 2 | Paciente (recepção e dona) e Cadastros incompletos | "Editar" abre o modal "Editar cadastro" na própria página, já preenchido, em vez do Novo paciente vazio (RN-PAC-09). Também na cópia escura |
| 3 | Todas as telas com tabela | Ordenação em todas as colunas de dado das tabelas de lista, no mesmo padrão. Ficam de fora os documentos, os formulários e as tabelas de ordem fixa (RNF-16) |

**Preços reais na versão final (15/12/2026).** Depois de decidida a P-01 (RN-PLT-01 e RF-PLT-15), as 51 cópias vf- que mostravam preços passaram a usar os valores reais. Os preços já não aparecem como "valores de exemplo"; só a cota de fotos continua como exemplo. A cota foi decidida depois, no mesmo dia (bloco "Espaço para fotos na versão final", logo abaixo).
- **Tabela 2, em vigor no mockup:** são os preços decididos. R$ 79,90 de base e R$ 22,90 por profissional a mais. Desconto de 10% no semestral e 25% no anual, só no valor base.
- **Tabelas 1 e 3:** continuam fictícias, para mostrar o histórico e a mudança agendada (RN-PLT-12).
  - Tabela 1: R$ 69,90 + R$ 19,90.
  - Tabela 3: R$ 89,90 + R$ 24,90, para as clínicas novas a partir de 01/01/2027 e para as atuais a partir de 01/04/2027.
- **Clínica Modelo** (3 pessoas com agenda): fatura mensal de R$ 125,70. Pagou R$ 109,70 em setembro, ainda na Tabela 1. Com o BEMVINDA30, paga R$ 87,99 de janeiro a março. Ativar a Marina leva a fatura de janeiro a R$ 171,50.
- **Ciclos da Clínica Modelo:** semestral de R$ 706,26 e anual de R$ 1.268,70.
- **Atualizado pelas vagas no mesmo dia:** a Clínica Modelo passou a 4 vagas, R$ 148,60 por mês, e a receita recorrente a R$ 13.946,87. Os números que valem estão no bloco "Vagas na versão final", logo abaixo.
- **Outros dados da plataforma:**
  - 6 faturas vencidas, que somam R$ 731,30;
  - receita recorrente de dezembro de R$ 13.923,97, 4,8% acima de novembro (R$ 13.285,96);
  - o Instituto Aurora tem desconto de cliente fundador de R$ 10,00 por mês;
  - o cupom CONGRESSO2026 dá R$ 15,00 por mês;
  - a Studio Lumi passa a pagar R$ 87,38 com o desconto de parceria.
- As páginas das rodadas continuam com os preços antigos, como registro.

**Espaço para fotos na versão final (15/12/2026).** Decidida a P-02 (RN-PLT-15), 6 cópias vf- foram ajustadas (versão do canvas 1797356426-8cd6):
- **Detalhe da clínica (super admin e atendente):** "Espaço para fotos" com 3,2 de 5 GB (64%), calculado pelas vagas. O super admin ganhou a ação "Dar espaço extra", com motivo, e a prévia de "Mudar vagas" mostra o espaço novo.
- **Planos e preços:** os campos "GB com a 1ª vaga" (2) e "GB por vaga a mais" (1), com exemplos. O adicional de espaço aparece em blocos, ainda não disponível.
- **Meu plano:** a barra "Espaço para fotos", e a prévia de "Mudar quantidade" mostra o espaço novo.
- **Preferências de avisos (Meu perfil, claro e escuro):** a linha fixa "Espaço para fotos em 80%, 95% e 100% da cota".

**Sobras corrigidas na versão final (15/12/2026).** As 4 sobras da passada de consistência foram corrigidas em 12 cópias vf- (versão do canvas 1797358523-e8f0), com as opções escolhidas pelo usuário:
- **Pacotes (saldo e modelos):**
  - a drenagem da Juliana Prado entrou no saldo: 5 de 10 sessões, sem validade, "R$ 375,00 em aberto" (2ª parcela vencida em 10/11) e a sessão 6 marcada para 09/12, por isso não conta como parada;
  - o bioestimulador do ORC-0142 ainda não é pacote, porque só nasce quando a clínica confirma o aceite. Saiu dos modelos (5 para 4);
  - o saldo mostra "17 em andamento · R$ 18.215,00 em sessões a realizar · 3 parados", e os modelos somam 17 (79 sessões a fazer). Em 18/12/2026, com os 6 pacotes trazidos em 03/12, passou a "23 em andamento · R$ 21.870,00 · 3 parados", e o cartão dos modelos, a 23 pacotes e 98 sessões (ver "Escolhas das telas novas").
- **Avaliações sem proposta (Orçamentos e funil, claro e escuro):** são 5, como nos números de dezembro (12 avaliações e 7 orçamentos):
  - com a Dra. Ana, Natália Pires (02/12), Daniela Freitas (07/12) e Mariana Alves (hoje, volta em 14/12);
  - com a Carla, Isadora Lacerda (03/12, avaliação corporal), paciente nova;
  - com a Beatriz, Elaine Prado (04/12).
- **Agenda da semana:**
  - os horários de ontem sem chegada marcada (Natália Pires, Larissa Nogueira e Renata Dias) ganharam o marcador "Sem chegada", que leva às Filas. A situação deles não muda, e a falta continua sendo registrada pela recepção (RF-AGE-08);
  - o seletor ganhou o chip "Marina Torres · desativada". A visão dela mostra os 2 horários da semana como "Para remarcar" (Camila Reis 09/12 e Priscila Antunes 11/12), com "mais 1 na próxima" (Paula Nunes, 14/12) e a faixa "Remarcar nas Filas".
- **Marina Torres e vagas:**
  - a Clínica Modelo pagou 4 vagas enquanto ela estava ativa: setembro R$ 129,60, outubro e novembro R$ 148,60;
  - em 01/12, às 17:32, logo depois de desativá-la, a Ana diminuiu para 3 vagas. Isso valeu no ciclo seguinte (RN-PLT-10), e a fatura de dezembro saiu com 3 vagas, R$ 125,70, sem mudança;
  - mudaram Meu plano (histórico de faturas com as vagas), o detalhe da clínica do super admin e da atendente (faturas e histórico), a Auditoria da clínica (evento "Vagas diminuídas de 4 para 3") e a visão geral da plataforma, claro e escuro: o MRR de novembro passou a R$ 13.308,86, e dezembro (R$ 13.946,87) fica +4,8%.

**Vagas na versão final, feito em 15/12/2026** (versão do canvas 1797345622-8201). Estas telas mudaram para a quantidade de vagas (RF-PLT-18 e RN-PLT-14):
- **Cadastro:** a quantidade de vagas, com o preço dos três ciclos.
- **Passo a passo:** o "Você também atende?" avisa que quem atende ocupa uma vaga.
- **Meu plano:** "4 de 4 vagas em uso, 1 convite pendente", o botão "Mudar quantidade" e a prévia do custo.
- **Meu plano e Avisos de assinatura, no teste e em somente leitura:**
  - a 1ª fatura aberta desde o início do teste;
  - o "Diminuir vagas" que pergunta quem perde a agenda;
  - a clínica liberada enquanto o comprovante é conferido.
- **Usuários e Profissionais:** o aviso de falta de vaga e o "Aumentar para N vagas", também na cópia escura.
- **Telas do super admin:**
  - detalhe da clínica, com o "Mudar a quantidade de vagas";
  - nova clínica, com a quantidade de vagas;
  - lista de clínicas, com a coluna de vagas.
- **Auditoria da plataforma e sino do titular:** o aviso de vagas mudadas pelo suporte.
- **Dados da Clínica Modelo:**
  - tem 4 vagas desde 08/12, quando convidou a Marina Castro: a Ana, que atende, a Carla, a Beatriz e o convite da Marina;
  - a fatura de dezembro continua R$ 125,70, porque já tinha sido gerada;
  - a de janeiro sai R$ 171,50: as 4 vagas (R$ 148,60) mais dezembro cheio da vaga nova;
  - com o BEMVINDA30, janeiro sai R$ 120,05, e fevereiro e março, R$ 104,02;
  - trocar o ciclo hoje, com 4 vagas: semestral R$ 843,66 (R$ 140,61 por mês) e anual R$ 1.543,50 (R$ 128,63 por mês). A fatura de janeiro soma R$ 22,90 de dezembro cheio da vaga nova;
  - a Clínica Modelo Jardins, em teste até 11/12, tem 2 vagas (a Ana e 1 livre) e a 1ª fatura de R$ 102,80, aberta desde o cadastro.
- **O que também mudou:**
  - Meu plano ganhou a variante da Jardins em teste e o "Diminuir vagas" em somente leitura, em 18/12;
  - os Avisos de assinatura ganharam o estado "Comprovante em conferência";
  - o MRR da plataforma passou a R$ 13.946,87 (+5,0% sobre R$ 13.285,96), e o cartão "Profissionais com agenda" virou "Vagas contratadas";
  - a lista de clínicas ganhou a coluna "Vagas" e a Clínica Nuance, que tem o exemplo de vagas mudadas pelo suporte, em 04/12, de 2 para 3, na auditoria da plataforma;
  - a tela da atendente mostra as vagas sem valores (RN-ADM-04);
  - as preferências de avisos ganharam a linha "Vagas mudadas pelo suporte (só a titular)".
- **Sobra para a próxima passada de consistência:** a Marina Torres ficou ativa até 01/12, mas as faturas de outubro a dezembro são de 3 vagas. Isso já não batia na regra antiga. Corrigida no mesmo dia (bloco "Sobras corrigidas na versão final", acima).

**Site de vendas · escolha (15/12/2026).** O usuário escolheu a **B** ("Monte sua clínica"), no computador e no celular, com estes ajustes:
- **Abertura:** título e texto de apoio da A ("Da avaliação ao caixa, a sua clínica de estética num sistema só."). A imagem passa a ser uma miniatura da tela Início da dona, e não mais o painel de dinheiro parado.
- **Chamada abaixo das funcionalidades:** sai a frase solta e entra um cartão azul-claro, com título em Sora ("Veja tudo isso com a sua agenda"), "7 dias com tudo liberado, sem cartão." e o botão do teste.
- **Perfis:** os 3 cartões ficam iguais aos da A (selo de vaga, descrição e lista de 4 itens), sem a linha "Na sua equipe".
- **"Monte sua equipe":** sai o cartão "Vagas contratadas". As vagas vêm só da equipe, e uma linha lembra que dá para aumentar depois, em Meu plano (RF-SITE-03).
- **Versão final:** o site entra como `vf-r13b-site` e `vf-r13b-cel-site`, numa fileira "Site de vendas" da página Versão final, e no mapa como ponto de partida. O logo do Cadastro e do Login leva ao site. A versão A fica como registro.

**Mockup validado (15/12/2026).** O usuário validou a versão final do mockup e autorizou usá-la na construção das telas. A referência são as cópias vf- da página "Versão final" do canvas "Mockups da DaskClinic". O ponto de partida é o `vf-mapa`, e o site de vendas está em `vf-r13b-site` e `vf-r13b-cel-site`. As páginas das rodadas ficam só como registro. Na implementação:
- **Fidelidade ao design:** cada tela segue a sua cópia vf- em layout, espaçamentos, textos, estados, cores dos temas claro e escuro (seção 8, "Cores dos temas"), fontes Sora e Roboto e versão de celular, quando houver. Qualquer diferença em relação ao mockup é combinada com o usuário antes.
- **Reutilização de componentes React:** as peças que se repetem são feitas uma vez e usadas em todas as telas, sem copiar a marcação de uma tela para outra. Exemplos: o menu lateral recolhível, a barra do topo com o sino e o botão de tema, os cartões, as tabelas no padrão da RNF-16, as janelas, as etiquetas de situação e os campos.

**Melhorias decididas (15/12/2026).** Depois da validação, o usuário escolheu 21 das 29 melhorias sugeridas e as decidiu em 5 partes de perguntas, no mesmo dia. Elas já estão nos módulos, conforme a tabela abaixo, e ainda precisam de mockup: é a rodada "Melhorias", na tabela das rodadas. Depois da escolha, as telas escolhidas entram na Versão final, e os ajustes em telas que já existem vão nas cópias vf-. Ficaram de fora: mapa facial e corporal, guia de foto, importar a agenda futura, recompensa por indicação de paciente, plano mensal da paciente, adiantamento da profissional, troca rápida de usuário com PIN e dados de exemplo no teste.

| Melhoria | Onde está |
|---|---|
| Copiar da sessão anterior | RF-ATD-13, RN-ATD-07 |
| Antes e depois para divulgação | RF-ATD-15, RN-ATD-11 |
| Alerta de contraindicação | RF-SRV-11, RN-ATD-08 |
| Termo obrigatório | RF-SRV-08, RF-ATD-14, RN-ATD-09, RN-AGE-12 |
| Termo assinado pelo link | RF-LNK-09, RN-LNK-16 |
| Modo paciente | RF-ATD-16, RN-ATD-10 |
| Declaração de comparecimento e orientações em PDF | RF-ATD-17, RN-ATD-12 |
| Próximos horários livres | RF-AGE-15, RN-AGE-13 |
| Paciente faltosa e taxa de falta | RF-CFG-16, RN-AGE-10, RN-AGE-11 |
| Agenda no calendário do celular | RF-AGE-16, RF-CFG-18, RN-AGE-14 |
| Pacotes da paciente no link | RF-LNK-11, RN-LNK-18 |
| Pesquisa de satisfação | RF-LNK-10, RN-LNK-17, RF-REL-14 |
| Fila de pós-atendimento | RF-AGE-17, RF-SRV-12, RN-AGE-15 |
| Não receber promoções | RF-PAC-14, RN-PAC-10 |
| Vale-presente | RF-FIN-12, RF-CFG-19, RN-FIN-10, RN-COM-06 |
| Metas | RF-REL-13, RF-CFG-17, RN-REL-07 |
| Relatório de origem | RF-REL-12, RN-REL-08 |
| Exigir 2FA da equipe | RF-ACE-13, RN-ACE-17 |
| Aceite dos termos | RF-PLT-19, RN-PLT-16, RF-ADM-14 |
| Indique uma clínica | RF-PLT-20, RN-PLT-17, RF-ADM-16 |
| Clínicas em risco | RF-ADM-15, RN-ADM-06 |

**Telas sem mockup, decididas em 17/12/2026.** No começo do plano de implementação, o usuário pediu para detalhar as telas que ainda não estavam no mockup. Elas foram decididas em perguntas, uma tela por vez. O mockup delas foi autorizado em 17/12/2026, também **uma tela por vez**: cada tela tem as versões A e B, o usuário escolhe e valida, e só então autoriza a próxima. Cada tela ganha uma página "Telas novas" no canvas.

| Tela | Onde está | Mockup |
|---|---|---|
| Protocolo do procedimento | RF-SRV-10, RN-SRV-05 | ✓ Escolhida e validada em 17/12/2026: B nas 4 peças, com 1 ajuste. Ver "Escolhas das telas novas" |
| Salas e equipamentos | RF-AGE-12, RF-CFG-20, RF-SRV-13, RF-PRO-06, RN-AGE-16 | ✓ Escolhida e validada em 17/12/2026: B nas 5 peças, sem ajustes. Ver "Escolhas das telas novas" |
| Lista de espera | RF-AGE-14, RF-LNK-12, RN-AGE-17 | ✓ Escolhida e validada em 17/12/2026: B nas 5 peças, sem ajustes. Ver "Escolhas das telas novas" |
| Importação de saldos de pacotes | RF-PCT-06, RN-PCT-08 | ✓ Escolhida e validada em 18/12/2026: B nas 3 peças, com 2 ajustes. Ver "Escolhas das telas novas" |
| Permissões personalizadas | RF-ACE-11, RN-ACE-06, RN-ACE-18 | ✓ Escolhida e validada em 18/12/2026: B nas 3 peças, com 1 ajuste. Ver "Escolhas das telas novas" |
| Espaço extra para fotos | RF-PLT-17, RN-PLT-15, RN-PLT-18 | ✓ Escolhida e validada em 18/12/2026: B no Meu plano e no Início (com 1 ajuste) e A no atendimento (com 1 ajuste). Ver "Escolhas das telas novas" |

O lucro por procedimento (RF-FIN-10) já tinha tela na versão final, em `vf-r4b-fluxo`.

**Escolhas das telas novas.**
- **Protocolo do procedimento (17/12/2026),** na página "Telas novas 1 · Protocolo" do canvas:
  - **Versão B** nas 4 peças:
    - a seção "Protocolo" da tela do serviço, em cartão, com "Editar protocolo" numa janela e as versões das profissionais em cartões;
    - "Protocolos" no Meu perfil, em cartões, com "Escrever a minha versão" numa janela em 2 etapas e "Comparar" numa janela;
    - o cartão do "Ver protocolo" no atendimento;
    - no celular, a folha com um passo por vez.
  - **Ajuste pedido:** no atendimento, o cartão do protocolo ficava por cima do cartão "Orientações pós-procedimento". Agora ele entra no topo da coluna da paciente, sem cobrir nada, e os cartões dela descem.
  - **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões. As que viraram regra estão na RN-SRV-05.
  - **Versão final:** as telas vf- do serviço, do Meu perfil da Carla e da Ana, do atendimento, do celular e as cópias escuras do serviço, do atendimento e do Meu perfil receberam o protocolo. Também foram atualizados:
    - a tabela de avisos do Meu perfil, com a linha nova;
    - a central de avisos da Carla, com o aviso de 05/12 já lido;
    - a auditoria da clínica, com a mudança de 02/12 no protocolo do Preenchimento labial.

    Nas vf-, o protocolo começa fechado e o Meu perfil abre na seção de antes. A Ana, que é dona e atende, ganhou a seção "Protocolos" no Meu perfil, com o atalho para o protocolo da clínica. As 4 versões A saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-protocolo`.
  - **Validada pelo usuário em 17/12/2026.**
- **Salas e equipamentos (17/12/2026),** na página "Telas novas 2 · Salas" do canvas:
  - **Versão B** nas 5 peças, sem ajustes:
    - a página nova Configurações › Salas e equipamentos, em cartões (com a opção de ver em tabela), com "Nova sala ou equipamento" numa janela em 2 etapas e "Desativar" numa janela que passa pelos agendamentos um a um;
    - o campo "Usa" no serviço, com o resumo "Usa: Sala 1 ou Sala 2" e chips, e as linhas "Sala" e "Equipamento" na barra "Como fica na agenda";
    - a sala preferida no perfil profissional, em cartões;
    - na agenda, a sala em etiqueta, o filtro "Sala" em chips e a troca de sala e a escolha da sala no novo agendamento em janelas com cartões;
    - nas Filas, o pedido "Sem sala livre" com a escolha da sala numa janela, com as 3 saídas em cartões.
  - **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões. As que viraram regra estão na RN-AGE-16. Na versão final, a sugestão de outro horário para a Rafaela ficou sáb, 12/12, 10:30, como as Filas já mostravam.
  - **Versão final:**
    - a página nova entrou como `vf-r16b-config-salas`, e o item "Salas e equipamentos" entrou no menu de Configurações de todas as telas e no mapa;
    - receberam as salas as vf- do serviço, do perfil profissional, da agenda do dia, das Filas e as cópias escuras do serviço e da agenda do dia;
    - para ficarem coerentes, também mostram a sala a agenda da Carla (com a troca de sala na própria agenda), a agenda no celular (clara e escura) e a agenda da semana. No Meu perfil da Carla, "Definido pela dona" ganhou a sala preferida.

    Na agenda da semana, a etiqueta só aparece nos cartões em que cabe; o resumo do agendamento mostra a sala sempre. As 5 versões A saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-salas`.
  - **Validada pelo usuário em 17/12/2026.**
- **Lista de espera (17/12/2026),** na página "Telas novas 3 · Lista de espera" do canvas:
  - **Versão B** nas 5 peças, sem ajustes:
    - nas Filas da recepção, a seção "Lista de espera" em cartões (com a opção de ver em tabela), com a vaga aberta no topo e quem combina com ela. "Oferecer a vaga", "Adicionar" e "Tirar da lista" abrem janelas, e o adicionar tem 2 etapas;
    - na agenda, o "2 na espera" no horário livre abre uma janela ao lado do horário com quem combina. No novo agendamento, "Nenhum horário serve? Adicionar à lista de espera" abre a janela já com a paciente, o serviço e a profissional;
    - na ficha da paciente, o bloco "Lista de espera", com o botão de adicionar (janela em 2 etapas), a linha dela e o histórico;
    - no link público, no celular, "Quero entrar na lista de espera" em etapas: dias e períodos, dados e confirmação;
    - no Início da profissional, o bloco com quem espera por ela, em cartões.
  - **Decisão pedida depois da escolha:** a linha com prazo anotado sai sozinha no dia seguinte ao prazo, com aviso à recepção no dia do prazo (RN-AGE-17). As outras dúvidas pequenas do desenho valem como foram mostradas, e as que viraram regra estão na RN-AGE-17.
  - **Versão final:**
    - as 5 peças entraram nas vf- das Filas, da agenda do dia, da ficha da paciente na recepção, do agendamento pelo link e do Início da Carla;
    - para ficarem coerentes, também mostram a lista de espera:
      - a agenda no celular e as cópias escuras da agenda do dia e do celular;
      - a ficha da Juliana vista pela dona (clara e escura) e a ficha vista pela profissional, só com quem espera por ela;
      - a tela "indisponível" do link, no caso "Sem horários em 60 dias";
      - o Início da recepção (claro, escuro e celular) e o Início da Carla no celular e no escuro;
      - a central de avisos da recepção, com 3 avisos já lidos, e a linha nova nas preferências de avisos do Meu perfil dos três papéis;
    - Configurações › Link público ganhou a chave "Lista de espera pelo link", ligada, e Mensagens ganhou os modelos "Vaga da lista de espera" e "Lista de espera: ainda quer esperar?".

    Acertos de coerência:
    - a paciente que cancelou e abriu a vaga passou a se chamar Nathália Pacheco, porque "Tatiane Moura" já era uma recepcionista convidada;
    - no link, a Avaliação corporal passou a não ter horários, como a tela "indisponível" já dizia;
    - na agenda, a Carla ganhou a Massagem modeladora e a Avaliação corporal no novo agendamento;
    - a Juliana ficou "cadastrada em 10/03/2024", de acordo com "paciente desde mar/2024", e a entrada antiga dela na lista é de maio de 2026.

    As 5 versões A saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-espera`.
  - **Validada pelo usuário em 17/12/2026.**
- **Saldos de pacotes (18/12/2026),** na página "Telas novas 4 · Saldos de pacotes" do canvas:
  - **Versão B** nas 3 peças:
    - no Importar planilha, a 3ª opção "Saldos de pacotes", com as 5 etapas (Tipo, Arquivo, Colunas, Prévia e decisões, Resultado). Na prévia, os grupos ficam em cartões e as linhas de cada grupo abrem numa janela;
    - a aba nova "Importações feitas", em cartões, com "Desfazer esta importação" numa janela em 2 etapas;
    - na ficha da paciente, vista pela dona, "Lançar pacote trazido" numa janela em 3 etapas, e os pacotes da aba Pacotes em cartões.
  - **Ajuste pedido:** a prévia da B ganhou o cartão "Resumo, com as suas decisões", com os mesmos números do cartão da A:
    - pacotes que entram;
    - sessões a fazer;
    - valor das vendas;
    - cobranças em Valores a receber;
    - linhas que ficam de fora.

    O cartão traz também a nota da auditoria e dos 7 dias para desfazer. Ele fica ao lado dos 4 cartões que explicam o que acontece com o dinheiro, a cobrança, a comissão e as sessões já usadas.
  - **2º ajuste, pedido depois da versão final (18/12/2026):** o cartão de resumo segue o tema, como os outros cartões. No claro, fica com fundo branco e borda, e não mais escuro. No escuro, fica com o fundo escuro dos cartões (seção 8, "Cores dos temas"). O mockup não tem cópia escura da tela de importar, então vale esta regra.
  - **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões. As que viraram regra estão na RN-PCT-08.
  - **Versão final:**
    - as 3 peças entraram em três telas:
      - `vf-r2b-importar`, que continua abrindo na etapa 1, com Pacientes;
      - a tela nova `vf-r18b-importacoes`, ao lado dela na fileira da Rodada 2 e no mapa;
      - a ficha da Juliana vista pela dona, clara e escura (`vf-r2a-paciente-dono` e `vf-r11b-paciente-dono`). A ficha continua abrindo sem pacote trazido, e o lançamento fica nas propriedades "(protótipo)";
    - a importação de 03/12, que aparece no histórico, passou a ser fato na versão final. Ela trouxe 6 pacotes: Solange Peixoto, Lígia Cardoso, Celina Brandt, Vera Lúcia Dantas, Jordana Leal e Denise Farias. Para ficarem coerentes, mudaram estas telas:
      - saldo de pacotes: os 6 com a etiqueta e o filtro novo, e o resumo passou a "23 em andamento · R$ 21.870,00 em sessões a realizar · 3 parados";
      - modelos: 23 pacotes e 98 sessões a fazer, 6 deles trazidos, sem modelo;
      - Valores a receber, contas e fluxo de caixa (claro e escuro): a cobrança de R$ 480,00 da Solange. O total a receber passou a R$ 1.875,00, de 5 pacientes;
      - comissões: a sessão da Jordana com a Beatriz em 05/12 (35% de R$ 160,00 = R$ 56,00). Dezembro da Beatriz passou a R$ 266,00, e "Dezembro até hoje" a R$ 856,00, também na réplica do site de vendas;
      - agenda da semana: a sessão da Denise na quinta, 10/12, às 15:00, com a Dra. Ana, na Sala 1;
      - auditoria da clínica: o evento de 03/12, às 16:40, na categoria nova "Importações".

    Acertos de coerência:
    - a sessão da Denise ficou às 15:00, porque às 14:30 a Dra. Ana já atende a Paula Nunes;
    - o pacote da Celina é de Tratamento de acne, porque o Peeling de diamante está inativo desde 15/09.

    As 3 versões A saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-saldos`.
  - **Corrigido a pedido do usuário, em 18/12/2026** (versão do canvas 1797599744-0985), junto com o 2º ajuste:
    - **Dezembro com a sessão da Jordana:** os relatórios, o Início da dona (claro, escuro e celular), a réplica do site de vendas e as telas da clínica no super admin passaram a contar a sessão de 05/12 com a Beatriz:
      - atendimentos de 31 para 32, e os da Beatriz de 9 para 10;
      - faltas de 8,8% para 8,6%;
      - pacientes atendidas de 27 para 28;
      - ticket médio de R$ 381,94 para R$ 370,00, que agora fica 2,1% abaixo de 01 a 08/11 (antes ficava 1,1% acima);
      - ocupação da Beatriz de 61% para 64%, e a da clínica de 74% para 75%;
      - "Agendamentos em dezembro" de 142 para 144, com a Jordana e a Denise.

      O faturamento não mudou.
    - **Janela "Desativar a Sala 1":** passou de 4 para 11 agendamentos futuros, todos com a Dra. Ana. Entraram a Viviane, a Paula Nunes, a Denise, a Fabiana, a Paula Menezes, a Cristiane Azevedo e a Mônica Arruda.
    - **Denise nas telas vizinhas:**
      - nas Filas, em "Confirmar quinta", que passou de 3 para 4;
      - no mapa de horários da agenda do dia, no computador e no celular, claro e escuro;
      - no link da paciente, a Dra. Ana na quinta passou a oferecer 13:30 no lugar das 15:00.
  - **Sobras para a próxima passada de consistência** (já vinham de antes):
    - o agendamento pelo link calcula os horários livres por conta própria. Ele ainda oferece a Dra. Ana na quinta, 10/12, às 15:00, e discorda da agenda em outros horários;
    - na janela da Sala 1, a Sala 2 aparece ocupada pela Beatriz na quarta, das 13:00 às 14:30, mas a agenda mostra a Beatriz livre nesse horário;
    - o mapa de horários não tem a Elisa Moraes com a Beatriz na sexta, das 13:00 às 14:15, nem a Lorena Vaz no sábado;
    - em Faltas, a Viviane Castro aparece com "Nada marcado", mas tem horário na quarta, 09/12, às 09:30;
    - no termo pelo link, a Beatriz aparece livre na sexta às 16:00, mas o horário dela termina às 16:00;
    - nas comissões, a Beatriz tem 12 atendimentos em dezembro, e nos relatórios tem 10. Antes eram 11 e 9.
  - **Validada pelo usuário em 18/12/2026.**
- **Permissões personalizadas (18/12/2026),** na página "Telas novas 5 · Permissões" do canvas:
  - **Versão B** nas 3 peças:
    - em Usuários, o botão "Permissões", a etiqueta "Ajustado · N" com a janela "Ajustes de…" e, na janela "Mudar o papel", a 2ª etapa com os ajustes que serão apagados;
    - a página das permissões da pessoa, com um cartão por grupo, os níveis em botões e a confirmação numa janela em 2 etapas, com a senha;
    - o "O que eu posso fazer" no Meu perfil da Fernanda, em cartões, com as diferenças em destaque e uma janela para cada uma.
  - **Ajuste pedido:** a B do Meu perfil ganhou o filtro "Todas (59) / Só as diferentes (2) / Só as fixas (16)" e o campo "Buscar uma ação" da versão A.
  - **Cor única:** o destaque das diferenças é verde-azulado nas 3 telas: a etiqueta "Ajustado", "Diferente do papel" e o cartão das diferenças no Meu perfil. A marca "Liberado" é verde e a "Tirado", âmbar.
  - **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões. As que viraram regra estão na RN-ACE-18, em "Desenho".
  - **Dados de exemplo:** os ajustes salvos são da Fernanda (2, pela Ana, em 01/12/2026), do Lucas (3, pela Ana, em 24/11/2026) e da Beatriz (2, pelo Paulo, em 03/12/2026). Os da Fernanda foram escolhidos para não contradizer as telas dela já validadas: "Juntar cadastros duplicados" e "Prorrogar vale-presente".
  - **Versão final** (versão do canvas 1797603613-628d):
    - as 3 peças entraram em quatro telas:
      - Usuários, clara e escura (`vf-r8b-adm-usuarios` e `vf-r11b-usuarios`), que continuam abrindo em Cartões, sem janela;
      - a tela nova `vf-r19b-permissoes-pessoa`, ao lado de Usuários na fileira da Rodada 8 e no mapa (agora com 181 telas). Ela não tem cópia escura;
      - o Meu perfil da Fernanda (`vf-r7a-meu-perfil-recepcao`), que continua abrindo em "Dados pessoais";
    - o Meu perfil da Carla (`vf-r7a-meu-perfil-profissional`) também ganhou o "O que eu posso fazer", com os valores da profissional. Ela não tem ajustes, então não há cartão de diferenças, e "Só as diferentes (0)" mostra um aviso vazio;
    - os ajustes da Fernanda, do Lucas e da Beatriz passaram a ser fato na versão final. Para ficarem coerentes, mudaram:
      - a tabela de avisos do Meu perfil da recepção e da profissional, e o "Ver como" do Meu perfil da dona, claro e escuro: a linha fixa "As suas permissões foram ajustadas";
      - a central de avisos da Fernanda: o aviso de 01/12, às 10:05, já lido e fixo, do tipo Equipe;
      - a auditoria da clínica: os 3 eventos, na categoria "Usuários e papéis". O da Beatriz (03/12) aparece no período padrão, e os de 01/12 e 24/11, em "Últimos 30 dias";
      - os vales-presente: a Fernanda vê o "Prorrogar", e o texto diz que prorrogam os donos e quem eles liberarem em Permissões;
      - a cobrança: no vale vencido, a mensagem diz à Fernanda que ela pode prorrogar em Vendas › Vales-presente.

    As 3 versões A saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-permissoes`.
  - **Sobras para a próxima passada de consistência** (já vinham de antes):
    - no Meu perfil da Carla, o rodapé da tabela de avisos diz que não dá para desligar os avisos de assinatura e de pedidos da LGPD, que a profissional não recebe;
    - no Meu perfil da Carla, a lista de clínicas usa os dados da dona e mostra "Dona titular" na Clínica Modelo.
  - **Validada pelo usuário em 18/12/2026.**
- **Espaço extra para fotos (18/12/2026),** na página "Telas novas 6 · Espaço para fotos" do canvas:
  - **Escolhas:**
    - Meu plano: **versão B**, com o botão "Mais espaço" e a janela em 2 etapas;
    - Início da dona: **versão B**, com a faixa em cartão e a mesma janela;
    - atendimento: **versão A**, com o motivo no próprio lugar, na aba Fotos.
  - **Ajustes pedidos:**
    - no Início, o aviso de espaço no sino ganha uma bolinha vermelha antes do título e conta como não lido: nos estados com faixa, o sino passa de 5 para 6;
    - no atendimento, "Mais espaço" abre a janela da versão B, e não mais o painel no próprio lugar.
  - **Janela única:** a janela de contratação é a do Meu plano B, igual nas três telas.
  - **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões. As que viraram regra estão na RN-PLT-18, em "Desenho".
  - **Dados de exemplo:**
    - a Clínica Modelo continua com 3,2 de 5 GB, sem blocos e sem espaço dado pelo suporte. Por isso não há eventos novos na auditoria nem avisos novos na central de avisos;
    - as faixas de 80%, 95% e 100%, a cota cheia, o exemplo "com 1 bloco" (7,4 de 15 GB, desde 05/11/2026), a Jardins em teste e o "somente leitura" são estados de protótipo, nas propriedades "(protótipo)" das telas.
  - **Versão final** (versão do canvas 1797619323-d142):
    - Meu plano (`vf-r8b-adm-plano`), que continua abrindo sem janela. A opção "Paulo (só vê)" passou a "Paulo (outro dono)", porque ele também contrata espaço;
    - o Início da dona, claro e escuro (`vf-r6b-inicio-dono` e `vf-r11b-inicio-dono`), que continua abrindo sem faixa e com o sino em 5;
    - o atendimento, claro e escuro (`vf-r1b-atendimento` e `vf-r11b-atendimento`), que continua abrindo na aba Evolução;
    - o atendimento no celular (`vf-r1b-cel-atendimento`), com o aviso na aba Fotos e a contratação numa folha de baixo;
    - as preferências de avisos do Meu perfil da dona, claro e escuro (`vf-r7a-meu-perfil` e `vf-r11b-meu-perfil`), com a linha fixa "Espaço extra para fotos contratado por outro dono (só a titular)";
    - os planos e preços do super admin (`vf-r9b-planos`): o adicional "Espaço extra para fotos" fica disponível, com o tamanho do bloco (10 GB) e o preço por mês (R$ 9,90);
    - o detalhe da clínica do super admin e da atendente (`vf-r9b-clinica` e `vf-r9b-clinica-atendente`), com a composição da cota. O "Dar espaço extra" ficou separado dos blocos e sem cobrança.

    As versões não escolhidas (a A do Meu plano, a A do Início e a B do atendimento) saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-fotos`.
  - **Validada pelo usuário em 18/12/2026.**

**Formato da rodada de melhorias (decidido em 15/12/2026).** Tudo na opção recomendada:
- **A e B:** nas telas novas e nas partes novas grandes de telas que já existem, que são cerca de 26 peças. A versão A segue o jeito das A anteriores (tabelas, gavetas, tudo na própria tela) e a B o das B (cartões, janelas em etapas), as duas dentro da moldura validada;
- **Versão única:** os acréscimos pequenos (cerca de 12) aparecem antes numa fileira "Versão única" da página da rodada e só entram nas cópias vf- depois de aprovados;
- **Uma rodada só:** páginas "Melhorias" do canvas, uma por área e a última com a versão única, com A em cima e B embaixo;
- **Celular:** só no que tem 📱; o modo paciente aparece num tablet em pé;
- **Dados:** os mesmos da versão final (Clínica Modelo, hoje em 08/12/2026), e os números novos batem com os das telas;
- **Tema escuro:** as telas novas não ganham cópia escura, e as cópias escuras que já existem recebem as mesmas mudanças;
- **Na versão final:** os menus, o sino, a central de avisos, a auditoria e o mapa ganham os itens novos, sem mudar os avisos não lidos (dona 5, recepção 4, profissional 3). Tabelas novas seguem a RNF-16;
- **Depois da escolha:** as versões não escolhidas vão para a pasta mockup-registro e saem do canvas. As dúvidas pequenas do desenho viram uma lista, mostrada junto com as versões.

**Escolhas da rodada de melhorias (16/12/2026).** Feitas pelo usuário tela por tela, nas páginas "Melhorias" do canvas.
- **Versão B** em todas as peças com A e B, menos o celular do pós-atendimento, que fica na **versão A**.
- **Ajustes pedidos:**
  - **Filas · pós-atendimento (B):** o cartão "Para remarcar" fica na mesma linha de "Confirmar amanhã", "Pedidos online" e "Lista de faltas", como na A;
  - **Vales-presente (B):** ganha o cartão "Usados", como na A;
  - **O vale, imagem e PDF (B):** abaixo do nome da clínica, a imagem para o WhatsApp e o PDF para imprimir mostram o endereço e o telefone, como na A;
  - **Relatório de satisfação (B):** no "Ver como" tabela, os cartões ficam separados, como na A;
  - **Configurações › Metas (B):** o botão "Mudar as metas" passa a se chamar "Ajustar metas";
  - **Os termos mudaram (B):** ganha o histórico de versões da A (Versão · Vale desde · Situação: Versão 2, 08/12/2026, "Falta o seu aceite"; Versão 1, 01/09/2026, "Aceita");
  - **Início da profissional (versão única):** o cartão de cada paciente do "Pós-atendimento das suas pacientes" tem largura fixa e não ocupa a linha toda quando é um só;
  - **Declaração de comparecimento e Orientações (versão única):** os campos da paciente e do atendimento passam a caixas lado a lado, cada uma clara, com borda fina e cantos arredondados. O rótulo fica em cima, em Roboto pequeno e maiúsculas, e o valor embaixo, em Sora seminegrito. O recibo ganha o mesmo desenho, para os três PDFs ficarem iguais.
- **Versão única aprovada sem ajuste:** as outras 16 telas.
- **Dúvidas pequenas do desenho:** valem como os agentes desenharam e foram mostradas junto com as versões.
- **Acertos de dados na versão final**, apontados na rodada:
  - os modelos de termo e os termos da Juliana seguem os da rodada: toxina v1, preenchimento v2 desde 01/12/2026 e uso de imagem com divulgação;
  - na Clínica Modelo, o envio automático do pós-atendimento fica desligado; a Bruna foi enviada pela recepção;
  - a mensagem do pós-atendimento diz "depois do atendimento de {serviço}", para não errar o gênero;
  - a política de cancelamento do link ganha a linha da taxa de falta;
  - "2 faltas" vira "Faltosa" e "Link online" vira "Agendamento online";
  - o último acesso da Ana passa a ser hoje, às 09:08;
  - o CPF da Thaís passa a 356.208.441-29.
- **Versão final (16/12/2026):** montada com as escolhas, os ajustes e os acertos acima. As páginas "Melhorias 1" a "Melhorias 8" ficaram só com as versões escolhidas, marcadas "✓ Escolhida". Na "Melhorias 9", as telas aparecem marcadas "✓ Aprovada". As 28 não escolhidas saíram do canvas, e a cópia delas está em `mockup-registro/nao-escolhidas-melhorias`.
- **Acertos depois da publicação (16/12/2026), pedidos pelo usuário:**
  - o super admin recebe o aviso "Clínica em risco" (RN-ADM-06 e 4.17), que está no sino, na central de avisos e no quadro de menus da plataforma;
  - a mensagem do pós-atendimento perdeu o "de ontem", porque o prazo pode ser maior que 1 dia: "Como você está depois do atendimento de {serviço}? Se puder, conte como foi: {link}";
  - o termo de preenchimento que a paciente lê, no link e no modo paciente, cita a hialuronidase, como o modelo de Configurações › Termos;
  - a Ana aceitou os Termos de uso v2 às 07:03, logo depois de entrar, às 07:02, porque o novo aceite é exigido no próximo acesso.
  - nas páginas "Melhorias", os 9 quadros que receberam ajustes passaram a mostrar a versão ajustada, igual à da "Versão final", com "· ajustada" no título. As originais da rodada estão em `mockup-registro/melhorias-originais-ajustadas`.

---

## 7. Prioridades por módulo

Resumo das marcações [E]/[I]/[D] da seção 4. As fases são decididas no plano de implementação.

| Módulo | Essencial | Importante | Desejável |
|---|---|---|---|
| Plataforma e assinatura | Cadastro, passo a passo inicial, tour de boas-vindas, primeiros passos, teste, cobrança manual, avisos, "Meu plano", quantidade de vagas, ciclo de cobrança, prévia do custo, cancelamento, dados de cobrança, aceite dos termos | Exportação e eliminação após cancelamento | Serviço de cobrança integrado, adicionais, indique uma clínica |
| Site de vendas | Todo o módulo | — | — |
| Acesso e usuários | Login, convites, senha temporária, 2FA, sessões, titularidade | Aviso de aparelho novo, exigir 2FA da equipe | Permissões personalizadas, tema escuro |
| Configurações | Dados, horários, feriados, pagamentos, regras | Taxas, comissão, parâmetros, faltas, metas, validade do vale-presente | Agenda no calendário do celular |
| Profissionais | Perfil, grade, serviços | Comissão por serviço | — |
| Serviços | Catálogo, tempos, orientações, link | Retorno, sessões, termos (com o obrigatório), insumos, contraindicações, pós-atendimento | Protocolo |
| Pacientes | Cadastros, menores, busca, LGPD | Importação, duplicados, indicações, aniversários, não receber promoções | — |
| Agenda | Visões, situações, encaixe, faltas, confirmações | Salas, recorrência, próximos horários livres, paciente faltosa, fila de pós-atendimento | Lista de espera, agenda no calendário do celular |
| Link público | Página, agendamento, links de confirmação, textos para o paciente | Anamnese online, apresentação da clínica, termo pelo link, pesquisa de satisfação, pacotes pelo CPF | Sinal por PIX |
| Atendimento e ficha | Anamnese, avaliação, evolução, medidas, fotos, versões | Antes e depois, termos, termo obrigatório, copiar da sessão anterior, alerta de contraindicação, modo paciente, declaração e orientações em PDF | Antes e depois para divulgação |
| Financeiro | Cobrança, recebimento, estorno, caixa | Recibo, taxas, contas a pagar, fluxo, vale-presente | Lucro por procedimento, nota fiscal |
| Pacotes | — | Todo o módulo | — |
| Comissões | — | Todo o módulo | — |
| Orçamentos e funil | — | Todo o módulo | — |
| Estoque | — | — | Todo o módulo |
| Relatórios | Painel do dia, faturamento, faltas, conversão, meus números | Ocupação, ticket, dinheiro parado, exportação, origem, metas, satisfação | — |
| Comunicação | Botão do WhatsApp, modelos, e-mails | WhatsApp automático | Assistente de IA |
| Notificações | Sino em tempo real, avisos por papel, preferências | Push no celular e no computador | — |
| Auditoria | Registro e tela | — | — |
| Super admin | Clínicas e bloqueio, planos, faturas, acesso de suporte com "ver como", números, auditoria da plataforma, documentos | Avisos, manutenção, saúde, clínica de demonstração, descontos e cupons, atendente e equipe da plataforma, clínicas em risco | Indicações |
| Suporte | Chamados: abrir, conversar, anexar, responder, fechar, responsável, menu "Ajuda e suporte" | Prazos de resposta, lembretes, avaliação, modelos, indicadores, central de ajuda, triagem (etiquetas, seguir, adiar, juntar, ações em massa) | — |

---

## 8. Decisões técnicas

| Camada | Tecnologia | Motivo |
|---|---|---|
| Frontend | React + TypeScript + Vite + Tailwind + shadcn/ui | O usuário domina essas ferramentas, nada é pago e o sistema não precisa de servidor no frontend |
| Dados e formulários no front | TanStack Query + React Hook Form + Zod | O mesmo padrão do DaskFinances |
| Agenda | Componente próprio (React + Tailwind) | Sem bibliotecas pagas |
| Gráficos | ECharts | Já usado no DaskFinances |
| Backend | NestJS sobre Fastify + Prisma | Reaproveita a autenticação e a segurança do DaskFinances |
| Banco | PostgreSQL com Row Level Security por clínica | Dados de cada clínica isolados desde o primeiro dia |
| E-mail | Resend | Configurado e testado desde o início (no DaskFinances, ainda não está em uso) |
| Captcha | Cloudflare Turnstile | Já usado no DaskFinances |
| Arquivos | Disco do servidor, entregues só pela API | Decisão do usuário; o código fica preparado para migrar para a nuvem |
| Testes | Vitest + Testing Library + MSW no front; Jest no back | Mesmo conjunto do DaskFinances |
| Organização | Um repositório: `backend/`, `frontend/`, `docs/` | Igual ao DaskFinances |
| Portas locais | Front 5173 · API 3002 · API de teste 3012 | Não conflitam com o DaskFinances (3000/3001) |
| Formatação | Prettier no backend e no frontend desde o primeiro commit | Evita reformatações em massa |
| Site de vendas | Página inicial do próprio front, carregada à parte, que lê os preços da tabela em vigor por uma rota da API sem login (RF-SITE-04). Trocado em 23/12/2026: antes era um site estático separado | Um endereço só para o site e o sistema, e o preço do site nunca fica desatualizado. O que for preciso para aparecer no Google fica para a publicação |
| Identidade visual | "Azul Dask": principal #1976D2, títulos em Sora, texto em Roboto, tema claro como padrão e escuro opcional (RF-ACE-12, RN-ACE-14 e 15). As cores dos dois temas estão em "Cores dos temas", abaixo, e viram variáveis de CSS na implementação | Mesma família visual do DaskFinances (escolhida entre 3 direções no canvas do mockup) |
| Navegação | Menu lateral recolhível: aberto, com ícones e nomes, ou recolhido, só com os ícones. O sistema lembra a escolha de cada pessoa. Até 767 px de largura vale a versão de celular; de 768 a 1023 px, o menu começa recolhido; a partir de 1024 px, aberto. Trocar de tela não abre nem recolhe o menu, nem na Agenda (21/12/2026) | Une as versões A e B do mockup e dá mais espaço à agenda (escolha do usuário em 08/12/2026) |
| Hospedagem | Em aberto (P-12) | — |

**Base de código:** a autenticação, a segurança, a auditoria, a cobrança manual, o acesso de suporte, o painel da plataforma (manutenção, avisos, saúde do sistema e cupons), os chamados e a central de ajuda, o tour de boas-vindas, as notificações e a estrutura de testes vêm do DaskFinances (`D:\BackupSSD\desktop\projetos\daskfinances`), com estas adaptações:
- cada usuário passa a ter vínculos com várias clínicas;
- o plano e a assinatura saem do usuário e vão para a clínica;
- o RLS passa a separar os dados por clínica, e não por usuário;
- o frontend é portado do Next.js para o Vite.

**Fluxo de desenvolvimento:** segue o documento "Fluxo de desenvolvimento até o commit", em 9 etapas.

### Cores dos temas

Tirada do quadro da paleta escolhido na rodada 11 (versão B). Os nomes são as variáveis sugeridas para o CSS. Todos os pares passam no AA (RNF-10), fora o texto desabilitado, que a norma dispensa. O escuro vem do DaskFinances (`globals.css`, bloco `.dark`), com os ajustes de contraste.

**Superfícies, texto e campos**

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --surface-root | Fundo da página | #F0F2F5 | #17191C |
| --surface-nav | Menu lateral | #FFFFFF | #1A1C20 |
| --surface | Cartão e barra do topo | #FFFFFF | #25272C |
| --surface-raised | Item dentro do cartão: cabeçalho de tabela, chip, botão secundário | #F9FAFB | #33363C |
| --surface-input | Campo | #FFFFFF | #33363C |
| --surface-hover | Linha em hover | #F9FAFB | branco a 8% |
| --surface-overlay | Lista aberta, sino e diálogo | #FFFFFF | #32343B |
| --surface-raised-2 | Botão dentro de lista ou diálogo | #F2F4F7 | #3E4148 |
| --surface-deep | Área rebaixada: grade da agenda | #F9FAFB | #1A1C20 |
| --surface-inverse | Aviso curto e dica | #1A1A2E | #45484F |
| --overlay | Fundo atrás do diálogo | rgba(16,24,40,0.45) | preto a 63% |
| --surface-border | Divisória | #E1E4E8 | branco a 7% |
| --text | Texto | #1A1A2E | #FFFFFF |
| --text-label | Rótulo | #344054 | #D0D5DD |
| --text-subtle | Texto de apoio | #475467 | #C0C5CD |
| --text-muted | Texto secundário | #616161 | #AAAAAA (sobre #3E4148, #BDBDBD) |
| --text-placeholder | Exemplo dentro do campo | #667085 | #AEB2BA |
| --input-border | Borda de campo | #7D8696 | #80848D |
| --input-border-error | Borda de campo com erro | #B42318 | #FF5252 |

**Moldura das telas** (tiradas das telas da versão final em 21/12/2026)

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --nav-text · --nav-bar-text | Item do menu lateral · da barra de baixo do celular | #3D4250 · #4B5262 | #D4D7DD · #BCC1C9 |
| --nav-hover | Item do menu em hover | #F0F2F5 | branco a 8% |
| --control · --control-border | Botões da barra do topo | #FFFFFF · #E1E4E8 | #33363C · sem borda |
| --search | Fundo da busca do topo. O exemplo dentro dela usa --text-muted, porque o --text-placeholder ali daria 4,44:1 | #F0F2F5 | #33363C |
| --overlay-border · --overlay-divider | Borda e divisória da lista aberta | #E1E4E8 · #F0F1F4 | sem borda · branco a 7% |
| --sheet-handle | Alça da folha do celular | #D0D5DD | #80848D |
| --team-cinza-bg · -text | Avatar cinza da equipe da plataforma | #DDE7F0 · #1F3A57 | #26384A · #C8DAEC |
| --team-agua-bg · -text | Avatar verde-água da equipe da plataforma | #D5EFEC · #0E4A43 | #1A3F3B · #B5E6DF |

**Peças comuns** (tiradas das telas da versão final em 21/12/2026; no escuro, as bordas das faixas de sucesso e de erro são do código, porque as telas não as mostram)

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --tag-neutral-bg · -text | Etiqueta neutra | #F2F4F7 · #344054 | #3E4148 · #D0D5DD |
| --tag-success-bg · -text | Etiqueta de sucesso | #DCFCE7 · #166534 | #1B3A2A · #86E0A5 |
| --tag-warning-bg · -text | Etiqueta de alerta | #FEF3C7 · #92400E | #3A2E14 · #FFC266 |
| --tag-danger-bg · -text | Etiqueta de problema | #FEE4E2 · #912018 | #40201F · #FF8A80 |
| --tag-info-bg · -text | Etiqueta informativa | #E3F2FD · #1565C0 | #1D3150 · #A9CCFF |
| --success-soft-border · --error-soft-border | Borda das faixas de sucesso e de erro | #A6F4C5 · #FDA29B | #2F6B47 · #7A3532 |
| --warning-soft-border · --info-soft-border | Borda das faixas de alerta e de informação | #FEDF89 · #B2DDFF | #7A5524 · ciano a 30% |
| --switch-off · --switch-thumb | Chave desligada · bolinha da chave | #667085 · #FFFFFF | #8B93A1 · #FFFFFF |
| --sort-idle | Seta ↕ da coluna que não ordena agora | #7D8698 | #8B93A1 |
| --skeleton | Bloco cinza de carregando | #E1E4E8 | #3E4148 |
| --sheet-close | Botão de fechar da janela e da folha | #F0F2F5 | #3E4148 |
| --toast-foreground · --toast-action | Texto e OK do aviso curto | #FFFFFF · #90CAF9 | #FFFFFF · #5FE0FF |
| --toast-success · --toast-error | Ícone do aviso curto | #66BB6A · #FF8A80 | #66BB6A · #FF8A80 |

**Principal, botões e estados**

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --brand · --brand-foreground | Botão principal | #1976D2 · #FFFFFF | #00C8FF · #0B0D10 |
| --brand-hover | Botão principal no hover | #1565C0 | #00B0E0 |
| --surface-active · --nav-active-text | Item ativo do menu | #E3F2FD · #1565C0 | ciano a 15% · #00C8FF |
| --brand-soft | Ícone do cabeçalho do cartão | #E3F2FD · #1565C0 | ciano a 15% · #00C8FF |
| --link | Link | #1565C0 | #00C8FF |
| --focus-ring · --tab-active | Anel de foco e aba ativa | #1976D2 | #00C8FF |
| --button-secondary | Botão secundário | #FFFFFF, borda #D0D5DD | #33363C, sem borda |
| --button-danger | Botão de perigo | #B42318 · #FFFFFF | #FF5252 · #0B0D10 |
| --button-disabled-opacity | Botão desabilitado | opacidade 0,55 | opacidade 0,55 |
| --success-soft · --success-text | Faixa e selo de sucesso | #ECFDF3 · #14532D | #1B3A2A · #86E0A5 |
| --success | Ícone e gráfico de sucesso | #079455 (texto verde: #067647) | #66BB6A |
| --error-soft · --error-text | Faixa de erro | #FEF3F2 · #912018 | #40201F · #FF8A80 |
| --error-text | Erro em texto e mensagem do campo | #B42318 | #FF8A80 |
| --error · --error-foreground | Botão, selo e número do sino | #B42318 · #FFFFFF | #FF5252 · #0B0D10 |
| --warning-soft · --warning-text | Faixa de alerta | #FFFBEB · #7A3E00 | #3A2E14 · #FDDDB0 |
| --warning-strong | Selo de alerta | #FFFAEB · #B54708 | #3A2E14 · #FFC266 |
| --warning | Ícone e gráfico de alerta | #DC6803 (texto âmbar: #B54708) | #FFA726 |
| --info-soft · --info-text | Faixa informativa | #F5FAFF · #0D3C78 | ciano a 7% · #5FE0FF |
| --info | Ícone informativo | #1976D2 | #00C8FF |

**Agenda: situações e profissionais**

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --status-solicitado-bg · -text · -border | Solicitado: etiqueta e contorno tracejado do bloco | #FEF3C7 · #92400E · #B45309 | #4A3A15 · #FFD27A · #F5B544 |
| --status-agendado-bg · -text | Agendado | #E9EDF3 · #344054 | #424A58 · #E3E8F0 |
| --status-confirmado-bg · -text | Confirmado | #DCFCE7 · #166534 | #1D4A31 · #9BE7B4 |
| --status-chegou-bg · -text | Chegou | #DBEAFE · #1E40AF | #1E3A63 · #B5D4FF |
| --status-em-atendimento-bg · -text | Em atendimento | #EDE9FE · #5B21B6 | #3B3166 · #D6CAFF |
| --status-finalizado-bg · -text | Finalizado | #344054 · #FFFFFF | #D0D5DD · #17191C |
| --status-faltou-bg · -text | Faltou | #FEE2E2 · #991B1B | #552426 · #FFADA6 |
| --status-cancelado-bg · -text | Cancelado (texto riscado) | #F2F4F7 · #475467 | #3A3D44 · #C3C7CE |
| --status-cancelado-block · -border | Bloco cancelado, apagado | #F9FAFB · #E4E7EC | #24262B · #3A3D44 |
| --stripe-a · --stripe-b | Listras do bloqueio | #F2F4F7 / #FFFFFF | #34363C / #2A2C31 |
| --pro-rosa-bg · -text · -ring | Rosa: avatar e anel | #F3C6DA · #6B1D45 | #4D2638 · #F5CCDE · anel #E59ABD |
| --pro-rosa-block · -block-border | Rosa: bloco da agenda | #FCEFF5 · #F3C6DA | #43353F · #7B586B |
| --pro-azul-bg · -text · -ring | Azul: avatar e anel | #C3DAF5 · #123E6B | #1F3550 · #C3DAF5 · anel #8DB8EA |
| --pro-azul-block · -block-border | Azul: bloco da agenda | #EAF3FD · #C3DAF5 | #313B48 · #516781 |
| --pro-verde-bg · -text · -ring | Verde: avatar e anel | #D5F0E3 · #0B5A36 | #1D3D2F · #BFE8D3 · anel #86CFAA |
| --pro-verde-block · -block-border | Verde: bloco da agenda | #F4FBF7 · #D5F0E3 | #30403C · #4E7262 |
| --pro-lilas-bg · -text · -ring | Lilás: avatar e anel | #E4DCF7 · #43307A | #342B52 · #DCD2F7 · anel #B9A6EE |
| --pro-lilas-block · -block-border | Lilás: bloco da agenda | #F8F6FD · #E4DCF7 | #3A3849 · #665E83 |
| --pro-laranja-bg · -text · -ring | Laranja: avatar e anel | #FDE7C8 · #7A3E00 | #4A3216 · #FDDDB0 · anel #F5B670 |
| --pro-laranja-block · -block-border | Laranja: bloco da agenda | #FEF9F0 · #FDE7C8 | #463B30 · #836646 |
| --pro-agua-bg · -text · -ring | Verde-água: avatar e anel | #B5E0DA · #0E4A43 | #1A3F3B · #B5E6DF · anel #7DCBC0 |
| --pro-agua-block · -block-border | Verde-água: bloco da agenda | #E6F6F4 · #B5E0DA | #2E3F40 · #4A706D |

No escuro, o nome da profissional usa o tom claro da cor (o mesmo do texto do avatar).

**Gráficos e faixas**

| Variável | Uso | Claro | Escuro |
|---|---|---|---|
| --chart-palette-1 a 8 | Séries dos gráficos, em ordem | #1976D2, #43A047, #DC6803, #D92D20, #7A5AF8, #00838F, #827717, #E8590C | #00C8FF, #66BB6A, #FFA726, #FF5252, #B39DFF, #26C6DA, #D4E157, #FF7043 |
| --chart-neutral | Cinza dos gráficos | #667085 | #8B93A1 |
| --chart-pink | Rosa (cor de serviço) | #D6457A | #F06292 |
| --chart-muted | Barra do período anterior | #4F95E6 | #1F86AD |
| --chart-label-on-fill | Número sobre a barra | #FFFFFF sobre #1976D2 | #0B0D10 sobre #00C8FF |
| --banner-readonly-bg · -text | Somente leitura | #FDE7C8 · #7A3E00 | #4A3216 · #FDDDB0 |
| --banner-support-bg · -text | Acesso de suporte ("ver como") | #F4F3FF · #4B2D8F | #2E2846 · #E1D8FF |
| --banner-maintenance-bg · -text | Manutenção | #FFFAEB · #7A2E0E | #3A2E14 · #FDDDB0 |
| --banner-billing-bg · -text | Fatura perto de vencer | #FFFAEB · #7A2E0E | #3A2E14 · #FFC266 |
| --banner-billing-overdue-bg · -text | Fatura vencida | #FEF3F2 · #912018 | #40201F · #FF8A80 |
| --banner-info-bg · -text | Aviso da plataforma | #F5FAFF · #0D3C78 | ciano a 7% · #5FE0FF |

---

## 9. Pendências

| # | Pendência | Sugestão atual |
|---|---|---|
| P-10 | Disponibilidade do domínio `daskclinic.com.br` e da marca no INPI | Verificação concluída em 14/12/2026. **Domínio:** disponível. **INPI:** a busca exata por "DaskClinic" não teve resultado. A busca pelo radical "Dask" na classe 42 achou 5 processos, nenhum só "Dask": três extintos ou arquivados, de outros ramos (KASA DAS KUEKAS, DASKE e DAS KERTZMANBROT); Daskalos, registrada e em vigor na classe 42; e didaska, pedida na classe 42. As duas são palavras diferentes, e o risco parece baixo. Na classe 9, só 2 processos, ambos extintos ou arquivados e de outros ramos (LEDA SKAF e MERCAVE O REI DAS KOMBIS). O INPI avisa que a busca não garante o registro: ele faz a própria análise no exame do pedido. **Falta (decisão do usuário):** registrar o domínio e depositar o pedido da marca, os dois juntos, quando o produto estiver pronto e antes de divulgar |
| P-11 | Documentos jurídicos: termos de uso, privacidade, contrato de tratamento de dados | **Decisão do usuário (15/12/2026):** fica para a fase de lançamento, com advogado, e não se faz agora. Vai como tarefa dessa fase no plano de implementação. Enquanto isso, o banco já guarda o aceite com data, hora e versão do texto (RN-LNK-13 e RF-PLT-19), e a tela Documentos (RF-ADM-14) publica textos de exemplo. Também depende do advogado o destino do saldo do vale-presente vencido (RN-FIN-10) |
| P-12 | Hospedagem | **Decisão do usuário (15/12/2026):** fica para a fase de lançamento e não se faz agora. Vai como tarefa dessa fase no plano de implementação. Na escolha, a hospedagem precisa ter disco persistente com backup para as fotos (RNF-05). Nessa hora também se revisam os números do espaço para fotos (RN-PLT-15) |
| P-13 | Fases e conteúdo da primeira entrega (inclusive se os pacotes sobem para essencial) | **Decisão do usuário (15/12/2026):** não haverá entrega parcial, e o produto só é lançado com tudo pronto. Durante a construção, o sistema é testado em paralelo pelo usuário, pelo Claude e por outra pessoa, que baixa os commits do repositório e roda o sistema na própria máquina. O que os testadores acharem vai para a página de teste manual. O plano de implementação abre com o modelo geral do banco e se divide em marcos de teste: cada fase termina com algo que dá para usar de ponta a ponta. A ordem sai das dependências entre os dados, e as prioridades [E]/[I]/[D] servem só de desempate. Por isso, deixa de importar se os pacotes sobem para essencial |

A P-01 (preços) e a P-02 (espaço para fotos) foram decididas em 15/12/2026 e saíram desta lista (RN-PLT-01, RF-PLT-15 e RN-PLT-15).
