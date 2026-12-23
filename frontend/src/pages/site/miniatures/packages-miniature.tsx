import { MiniSide, MiniTop } from './miniature-parts';

export function PackagesDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura do pacote de Mariana Alves: drenagem linfática, 6 de 10 sessões restantes, validade até 01/04/2027, as sessões feitas e marcadas e o pagamento de R$ 1.500,00 no PIX."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="funnel" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-center gap-[10px]">
            <span className="mini-avatar w-[34px] h-[34px] bg-[#e4dcf7] text-[#43307a] text-[14px]">
              MA
            </span>
            <span className="flex flex-col gap-[2px] flex-1">
              <span className="mini-title">Pacote de Mariana Alves</span>
              <span className="mini-note">
                Drenagem linfática · 10 sessões · comprado em 02/12/2026
              </span>
            </span>
            <span className="mini-button">Abrir ficha</span>
          </div>
          <div className="mini-tabs">
            <span>Orçamentos</span>
            <span>Funil</span>
            <span className="mini-tab-current">Pacotes</span>
            <span>Dinheiro parado</span>
          </div>
          <div className="flex gap-[8px]">
            <div className="mini-card border-t-[3px] border-t-[#6d28d9] p-[10px_12px] flex flex-col gap-[6px] flex-1 min-w-0">
              <span className="mini-label">Saldo do pacote</span>
              <span className="flex items-baseline gap-[6px]">
                <span className="font-semibold text-[28px] leading-[1] font-heading">
                  6
                </span>
                <span className="text-[11.5px] text-[#344054]">
                  de 10 sessões restantes
                </span>
              </span>
              <span className="flex h-[7px] rounded-full overflow-hidden bg-[#e1e4e8]">
                <span className="w-[40%] bg-[#15803d]" />
                <span className="w-[20%] bg-[#64b5f6]" />
              </span>
              <span className="mini-note">
                4 feitas · 2 marcadas · 4 para marcar
              </span>
            </div>
            <div className="mini-card border-t-[3px] border-t-[#344054] p-[10px_12px] flex flex-col gap-[5px] flex-1 min-w-0">
              <span className="mini-label">Validade</span>
              <span className="flex items-baseline gap-[6px]">
                <span className="font-semibold text-[20px] leading-[1] font-heading">
                  01/04/2027
                </span>
                <span className="mini-note">faltam 114 dias</span>
              </span>
              <span className="mini-note text-[#3d4250]">
                Dá tempo: 6 sessões, no ritmo de uma a cada 7 dias, terminam
                antes de vencer.
              </span>
            </div>
            <div className="mini-card border-t-[3px] border-t-[#15803d] p-[10px_12px] flex flex-col gap-[5px] flex-1 min-w-0">
              {[
                ['mini-label', 'Próxima sessão'],
                [
                  'font-semibold text-[16px] leading-[1.1] font-heading',
                  'qui 10/12, 10:00',
                ],
                ['mini-note', 'Com Carla Souza'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-[1.5fr_1fr] gap-[10px] flex-1 min-h-0">
            <div className="mini-card p-[9px_10px] flex flex-col gap-[3px] overflow-hidden">
              <span className="flex items-baseline gap-[6px] mb-[3px]">
                <span className="mini-subtitle flex-1">Sessões</span>
                <span className="mini-note">
                  valor de cada sessão no pacote: R$ 150,00
                </span>
              </span>
              {[
                [
                  'bg-[#f9fafb]',
                  '1ª',
                  'bg-[#dcfce7] text-[#166534]',
                  'Feita',
                  'qua 02/12 · Carla Souza',
                ],
                [
                  'bg-[#f9fafb]',
                  '2ª',
                  'bg-[#dcfce7] text-[#166534]',
                  'Feita',
                  'qui 03/12 · Carla Souza',
                ],
                [
                  'bg-[#f9fafb]',
                  '3ª',
                  'bg-[#dcfce7] text-[#166534]',
                  'Feita',
                  'sex 04/12 · Carla Souza',
                ],
                [
                  'bg-[#f9fafb]',
                  '4ª',
                  'bg-[#dcfce7] text-[#166534]',
                  'Feita',
                  'seg 07/12 · Carla Souza',
                ],
                [
                  'bg-[#ffffff]',
                  '5ª',
                  'bg-[#dbeafe] text-[#1e40af]',
                  'Marcada',
                  'qui 10/12, 10:00 · Carla Souza',
                ],
                [
                  'bg-[#ffffff]',
                  '6ª',
                  'bg-[#dbeafe] text-[#1e40af]',
                  'Marcada',
                  'ter 15/12, 10:00 · Carla Souza',
                ],
              ].map(([style, text, style2, text2, text3], index) => (
                <div
                  key={index}
                  className={`flex items-center gap-[8px] p-[4px_7px] rounded-[7px] ${style}`}
                >
                  <span className="text-[10.5px] text-[#475467] w-[18px]">
                    {text}
                  </span>
                  <span
                    className={`mini-chip w-[68px] justify-center ${style2}`}
                  >
                    {text2}
                  </span>
                  <span className="flex-1 text-[11px] text-[#1a1a2e]">
                    {text3}
                  </span>
                </div>
              ))}
              <div className="flex items-center gap-[8px] p-[4px_7px] rounded-[7px] bg-[#ffffff]">
                {[
                  ['text-[10.5px] text-[#475467] w-[18px]', '7ª'],
                  [
                    'mini-chip bg-[#f2f4f7] text-[#344054] w-[68px] justify-center',
                    'Para marcar',
                  ],
                  ['flex-1 text-[11px] text-[#475467]', 'Ainda sem data'],
                  ['text-[10.5px] text-[#1565c0] underline', 'Marcar'],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </div>
            </div>
            <div className="mini-card p-[10px_12px] flex flex-col gap-[6px]">
              <span className="mini-subtitle">Pagamento</span>
              <span className="flex items-center gap-[6px]">
                <span className="mini-figure">R$ 1.500,00</span>
                <span className="mini-chip bg-[#dcfce7] text-[#166534]">
                  Pago
                </span>
              </span>
              <span className="mini-note">
                Pago em 02/12/2026 no PIX · veio do orçamento ORC-0131
              </span>
              <span className="text-[10.5px] leading-[1.4] text-[#3d4250] border-t border-t-[#e1e4e8] pt-[6px]">
                Carla recebe R$ 60,00 por sessão feita (40% de R$ 150,00). Até
                agora: R$ 240,00.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PackagesPhoneMiniature() {
  return (
    <div
      className="mini-window h-[auto] flex flex-col"
      role="img"
      aria-label="Miniatura do pacote de Mariana Alves no celular: 6 de 10 sessões restantes, validade até 01/04/2027 e as sessões feitas e marcadas."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="flex items-center gap-[8px]">
            <span className="mini-avatar w-[30px] h-[30px] bg-[#e4dcf7] text-[#43307a] text-[12px]">
              MA
            </span>
            <span className="flex flex-col gap-[1px]">
              <span className="font-semibold text-[14px] leading-[normal] font-heading">
                Pacote de Mariana Alves
              </span>
              <span className="mini-note">Drenagem linfática · 10 sessões</span>
            </span>
          </div>
          <div className="mini-card border-t-[3px] border-t-[#6d28d9] p-[10px_12px] flex flex-col gap-[6px] flex-1 min-w-0">
            <span className="mini-label">Saldo do pacote</span>
            <span className="flex items-baseline gap-[6px]">
              <span className="font-semibold text-[24px] leading-[1] font-heading">
                6
              </span>
              <span className="text-[11.5px] text-[#344054]">
                de 10 sessões restantes
              </span>
            </span>
            <span className="flex h-[7px] rounded-full overflow-hidden bg-[#e1e4e8]">
              <span className="w-[40%] bg-[#15803d]" />
              <span className="w-[20%] bg-[#64b5f6]" />
            </span>
            <span className="mini-note">
              4 feitas · 2 marcadas · 4 para marcar
            </span>
          </div>
          <div className="mini-card p-[8px_10px] flex gap-[8px] items-center">
            {[
              ['mini-label flex-1', 'Validade'],
              [
                'font-semibold text-[13px] leading-[normal] font-heading',
                '01/04/2027',
              ],
              ['mini-note', 'faltam 114 dias'],
            ].map(([style, text], index) => (
              <span key={index} className={` ${style}`}>
                {text}
              </span>
            ))}
          </div>
          <div className="mini-card p-[8px] flex flex-col gap-[2px]">
            {[
              [
                'bg-[#f9fafb]',
                '3ª',
                'bg-[#dcfce7] text-[#166534]',
                'Feita',
                'sex 04/12 · Carla Souza',
              ],
              [
                'bg-[#f9fafb]',
                '4ª',
                'bg-[#dcfce7] text-[#166534]',
                'Feita',
                'seg 07/12 · Carla Souza',
              ],
              [
                'bg-[#ffffff]',
                '5ª',
                'bg-[#dbeafe] text-[#1e40af]',
                'Marcada',
                'qui 10/12, 10:00 · Carla Souza',
              ],
              [
                'bg-[#ffffff]',
                '6ª',
                'bg-[#dbeafe] text-[#1e40af]',
                'Marcada',
                'ter 15/12, 10:00 · Carla Souza',
              ],
            ].map(([style, text, style2, text2, text3], index) => (
              <div
                key={index}
                className={`flex items-center gap-[8px] p-[4px_7px] rounded-[7px] ${style}`}
              >
                <span className="text-[10.5px] text-[#475467] w-[18px]">
                  {text}
                </span>
                <span className={`mini-chip w-[68px] justify-center ${style2}`}>
                  {text2}
                </span>
                <span className="flex-1 text-[11px] text-[#1a1a2e]">
                  {text3}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-[8px] p-[4px_7px] rounded-[7px] bg-[#ffffff]">
              {[
                ['text-[10.5px] text-[#475467] w-[18px]', '7ª'],
                [
                  'mini-chip bg-[#f2f4f7] text-[#344054] w-[68px] justify-center',
                  'Para marcar',
                ],
                ['flex-1 text-[11px] text-[#475467]', 'Ainda sem data'],
                ['text-[10.5px] text-[#1565c0] underline', 'Marcar'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
