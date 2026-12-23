import { Link } from 'react-router';
import { BrandMark } from '@/components/brand';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SITE_PATH } from '@/lib/navigation/entry-paths';

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'calendar',
    title: 'Agenda com link público',
    text: 'As pacientes pedem o horário pelo link e você aprova.',
  },
  {
    icon: 'document',
    title: 'Ficha, fotos e termos',
    text: 'Anamnese, evolução e o antes e depois de cada paciente.',
  },
  {
    icon: 'store',
    title: 'Caixa, pacotes e comissões',
    text: 'Cobrança, sessões que faltam e o que cada profissional ganha.',
  },
  {
    icon: 'whatsapp',
    title: 'Confirmações pelo WhatsApp',
    text: 'Lembretes e parabéns com um toque, sem copiar e colar.',
  },
];

/** O painel azul do cadastro. Nas telas estreitas, só o alto dele. */
export function SignupPromo() {
  return (
    <aside
      aria-label="Sobre a DaskClinic"
      className="flex flex-col gap-4 bg-[image:linear-gradient(165deg,var(--promo-start)_0%,var(--promo-middle)_45%,var(--promo-end)_100%)] px-5 py-5 text-promo-text md:px-8 lg:max-w-[600px] lg:flex-[1_1_440px] lg:gap-[30px] lg:px-11 lg:pt-9 lg:pb-8"
    >
      <Link
        to={SITE_PATH}
        aria-label="DaskClinic: ir para o site"
        className="flex items-center gap-2.5 self-start text-promo-text no-underline outline-promo-text"
      >
        <BrandMark className="size-[38px] rounded-lg bg-promo-text text-xl text-promo-end" />
        <span className="font-heading text-[21px] font-semibold">
          DaskClinic
        </span>
      </Link>
      <div className="flex flex-col gap-3 lg:mt-5 lg:gap-4">
        <p className="inline-flex items-center gap-2 self-start rounded-full bg-promo-text px-3.5 py-[7px] text-sm font-semibold text-promo-middle">
          <Icon name="gift" size={17} strokeWidth={2} />7 dias grátis, sem
          cartão
        </p>
        <h2 className="font-heading text-[22px] leading-[1.25] font-semibold lg:text-[31px]">
          A agenda, a ficha e o caixa da sua clínica de estética num lugar só.
        </h2>
        <p className="text-base leading-[1.55] max-lg:hidden">
          A recepção marca e cobra, quem atende registra, e quem é titular
          acompanha os números do dia. No computador e no celular.
        </p>
      </div>
      <ul className="flex flex-col gap-4 max-lg:hidden">
        {BENEFITS.map(({ icon, title, text }) => (
          <li key={title} className="flex items-start gap-3.5">
            <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-promo-text/14">
              <Icon name={icon} size={20} />
            </span>
            <span className="flex flex-col gap-0.5">
              <strong className="text-[15px] font-semibold">{title}</strong>
              <span className="text-sm leading-normal">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-auto flex items-start gap-2.5 border-t border-promo-text/30 pt-[18px] text-[13px] leading-normal max-lg:hidden">
        <Icon name="shield" />
        Cada clínica só vê os próprios dados. As fichas são dados de saúde e
        seguem a LGPD.
      </p>
    </aside>
  );
}
