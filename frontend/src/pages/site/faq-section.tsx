import { useState } from 'react';
import { Icon } from '@/components/icon';
import { TrialLink } from './site-links';
import { SiteSection, SiteTitle } from './site-parts';

const QUESTIONS = [
  {
    question: 'Preciso de cartão para testar?',
    answer:
      'Não. O teste dura 7 dias, com tudo liberado, e não pedimos cartão. Durante o teste, você muda a quantidade de vagas à vontade, sem custo. A 1ª fatura aparece em Meu plano desde o 1º dia e vence no último dia do teste; pagar antes não encurta o teste. Se ele terminar sem pagamento, a clínica fica só para consulta, com os dados guardados.',
  },
  {
    question: 'Quem conta no preço?',
    answer:
      'Só quem tem agenda ocupa vaga: cada profissional e dono(a) que também atende. A recepção e dono(a) que não atende não ocupam vaga e não têm limite. A clínica paga pelas vagas contratadas, ocupadas ou não, e um convite pendente para profissional ocupa vaga até ser aceito, vencer ou ser cancelado.',
  },
  {
    question: 'Como eu pago?',
    answer:
      'Por enquanto, por PIX. A fatura aparece em Meu plano e chega por e-mail. Depois de pagar, envie o comprovante pelo botão "Já paguei": enquanto o suporte confere, por até 2 dias úteis, a clínica continua funcionando normalmente.',
  },
  {
    question: 'Como cancelo? O que acontece com os meus dados?',
    answer:
      'Não há fidelidade. Quem é titular pede o cancelamento em Meu plano, informa o motivo e confirma com a senha. Ele vale no fim do período já pago, e até lá dá para desistir. Depois, a clínica fica 90 dias só para consulta, e nesse prazo quem é titular exporta tudo: pacientes, fichas, fotos, agenda e financeiro. Passados os 90 dias, os dados são eliminados, fora o que a lei obriga a guardar, como as faturas da assinatura.',
  },
  {
    question: 'Posso mudar a quantidade de vagas depois?',
    answer:
      'Pode, quando quiser, em Meu plano, pelo botão "Mudar quantidade". Só quem é titular muda; os outros donos e donas pedem a essa pessoa. Antes de confirmar, você vê quanto a fatura muda e a partir de quando. A vaga nova é cobrada pelo mês cheio, e a redução vale a partir do ciclo seguinte, sem devolução. A quantidade não fica abaixo das vagas em uso.',
  },
];

/** As perguntas frequentes, com uma resposta aberta por vez. */
export function FaqSection() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <SiteSection id="perguntas" titleId="h-faq" tone="gray">
      <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start lg:gap-16">
        <div className="flex flex-col gap-4 lg:w-[380px] lg:flex-none">
          <SiteTitle id="h-faq">Perguntas frequentes</SiteTitle>
          <p className="text-[16px] leading-[1.6] text-site-text lg:text-[18px]">
            O essencial sobre o teste, o preço, o pagamento e os seus dados.
          </p>
          <TrialLink className="mt-2 self-start max-lg:hidden" />
        </div>
        <div className="min-w-0 flex-1 rounded-[18px] border border-surface-border bg-surface px-4 py-1 lg:px-7 lg:py-1.5">
          {QUESTIONS.map(({ question, answer }, index) => {
            const isOpen = open === index;
            const buttonId = `faq-pergunta-${index}`;
            const answerId = `faq-resposta-${index}`;
            return (
              <div key={question} className="border-b border-surface-border">
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                    onClick={() => setOpen(isOpen ? null : index)}
                    className="flex min-h-16 w-full items-center gap-4 py-3.5 text-left font-heading text-[16px] leading-[1.35] font-semibold hover:text-site-link lg:min-h-[72px] lg:text-[18px]"
                  >
                    <span className="flex-1">{question}</span>
                    <span className="flex size-8 flex-none items-center justify-center rounded-full border border-site-line text-site-link">
                      <Icon
                        name={isOpen ? 'minus' : 'plus'}
                        size={16}
                        strokeWidth={2}
                      />
                    </span>
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={answerId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="pb-[22px] text-[16px] leading-[1.65] text-site-text lg:pr-12"
                  >
                    {answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </SiteSection>
  );
}
