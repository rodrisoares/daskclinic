import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function ReportsDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura dos relatórios de dezembro até hoje: faturamento de R$ 11.840,00, 8,0% acima do mesmo período de novembro, 3 faltas e 16,7% de conversão das avaliações."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="chart" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Relatórios</span>
              <span className="mini-note">
                Dezembro até hoje · de 01/12 a 08/12/2026, comparado com 01 a
                08/11
              </span>
            </div>
            <div className="flex gap-[6px] flex-none">
              <span className="inline-flex border border-[#d0d5dd] rounded-[7px] overflow-hidden text-[11px]">
                <span className="p-[5px_9px] bg-[#e3f2fd] text-[#1565c0] font-semibold">
                  Dezembro até hoje
                </span>
                <span className="p-[5px_9px]">Novembro</span>
              </span>
              <span className="mini-button">
                <Icon name="download" size={12} strokeWidth={2} />
                Exportar
              </span>
            </div>
          </div>
          <div className="mini-tabs">
            <span className="mini-tab-current">Visão geral</span>
            {[
              'Faturamento',
              'Faltas e cancelamentos',
              'Pacientes',
              'Ocupação',
              'Ticket e serviços',
            ].map((text, index) => (
              <span key={index}>{text}</span>
            ))}
          </div>
          <div className="flex gap-[8px]">
            {(
              [
                [
                  'border-t-[#1976d2]',
                  'bg-[#dcfce7]',
                  'chart',
                  'Faturamento 8,0% acima',
                  'R$ 11.840,00 em 8 dias, contra R$ 10.960,00 de 01 a 08/11.',
                ],
                [
                  'border-t-[#dc6803]',
                  'bg-[#fef3c7]',
                  'alert',
                  'Faltas subindo',
                  '3 faltas (8,6%), contra 2 (6,5%) de 01 a 08/11.',
                ],
                [
                  'border-t-[#667085]',
                  'bg-[#f2f4f7]',
                  'calendar',
                  'Espaço na agenda da Beatriz',
                  '64% de ocupação, a menor da clínica.',
                ],
              ] as const
            ).map(([style, style2, icon, text, text2], index) => (
              <div
                key={index}
                className={`mini-card border-t-[3px] p-[8px_10px] flex gap-[8px] flex-1 min-w-0 ${style}`}
              >
                <span
                  className={`w-[22px] h-[22px] rounded-[6px] flex items-center justify-center flex-none text-[#344054] ${style2}`}
                >
                  <Icon name={icon} size={12} strokeWidth={2} />
                </span>
                <span className="flex flex-col gap-[2px]">
                  <span className="text-[11.5px] font-semibold">{text}</span>
                  <span className="text-[10px] leading-[1.35] text-[#3d4250]">
                    {text2}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="flex gap-[8px] flex-1 min-h-0">
            <div className="mini-card p-[10px_12px] flex flex-col gap-[5px] flex-1 min-w-0">
              {[
                ['text-[10px] font-semibold text-[#1565c0]', 'Faturamento'],
                [
                  'font-semibold text-[12px] leading-[1.25] font-heading',
                  'Quanto entrou?',
                ],
                ['mini-figure text-[22px]', 'R$ 11.840,00'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
              <span className="mini-note">
                <span className="text-[#067647]">
                  +8,0% sobre 01 a 08/11 (R$ 10.960,00)
                </span>
              </span>
              <div className="mt-auto flex flex-col gap-[4px]">
                <div className="flex items-end gap-[12px] h-[120px] border-b border-b-[#d0d5dd] p-[0_6px]">
                  {[
                    'h-[101px] bg-[#4f95e6]',
                    'h-[110px] bg-[#4f95e6]',
                    'h-[116px] bg-[#4f95e6]',
                    'h-[28px] bg-[image:repeating-linear-gradient(135deg,#1976D2_0_3px,#BBDEFB_3px_6px)] border border-[#1976d2]',
                  ].map((style, index) => (
                    <span
                      key={index}
                      className="flex-1 flex flex-col items-center justify-end h-full"
                    >
                      <span
                        className={`w-full max-w-[30px] rounded-[3px_3px_0_0] ${style}`}
                      />
                    </span>
                  ))}
                </div>
                <div className="flex gap-[12px] p-[0_6px]">
                  {['Set', 'Out', 'Nov', 'Dez'].map((text, index) => (
                    <span
                      key={index}
                      className="flex-1 text-center text-[9.5px] text-[#475467]"
                    >
                      {text}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {[
              [
                'Faltas e cancelamentos',
                'Quantas pacientes faltaram?',
                '3 · 8,6%',
                'e 2 cancelamentos, 1 em cima da hora',
                'Carla',
                '16,7%',
                'Beatriz',
                'w-[55%]',
                '9,1%',
                'Dra. Ana',
                'w-[1%]',
                '0,0%',
              ],
              [
                'Conversão das avaliações',
                'Quantas avaliações viraram procedimento?',
                '16,7%',
                '2 aprovados de 12 avaliações',
                'Avaliações',
                '12',
                'Orçamentos',
                'w-[58%]',
                '7',
                'Aprovados',
                'w-[17%]',
                '2',
              ],
            ].map(
              (
                [
                  text,
                  text2,
                  text3,
                  text4,
                  text5,
                  text6,
                  text7,
                  style,
                  text8,
                  text9,
                  style2,
                  text10,
                ],
                index,
              ) => (
                <div
                  key={index}
                  className="mini-card p-[10px_12px] flex flex-col gap-[5px] flex-1 min-w-0"
                >
                  <span className="text-[10px] font-semibold text-[#1565c0]">
                    {text}
                  </span>
                  <span className="font-semibold text-[12px] leading-[1.25] font-heading">
                    {text2}
                  </span>
                  <span className="mini-figure text-[22px]">{text3}</span>
                  <span className="mini-note">{text4}</span>
                  <div className="mt-auto flex flex-col gap-[4px]">
                    <div className="flex items-center gap-[6px] text-[10px] text-[#344054]">
                      <span className="w-[62px]">{text5}</span>
                      <span className="flex-1 h-[6px] bg-[#f0f2f5] rounded-full overflow-hidden">
                        <span className="block h-full w-full bg-[#1976d2]" />
                      </span>
                      <span className="w-[36px] text-right text-[#1a1a2e]">
                        {text6}
                      </span>
                    </div>
                    <div className="flex items-center gap-[6px] text-[10px] text-[#344054]">
                      <span className="w-[62px]">{text7}</span>
                      <span className="flex-1 h-[6px] bg-[#f0f2f5] rounded-full overflow-hidden">
                        <span
                          className={`block h-full bg-[#1976d2] ${style}`}
                        />
                      </span>
                      <span className="w-[36px] text-right text-[#1a1a2e]">
                        {text8}
                      </span>
                    </div>
                    <div className="flex items-center gap-[6px] text-[10px] text-[#344054]">
                      <span className="w-[62px]">{text9}</span>
                      <span className="flex-1 h-[6px] bg-[#f0f2f5] rounded-full overflow-hidden">
                        <span
                          className={`block h-full bg-[#1976d2] ${style2}`}
                        />
                      </span>
                      <span className="w-[36px] text-right text-[#1a1a2e]">
                        {text10}
                      </span>
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReportsPhoneMiniature() {
  return (
    <div
      className="mini-window h-[470px] flex flex-col"
      role="img"
      aria-label="Miniatura dos relatórios no celular: faturamento de R$ 11.840,00 em dezembro até hoje, 3 faltas e 16,7% de conversão."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Relatórios</span>
              <span className="mini-note">
                Dezembro até hoje, contra 01 a 08/11
              </span>
            </div>
          </div>
          <div className="mini-card p-[10px_12px] flex flex-col gap-[5px] flex-1 min-w-0">
            {[
              ['text-[10px] font-semibold text-[#1565c0]', 'Faturamento'],
              [
                'font-semibold text-[12px] leading-[1.25] font-heading',
                'Quanto entrou?',
              ],
              ['mini-figure text-[22px]', 'R$ 11.840,00'],
            ].map(([style, text], index) => (
              <span key={index} className={` ${style}`}>
                {text}
              </span>
            ))}
            <span className="mini-note">
              <span className="text-[#067647]">+8,0% sobre 01 a 08/11</span>
            </span>
            <div className="mt-auto flex flex-col gap-[4px]">
              <div className="flex items-end gap-[12px] h-[70px] border-b border-b-[#d0d5dd] p-[0_6px]">
                {[
                  'h-[58px] bg-[#4f95e6]',
                  'h-[62px] bg-[#4f95e6]',
                  'h-[66px] bg-[#4f95e6]',
                  'h-[16px] bg-[image:repeating-linear-gradient(135deg,#1976D2_0_3px,#BBDEFB_3px_6px)] border border-[#1976d2]',
                ].map((style, index) => (
                  <span
                    key={index}
                    className="flex-1 flex flex-col items-center justify-end h-full"
                  >
                    <span
                      className={`w-full max-w-[30px] rounded-[3px_3px_0_0] ${style}`}
                    />
                  </span>
                ))}
              </div>
              <div className="flex gap-[12px] p-[0_6px]">
                {['Set', 'Out', 'Nov', 'Dez'].map((text, index) => (
                  <span
                    key={index}
                    className="flex-1 text-center text-[9.5px] text-[#475467]"
                  >
                    {text}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-[7px]">
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#dc6803] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'Faltas'],
                ['mini-figure', '3 · 8,6%'],
                ['mini-note', 'contra 2 (6,5%)'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#1976d2] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'Conversão'],
                ['mini-figure', '16,7%'],
                ['mini-note', '2 de 12 avaliações'],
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
