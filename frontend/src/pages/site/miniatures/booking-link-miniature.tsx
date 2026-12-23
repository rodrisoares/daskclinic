import { Icon } from '@/components/icon';

export function BookingLinkDesktopMiniature() {
  return (
    <div
      className="h-[520px] rounded-[14px] bg-[image:linear-gradient(160deg,#E3EEFA,#F0F2F5)] border border-[#c9d1dc] flex flex-col items-center gap-[14px] p-[16px] font-sans text-[#1a1a2e] text-left"
      role="img"
      aria-label="Miniatura do link público no celular: a página da Clínica Modelo com os serviços para agendar online e o primeiro passo do agendamento, a escolha do serviço."
    >
      <span className="inline-flex items-center gap-[6px] h-[28px] p-[0_12px] rounded-full bg-[#ffffff] border border-[#d0d5dd] text-[12px] text-[#344054]">
        <Icon name="lock" size={12} strokeWidth={2} />
        daskclinic.com.br/clinica-modelo
      </span>
      <div className="flex gap-[28px] items-start">
        <div className="w-[240px] h-[438px] flex-none border-[7px] border-[#0d2b52] rounded-[30px] bg-[#ffffff] overflow-hidden flex flex-col shadow-[0_18px_36px_-14px_rgba(13,43,82,0.35)]">
          <div className="h-[54px] bg-[#e3f2fd] flex-none" />
          <div className="p-[0_14px_12px] flex flex-col gap-[6px] -mt-[24px]">
            {[
              [
                'w-[46px] h-[46px] rounded-full border-[3px] border-[#ffffff] bg-[#1976d2] text-[#ffffff] flex items-center justify-center font-bold text-[15px] leading-[normal] font-heading',
                'CM',
              ],
              [
                'font-semibold text-[15px] leading-[1.2] font-heading',
                'Clínica Modelo',
              ],
              ['mini-note', 'Estética facial e corporal · Centro, São Paulo'],
            ].map(([style, text], index) => (
              <span key={index} className={` ${style}`}>
                {text}
              </span>
            ))}
            <div className="grid grid-cols-[repeat(3,1fr)] gap-[5px] mt-[2px]">
              {(
                [
                  ['whatsapp', 'WhatsApp'],
                  ['instagram', 'Instagram'],
                  ['pin', 'Como chegar'],
                ] as const
              ).map(([icon, text], index) => (
                <span
                  key={index}
                  className="border border-[#e1e4e8] rounded-[8px] p-[5px_2px] flex flex-col items-center gap-[2px] text-[9.5px] font-semibold text-[#1a1a2e]"
                >
                  <span className="text-[#1565c0] flex">
                    <Icon name={icon} size={13} strokeWidth={2} />
                  </span>
                  {text}
                </span>
              ))}
            </div>
          </div>
          <div className="h-[6px] bg-[#f0f2f5] flex-none" />
          <div className="p-[10px_14px] flex flex-col gap-[6px] flex-1">
            <span className="font-semibold text-[13px] leading-[normal] font-heading">
              Agende online
            </span>
            <span className="mini-note">
              Escolha um serviço para ver os horários livres.
            </span>
            {[
              ['Avaliação facial', '30 min · R$ 150,00'],
              ['Avaliação corporal', '30 min · Gratuita'],
              ['Limpeza de pele', '60 min · R$ 180,00'],
            ].map(([text, text2], index) => (
              <span
                key={index}
                className="border border-[#e1e4e8] rounded-[9px] p-[6px_9px] flex items-center"
              >
                <span className="flex-1 flex flex-col">
                  <span className="text-[11.5px] font-semibold">{text}</span>
                  <span className="text-[10px] text-[#475467]">{text2}</span>
                </span>
                <span className="text-[#475467] flex">
                  <Icon name="chevronRight" size={12} strokeWidth={2} />
                </span>
              </span>
            ))}
          </div>
          <div className="p-[8px_12px_12px] border-t border-t-[#e1e4e8]">
            <span className="h-[32px] rounded-[9px] bg-[#1976d2] text-[#ffffff] text-[12px] font-semibold flex items-center justify-center">
              Agendar horário
            </span>
          </div>
        </div>
        <div className="w-[240px] h-[438px] flex-none border-[7px] border-[#0d2b52] rounded-[30px] bg-[#ffffff] overflow-hidden flex flex-col shadow-[0_18px_36px_-14px_rgba(13,43,82,0.35)]">
          <div className="p-[10px_12px_8px] flex flex-col gap-[5px] border-b border-b-[#e1e4e8]">
            <span className="flex items-center gap-[6px] text-[11.5px] font-semibold">
              <Icon name="chevronLeft" size={12} strokeWidth={2} />
              Clínica Modelo
              <span className="ml-auto w-[22px] h-[22px] rounded-full bg-[#1976d2] text-[#ffffff] text-[9px] flex items-center justify-center">
                CM
              </span>
            </span>
            <span className="text-[10px] text-[#475467]">Passo 1 de 4</span>
            <span className="font-semibold text-[14px] leading-[1.25] font-heading">
              Qual serviço você quer agendar?
            </span>
            <span className="grid grid-cols-[repeat(4,1fr)] gap-[3px]">
              {[
                'bg-[#1976d2]',
                'bg-[#e1e4e8]',
                'bg-[#e1e4e8]',
                'bg-[#e1e4e8]',
              ].map((style, index) => (
                <span
                  key={index}
                  className={`h-[3px] rounded-[2px] ${style}`}
                />
              ))}
            </span>
          </div>
          <div className="p-[10px_12px] flex flex-col gap-[6px] bg-[#f0f2f5] flex-1">
            <span className="text-[10px] text-[#475467]">
              Estes são os serviços que a clínica liberou para agendar online.
            </span>
            <span className="bg-[#e3f2fd] border-[2px] border-[#1976d2] rounded-[10px] p-[7px_9px] flex items-center gap-[6px]">
              <span className="flex-1 flex flex-col gap-[1px]">
                {[
                  ['text-[11.5px] font-semibold', 'Avaliação facial'],
                  ['text-[10px] text-[#475467]', '30 min · R$ 150,00'],
                  [
                    'text-[9.5px] text-[#344054]',
                    'Descontada se você fizer o procedimento',
                  ],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </span>
              <span className="w-[14px] h-[14px] rounded-full flex-none bg-[#1976d2] border-[3px] border-[#ffffff] shadow-[0_0_0_1.5px_#1976D2]" />
            </span>
            {[
              ['Avaliação corporal', '30 min · Gratuita'],
              ['Limpeza de pele', '60 min · R$ 180,00'],
              ['Drenagem linfática', '50 min · Valor informado pela clínica'],
            ].map(([text, text2], index) => (
              <span
                key={index}
                className="bg-[#ffffff] border border-[#e1e4e8] rounded-[10px] p-[7px_9px] flex items-center gap-[6px]"
              >
                <span className="flex-1 flex flex-col gap-[1px]">
                  <span className="text-[11.5px] font-semibold">{text}</span>
                  <span className="text-[10px] text-[#475467]">{text2}</span>
                </span>
                <span className="w-[14px] h-[14px] rounded-full flex-none border-[1.5px] border-[#868e96]" />
              </span>
            ))}
          </div>
          <div className="p-[8px_12px_12px] border-t border-t-[#e1e4e8]">
            <span className="h-[32px] rounded-[9px] bg-[#1976d2] text-[#ffffff] text-[12px] font-semibold flex items-center justify-center">
              Continuar
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BookingLinkPhoneMiniature() {
  return (
    <div
      className="rounded-[14px] bg-[image:linear-gradient(160deg,#E3EEFA,#F0F2F5)] border border-[#c9d1dc] flex flex-col items-center gap-[12px] p-[14px] font-sans text-[#1a1a2e] text-left"
      role="img"
      aria-label="Miniatura do link público no celular: a página da Clínica Modelo com os serviços para agendar online."
    >
      <span className="inline-flex items-center gap-[6px] h-[26px] p-[0_10px] rounded-full bg-[#ffffff] border border-[#d0d5dd] text-[11px] text-[#344054]">
        <Icon name="lock" size={12} strokeWidth={2} />
        daskclinic.com.br/clinica-modelo
      </span>
      <div className="w-[236px] h-[392px] flex-none border-[7px] border-[#0d2b52] rounded-[30px] bg-[#ffffff] overflow-hidden flex flex-col shadow-[0_18px_36px_-14px_rgba(13,43,82,0.35)]">
        <div className="h-[54px] bg-[#e3f2fd] flex-none" />
        <div className="p-[0_14px_12px] flex flex-col gap-[6px] -mt-[24px]">
          {[
            [
              'w-[46px] h-[46px] rounded-full border-[3px] border-[#ffffff] bg-[#1976d2] text-[#ffffff] flex items-center justify-center font-bold text-[15px] leading-[normal] font-heading',
              'CM',
            ],
            [
              'font-semibold text-[15px] leading-[1.2] font-heading',
              'Clínica Modelo',
            ],
            ['mini-note', 'Estética facial e corporal · Centro, São Paulo'],
          ].map(([style, text], index) => (
            <span key={index} className={` ${style}`}>
              {text}
            </span>
          ))}
          <div className="grid grid-cols-[repeat(3,1fr)] gap-[5px] mt-[2px]">
            {(
              [
                ['whatsapp', 'WhatsApp'],
                ['instagram', 'Instagram'],
                ['pin', 'Como chegar'],
              ] as const
            ).map(([icon, text], index) => (
              <span
                key={index}
                className="border border-[#e1e4e8] rounded-[8px] p-[5px_2px] flex flex-col items-center gap-[2px] text-[9.5px] font-semibold text-[#1a1a2e]"
              >
                <span className="text-[#1565c0] flex">
                  <Icon name={icon} size={13} strokeWidth={2} />
                </span>
                {text}
              </span>
            ))}
          </div>
        </div>
        <div className="h-[6px] bg-[#f0f2f5] flex-none" />
        <div className="p-[10px_14px] flex flex-col gap-[6px] flex-1">
          <span className="font-semibold text-[13px] leading-[normal] font-heading">
            Agende online
          </span>
          <span className="mini-note">
            Escolha um serviço para ver os horários livres.
          </span>
          {[
            ['Avaliação facial', '30 min · R$ 150,00'],
            ['Avaliação corporal', '30 min · Gratuita'],
            ['Limpeza de pele', '60 min · R$ 180,00'],
          ].map(([text, text2], index) => (
            <span
              key={index}
              className="border border-[#e1e4e8] rounded-[9px] p-[6px_9px] flex items-center"
            >
              <span className="flex-1 flex flex-col">
                <span className="text-[11.5px] font-semibold">{text}</span>
                <span className="text-[10px] text-[#475467]">{text2}</span>
              </span>
              <span className="text-[#475467] flex">
                <Icon name="chevronRight" size={12} strokeWidth={2} />
              </span>
            </span>
          ))}
        </div>
        <div className="p-[8px_12px_12px] border-t border-t-[#e1e4e8]">
          <span className="h-[32px] rounded-[9px] bg-[#1976d2] text-[#ffffff] text-[12px] font-semibold flex items-center justify-center">
            Agendar horário
          </span>
        </div>
      </div>
    </div>
  );
}
