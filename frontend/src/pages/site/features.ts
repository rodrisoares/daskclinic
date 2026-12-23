import type { IconName } from '@/components/icon';
import type { MiniatureName } from './miniatures/miniatures';

export interface Feature {
  id: string;
  name: string;
  icon: IconName;
  miniature: MiniatureName;
  title: string;
  text: string;
  points: string[];
}

/** As partes do sistema mostradas no site, uma por aba. */
export const FEATURES: Feature[] = [
  {
    id: 'agenda',
    name: 'Agenda',
    icon: 'calendar',
    miniature: 'schedule',
    title: 'O dia da clínica inteira, numa tela só',
    text: 'Uma coluna por profissional, ou a semana. Arraste para remarcar, faça encaixes com confirmação e acompanhe cada horário, de agendado a finalizado.',
    points: [
      'Grade de 15 minutos, com bloqueios e tempo de preparo',
      'Fila de confirmações e lista de faltas',
      'No celular, a agenda de uma pessoa por vez',
    ],
  },
  {
    id: 'link',
    name: 'Link público',
    icon: 'link',
    miniature: 'bookingLink',
    title: 'A paciente marca pelo celular',
    text: 'A clínica ganha uma página em daskclinic.com.br/nome-da-clinica, com os serviços que você liberar. A paciente escolhe serviço, profissional, dia e horário livre.',
    points: [
      'O pedido entra direto ou espera a sua aprovação',
      'Ela confirma, cancela ou remarca pelo link, dentro do seu prazo',
      'A paciente não precisa de login nem senha',
    ],
  },
  {
    id: 'ficha',
    name: 'Ficha e fotos',
    icon: 'document',
    miniature: 'record',
    title: 'Ficha estética completa, com antes e depois',
    text: 'Anamnese, avaliação, plano sugerido, evoluções com histórico de versões e medidas. As fotos ficam por data e área, com o termo de uso de imagem registrado.',
    points: [
      'Termos assinados na tela ou no papel',
      'Alergias em destaque para toda a equipe',
      'A recepção nunca vê a ficha',
    ],
  },
  {
    id: 'financeiro',
    name: 'Financeiro',
    icon: 'wallet',
    miniature: 'cash',
    title: 'Cobrança, caixa do dia e fluxo de caixa',
    text: 'Finalizar o atendimento gera a cobrança. Receba em uma ou mais formas de pagamento e feche o caixa conferindo cada forma, com a diferença registrada.',
    points: [
      'Estorno com motivo, total ou parcial',
      'Taxas de cartão e valor líquido',
      'Contas a pagar e resultado do mês',
    ],
  },
  {
    id: 'pacotes',
    name: 'Pacotes',
    icon: 'layers',
    miniature: 'packages',
    title: 'Sessões vendidas, feitas e a vencer',
    text: 'Venda pacotes com validade. Cada atendimento desconta uma sessão sozinho, e você vê o saldo, as sessões marcadas e quantos dias faltam para vencer.',
    points: [
      'Todas as sessões marcadas de uma vez',
      'Aviso 15 dias antes de vencer',
      'Prorrogação e cancelamento com registro',
    ],
  },
  {
    id: 'comissoes',
    name: 'Comissões',
    icon: 'percent',
    miniature: 'commissions',
    title: 'Comissão calculada sozinha',
    text: 'Um percentual por profissional e exceções por serviço, em percentual ou valor fixo. A comissão sai sobre o que a paciente pagou, e o estorno ajusta na mesma proporção.',
    points: [
      'Marcação de comissão paga',
      'Cada profissional vê só as próprias',
      'Botão "Tenho uma dúvida", que avisa quem é dono(a)',
    ],
  },
  {
    id: 'relatorios',
    name: 'Relatórios',
    icon: 'chart',
    miniature: 'reports',
    title: 'Os números do mês, comparados com o anterior',
    text: 'Faturamento, faltas, pacientes novas e de volta, ocupação da agenda, ticket médio e conversão das avaliações, do mês até hoje contra os mesmos dias do mês passado.',
    points: [
      'Por profissional',
      'Exportação em CSV e PDF',
      'Cada profissional vê os próprios números',
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    icon: 'whatsapp',
    miniature: 'whatsapp',
    title: 'Mensagens prontas, com os dados de cada paciente',
    text: 'Confirmação, lembrete, orientações, orçamento, retorno e aniversário. Os modelos são seus, com variáveis como {paciente}, {data} e {hora}.',
    points: [
      'Um toque abre a conversa com o texto já escrito',
      'Mensagem ao responsável da paciente menor',
      'Fila de confirmações dos próximos dias',
    ],
  },
];
