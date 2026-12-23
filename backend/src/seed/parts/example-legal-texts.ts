/*
 * Os textos de exemplo dos documentos, até a revisão jurídica. Não servem como
 * termos de verdade: a página pública avisa que são provisórios.
 */

/** [título, texto, a versão em que a seção entrou]. */
type Section = readonly [title: string, text: string, since?: number];

const TERMS: readonly Section[] = [
  [
    'Quem usa a DaskClinic',
    'Cada pessoa da equipe da clínica tem o próprio login. O login é pessoal e não pode ser compartilhado.',
  ],
  [
    'Dados das pacientes',
    'A clínica responde pelos dados das pacientes que cadastra. A DaskClinic guarda esses dados em nome da clínica e não os usa para outra coisa.',
  ],
  [
    'Vale-presente',
    'A clínica pode vender vales-presente pela DaskClinic. O prazo e as regras de uso de cada vale são da clínica, que atende quem o usar.',
    2,
  ],
  [
    'Indicação de clínicas',
    'O titular pode indicar outra clínica pelo link ou pelo código. A indicada ganha desconto nas primeiras faturas, e quem indicou ganha crédito quando ela paga a primeira. Clínicas do mesmo dono não contam.',
    2,
  ],
  [
    'Pesquisa de satisfação',
    'Depois do atendimento, a clínica pode enviar uma pesquisa curta à paciente. As respostas ficam só com a clínica.',
    2,
  ],
  [
    'Assinatura e pagamento',
    'A assinatura é cobrada por fatura. Sem pagamento depois da tolerância, a clínica passa para somente leitura.',
  ],
];

const PRIVACY: readonly Section[] = [
  [
    'Os dados da sua conta',
    'Guardamos o seu nome, o e-mail e o celular, se você informar. A senha fica guardada de um jeito que ninguém consegue ler, nem a nossa equipe.',
  ],
  [
    'Para que usamos',
    'Os dados servem para você entrar no sistema, para os avisos de segurança e para mostrar à clínica quem fez cada ação. Não vendemos os seus dados.',
  ],
  [
    'Segurança',
    'Cada acesso à conta fica registrado com a data, a hora, o endereço IP e o navegador. Avisamos você por e-mail quando a conta é usada num aparelho novo.',
  ],
  [
    'Por quanto tempo',
    'Os dados ficam guardados enquanto a conta existir. Quando a clínica cancela a assinatura, ela tem 90 dias para baixar os dados antes da eliminação. Só fica o que a lei manda guardar.',
  ],
  [
    'Seus direitos',
    'Você pode ver e corrigir os seus dados em Meu perfil, e pode pedir uma cópia ou a exclusão deles.',
  ],
];

const CONTRACT: readonly Section[] = [
  [
    'Papéis',
    'A clínica é a controladora dos dados das pacientes. A DaskClinic é a operadora e trata os dados só para prestar o serviço.',
  ],
  [
    'Segurança',
    'Os dados ficam guardados com criptografia, e cada acesso da equipe da plataforma fica registrado.',
  ],
  [
    'Termos enviados pelo link',
    'A clínica pode mandar termos de consentimento para a paciente assinar pelo link. A DaskClinic guarda a assinatura com data, hora e IP.',
    2,
  ],
  [
    'Pesquisa de satisfação',
    'O telefone da paciente é usado para enviar a pesquisa só quando a clínica liga essa opção.',
    2,
  ],
  [
    'Fim do contrato',
    'Quando a clínica cancela, ela pode baixar os dados antes que sejam apagados.',
  ],
];

const bodyOf = (sections: readonly Section[], version: number) =>
  sections
    .filter(([, , since = 1]) => since <= version)
    .map(([title, text]) => `## ${title}\n\n${text}`)
    .join('\n\n');

const FIRST = {
  version: 1,
  changeSummary: 'Primeira versão.',
  changeItems: [],
};

export const EXAMPLE_VERSIONS = [
  { kind: 'TERMS_OF_USE', ...FIRST, body: bodyOf(TERMS, 1) },
  {
    kind: 'TERMS_OF_USE',
    version: 2,
    changeSummary:
      'Inclui as regras do vale-presente, da indicação de clínicas e da pesquisa de satisfação.',
    changeItems: [
      {
        title: 'Vale-presente',
        text: 'Como a clínica vende e a paciente usa o vale.',
      },
      {
        title: 'Indicação de clínicas',
        text: 'O desconto de quem chega pelo link e o crédito de quem indica.',
      },
      {
        title: 'Pesquisa de satisfação',
        text: 'O envio da pesquisa às pacientes depois do atendimento.',
      },
    ],
    body: bodyOf(TERMS, 2),
  },
  { kind: 'PRIVACY_POLICY', ...FIRST, body: bodyOf(PRIVACY, 1) },
  { kind: 'DATA_PROCESSING_AGREEMENT', ...FIRST, body: bodyOf(CONTRACT, 1) },
  {
    kind: 'DATA_PROCESSING_AGREEMENT',
    version: 2,
    changeSummary:
      'Inclui o envio de termos pelo link e a pesquisa de satisfação.',
    changeItems: [
      {
        title: 'Termos pelo link',
        text: 'A paciente lê e assina os termos de consentimento pelo celular.',
      },
      {
        title: 'Pesquisa de satisfação',
        text: 'A DaskClinic envia a pesquisa às pacientes em nome da clínica.',
      },
    ],
    body: bodyOf(CONTRACT, 2),
  },
] as const;
