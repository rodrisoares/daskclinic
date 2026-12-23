import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function CommissionsDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura das comissões: R$ 2.152,50 a pagar para a Beatriz Melo, R$ 3.420,00 já pagos à Carla Souza e as regras de cada profissional em novembro."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="wallet" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Comissões</span>
              <span className="mini-note">
                Calculadas sobre o valor pago, já com desconto · terça, 8 de
                dezembro
              </span>
            </div>
            <div className="flex gap-[6px] flex-none">
              <span className="mini-button">Fluxo e resultado</span>
              <span className="mini-button mini-button-primary">
                <Icon name="pencil" size={12} strokeWidth={2} />
                Regras de comissão
              </span>
            </div>
          </div>
          <div className="flex gap-[8px]">
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#dc6803] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'A pagar agora'],
                ['mini-figure', 'R$ 2.152,50'],
                [
                  'mini-note',
                  'Beatriz Melo · comissão de novembro, venceu em 05/12',
                ],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
              <span className="mt-[3px]">
                <span className="mini-button mini-button-primary">
                  <Icon name="check" size={12} strokeWidth={2} />
                  Marcar como paga
                </span>
              </span>
            </div>
            {[
              [
                'border-t-[#15803d]',
                'Já paga',
                'R$ 3.420,00',
                'Carla Souza · novembro, paga em 05/12',
              ],
              [
                'border-t-[#1976d2]',
                'Dezembro até hoje',
                'R$ 856,00',
                'Em andamento · mais R$ 53,55 esperando os pacientes pagarem',
              ],
              [
                'border-t-[#b42318]',
                'Estorno em dezembro',
                '−R$ 63,00',
                'Beatriz Melo · cobrança em dobro de Renata Dias',
              ],
            ].map(([style, text, text2, text3], index) => (
              <div
                key={index}
                className={`mini-card flex-1 min-w-0 border-t-[3px] p-[9px_11px] flex flex-col gap-[3px] ${style}`}
              >
                <span className="mini-label">{text}</span>
                <span className="mini-figure">{text2}</span>
                <span className="mini-note">{text3}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-[6px] text-[11px] text-[#344054]">
            Período{' '}
            {[
              [
                'p-[4px_10px] rounded-full bg-[#e3f2fd] border-[1.5px] border-[#1976d2] text-[#0d3c78] font-semibold',
                'Novembro',
              ],
              [
                'p-[4px_10px] rounded-full border border-[#d0d5dd] font-medium',
                'Dezembro até hoje',
              ],
              ['text-[#475467]', 'Fechado em 30/11'],
            ].map(([style, text], index) => (
              <span key={index} className={` ${style}`}>
                {text}
              </span>
            ))}
          </div>
          <div className="flex gap-[8px]">
            <div className="mini-card p-[10px_12px] flex flex-col gap-[6px] flex-1 min-w-0">
              <div className="flex gap-[8px] items-start">
                {[
                  [
                    'mini-avatar w-[28px] h-[28px] bg-[#c3daf5] text-[#123e6b] text-[11px]',
                    'CS',
                  ],
                  [
                    'flex-1 min-w-0 text-[12px] font-semibold text-[#1565c0] underline pt-[6px]',
                    'Carla Souza',
                  ],
                  ['mini-chip bg-[#dcfce7] text-[#166534]', 'Paga em 05/12'],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </div>
              <span className="text-[10.5px] text-[#475467] leading-[1.35]">
                Todos os serviços 40%
              </span>
              <div className="flex items-baseline gap-[6px] flex-wrap">
                <span className="mini-figure text-[20px]">R$ 3.420,00</span>
                <span className="mini-note">sobre R$ 8.550,00 pagos</span>
              </div>
              <span className="h-[6px] rounded-full bg-[#1976d2]" />
              <span className="mini-note">42 atendimentos</span>
            </div>
            <div className="mini-card p-[10px_12px] flex flex-col gap-[6px] flex-1 min-w-0">
              <div className="flex gap-[8px] items-start">
                {[
                  [
                    'mini-avatar w-[28px] h-[28px] bg-[#d5f0e3] text-[#0b5a36] text-[11px]',
                    'BM',
                  ],
                  [
                    'flex-1 min-w-0 text-[12px] font-semibold text-[#1565c0] underline pt-[6px]',
                    'Beatriz Melo',
                  ],
                  ['mini-chip bg-[#fee4e2] text-[#b42318]', 'Venceu em 05/12'],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </div>
              <span className="text-[10.5px] text-[#475467] leading-[1.35]">
                Todos os serviços 35% · Preenchimento labial R$ 120,00 fixo
              </span>
              <div className="flex items-baseline gap-[6px] flex-wrap">
                <span className="mini-figure text-[20px]">R$ 2.152,50</span>
                <span className="mini-note">sobre R$ 6.900,00 pagos</span>
              </div>
              <span className="flex h-[6px] rounded-full overflow-hidden gap-[2px]">
                <span className="flex-[96] bg-[#1976d2]" />
                <span className="flex-[4] bg-[#b45309]" />
              </span>
              <span className="mini-note">
                38 atendimentos · R$ 105,00 esperando pagamento
              </span>
            </div>
            <div className="mini-card p-[10px_12px] flex gap-[8px] items-center flex-1 min-w-0 bg-[#f9fafb]">
              <span className="mini-avatar w-[28px] h-[28px] bg-[#f3c6da] text-[#6b1d45] text-[11px]">
                AL
              </span>
              <span className="flex flex-col gap-[1px]">
                <span className="text-[12px] font-semibold">Dra. Ana Lima</span>
                <span className="text-[10px] text-[#475467]">
                  Dono(a) que também atende · sem comissão
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CommissionsPhoneMiniature() {
  return (
    <div
      className="mini-window h-[470px] flex flex-col"
      role="img"
      aria-label="Miniatura das comissões no celular: R$ 2.152,50 a pagar à Beatriz Melo e R$ 3.420,00 já pagos à Carla Souza."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Comissões</span>
              <span className="mini-note">Novembro · sobre o valor pago</span>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-[7px]">
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#dc6803] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'A pagar agora'],
                ['mini-figure', 'R$ 2.152,50'],
                ['mini-note', 'Beatriz · venceu em 05/12'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#15803d] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'Já paga'],
                ['mini-figure', 'R$ 3.420,00'],
                ['mini-note', 'Carla · paga em 05/12'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
          </div>
          {[
            [
              'bg-[#c3daf5] text-[#123e6b]',
              'CS',
              'Carla Souza',
              'bg-[#dcfce7] text-[#166534]',
              'Paga',
              'Todos os serviços 40%',
              'R$ 3.420,00',
              'sobre R$ 8.550,00',
              '42 atendimentos',
            ],
            [
              'bg-[#d5f0e3] text-[#0b5a36]',
              'BM',
              'Beatriz Melo',
              'bg-[#fee4e2] text-[#b42318]',
              'Venceu',
              '35% · Preenchimento labial R$ 120,00 fixo',
              'R$ 2.152,50',
              'sobre R$ 6.900,00',
              '38 atendimentos',
            ],
          ].map(
            (
              [style, text, text2, style2, text3, text4, text5, text6, text7],
              index,
            ) => (
              <div
                key={index}
                className="mini-card p-[10px_12px] flex flex-col gap-[6px] flex-1 min-w-0"
              >
                <div className="flex gap-[8px] items-start">
                  <span
                    className={`mini-avatar w-[28px] h-[28px] text-[11px] ${style}`}
                  >
                    {text}
                  </span>
                  <span className="flex-1 min-w-0 text-[12px] font-semibold text-[#1565c0] underline pt-[6px]">
                    {text2}
                  </span>
                  <span className={`mini-chip ${style2}`}>{text3}</span>
                </div>
                <span className="text-[10.5px] text-[#475467] leading-[1.35]">
                  {text4}
                </span>
                <div className="flex items-baseline gap-[6px] flex-wrap">
                  <span className="mini-figure text-[18px]">{text5}</span>
                  <span className="mini-note">{text6}</span>
                </div>
                <span className="h-[6px] rounded-full bg-[#1976d2]" />
                <span className="mini-note">{text7}</span>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
