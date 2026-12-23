import { Miniature } from './miniatures/miniatures';
import { EnterLink, TrialLink } from './site-links';
import { CheckItem, SiteWidth } from './site-parts';

const PROMISES = [
  '7 dias grátis, sem cartão',
  'Tudo liberado no teste',
  'Sem fidelidade',
];

export function HeroSection() {
  return (
    <section
      aria-labelledby="h-abertura"
      className="bg-linear-to-b from-white to-[#f5f8fc] pt-9 pb-11 lg:pt-[72px] lg:pb-[88px]"
    >
      <SiteWidth className="flex flex-col gap-8 xl:flex-row xl:items-center xl:gap-14">
        <div className="flex min-w-0 flex-1 flex-col gap-[18px] lg:gap-[26px]">
          <h1
            id="h-abertura"
            className="font-heading text-[36px] leading-[1.12] font-semibold tracking-[-1px] text-site-navy lg:text-[54px] lg:leading-[1.08] lg:tracking-[-1.6px]"
          >
            Da avaliação ao caixa, a sua clínica de estética num sistema só.
          </h1>
          <p className="max-w-[560px] text-[17px] leading-[1.55] text-site-text lg:text-[20px]">
            Agenda, link para a paciente marcar, ficha com fotos, financeiro,
            pacotes e comissões. E um painel que mostra, em reais, os
            orçamentos, retornos e pacotes que ainda podem virar atendimento. No
            computador e no celular.
          </p>
          <div className="flex flex-col gap-3 md:flex-row">
            <TrialLink size="lg" />
            <EnterLink variant="secondary" size="lg" className="md:px-5" />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[14px] text-label lg:gap-x-[22px] lg:gap-y-2.5 lg:text-[15px]">
            {PROMISES.map((promise) => (
              <CheckItem
                key={promise}
                iconClassName="mt-0 text-[#067647]"
                className="items-center gap-[7px] leading-[normal]"
              >
                {promise}
              </CheckItem>
            ))}
          </ul>
        </div>
        <figure className="flex w-full flex-col gap-3 xl:w-[600px] xl:flex-none">
          <Miniature name="home" />
          <figcaption className="text-[13px] leading-normal text-subtle">
            A tela Início da Clínica Modelo, a clínica de exemplo do sistema,
            com dados fictícios.
          </figcaption>
        </figure>
      </SiteWidth>
    </section>
  );
}
