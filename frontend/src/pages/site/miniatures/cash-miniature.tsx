import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function CashDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura do caixa de hoje: R$ 300,00 esperados na gaveta, R$ 1.470,00 recebidos, R$ 230,00 de saídas e o movimento do dia com cada recebimento."
    >
      <MiniTop person="FL" />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="wallet" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Caixa de hoje</span>
              <span className="mini-note">
                Terça, 8 de dezembro · aberto às 08:02 por Fernanda Lopes com R$
                200,00 de troco
              </span>
            </div>
            <div className="flex gap-[6px] flex-none">
              {(
                [
                  ['', 'arrowUp', 'Retirada'],
                  ['', 'arrowDown', 'Reforço'],
                  ['mini-button-primary', 'lock', 'Fechar o caixa'],
                ] as const
              ).map(([style, icon, text], index) => (
                <span key={index} className={`mini-button ${style}`}>
                  <Icon name={icon} size={12} strokeWidth={2} />
                  {text}
                </span>
              ))}
            </div>
          </div>
          <div className="flex gap-[8px]">
            {[
              [
                'border-t-[#1976d2]',
                'Dinheiro esperado na gaveta',
                'R$ 300,00',
                'R$ 200,00 de troco + R$ 150,00 recebidos − R$ 50,00 de retirada',
              ],
              [
                'border-t-[#15803d]',
                'Recebido hoje',
                'R$ 1.470,00',
                '4 recebimentos · taxas de cartão R$ 63,75',
              ],
              [
                'border-t-[#b42318]',
                'Saídas',
                'R$ 230,00',
                'estorno R$ 180,00 + retirada R$ 50,00',
              ],
              [
                'border-t-[#dc6803]',
                'Ficou para depois',
                '1',
                'Renata Dias, aguardando a Dra. Ana aprovar o desconto',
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
          <div className="grid grid-cols-[1.45fr_1fr] gap-[10px] flex-1 min-h-0">
            <div className="mini-card p-[9px_12px] flex flex-col overflow-hidden">
              <span className="mini-subtitle mb-[4px]">Movimento do dia</span>
              {(
                [
                  [
                    '08:02',
                    'bg-[#f2f4f7] text-[#344054]',
                    'lock',
                    'Abertura do caixa',
                    'Troco inicial em dinheiro · por Fernanda Lopes',
                    'Dinheiro',
                    'text-[#1a1a2e]',
                    'R$ 200,00',
                  ],
                  [
                    '08:47',
                    'bg-[#ecfdf3] text-[#067647]',
                    'arrowDown',
                    'Mariana Alves',
                    'Avaliação facial · Dra. Ana Lima · vira crédito',
                    'PIX',
                    'text-[#067647]',
                    '+R$ 150,00',
                  ],
                  [
                    '09:19',
                    'bg-[#fef3f2] text-[#b42318]',
                    'undo',
                    'Estorno · Renata Dias',
                    'Cobrança em dobro da limpeza de 07/12',
                    'Débito',
                    'text-[#b42318]',
                    '−R$ 180,00',
                  ],
                  [
                    '09:20',
                    'bg-[#ecfdf3] text-[#067647]',
                    'arrowDown',
                    'Juliana Prado',
                    'Toxina botulínica · 3x de R$ 350,00',
                    'Crédito parcelado',
                    'text-[#067647]',
                    '+R$ 1.050,00',
                  ],
                ] as const
              ).map(
                (
                  [text, style, icon, text2, text3, text4, style2, text5],
                  index,
                ) => (
                  <div
                    key={index}
                    className="flex gap-[8px] items-start p-[6px_0] border-t border-t-[#f0f2f5]"
                  >
                    <span className="text-[10.5px] text-[#475467] w-[32px] flex-none pt-[2px]">
                      {text}
                    </span>
                    <span
                      className={`w-[22px] h-[22px] rounded-full flex items-center justify-center flex-none ${style}`}
                    >
                      <Icon name={icon} size={12} strokeWidth={2} />
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
                      <span className="text-[11.5px] font-semibold">
                        {text2}
                      </span>
                      <span className="text-[10px] text-[#475467] truncate">
                        {text3}
                      </span>
                      <span>
                        <span className="mini-chip bg-[#f2f4f7] text-[#344054]">
                          {text4}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`text-[12px] font-semibold whitespace-nowrap tabular-nums ${style2}`}
                    >
                      {text5}
                    </span>
                  </div>
                ),
              )}
            </div>
            <div className="mini-card p-[9px_12px] flex flex-col">
              <span className="mini-subtitle mb-[4px]">
                Saldo esperado por forma
              </span>
              {[
                ['Dinheiro', 'inclui o troco de R$ 200,00', 'R$ 300,00'],
                ['PIX', 'conferir no extrato', 'R$ 150,00'],
                [
                  'Débito',
                  'recebido R$ 120,00 − estorno R$ 180,00',
                  '−R$ 60,00',
                ],
                ['Crédito parcelado', 'conferir na maquininha', 'R$ 1.050,00'],
              ].map(([text, text2, text3], index) => (
                <div
                  key={index}
                  className="flex gap-[8px] items-center p-[7px_0] border-t border-t-[#f0f2f5]"
                >
                  <span className="flex-1 flex flex-col">
                    <span className="text-[11.5px] font-medium">{text}</span>
                    <span className="text-[10px] text-[#475467]">{text2}</span>
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums">
                    {text3}
                  </span>
                </div>
              ))}
              <div className="flex p-[8px_0_0] border-t border-t-[#e1e4e8] text-[12px] font-semibold">
                <span className="flex-1">Total esperado</span>
                <span>R$ 1.440,00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CashPhoneMiniature() {
  return (
    <div
      className="mini-window h-[auto] flex flex-col"
      role="img"
      aria-label="Miniatura do caixa de hoje no celular: R$ 300,00 na gaveta, R$ 1.470,00 recebidos e o movimento do dia."
    >
      <MiniTop compact person="FL" />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Caixa de hoje</span>
              <span className="mini-note">
                Aberto às 08:02 por Fernanda Lopes
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-[7px]">
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#1976d2] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'Na gaveta'],
                ['mini-figure', 'R$ 300,00'],
                ['mini-note', 'troco + recebido − retirada'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
            <div className="mini-card flex-1 min-w-0 border-t-[3px] border-t-[#15803d] p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label', 'Recebido hoje'],
                ['mini-figure', 'R$ 1.470,00'],
                ['mini-note', '4 recebimentos'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
          </div>
          <div className="mini-card p-[8px_10px] flex flex-col">
            <span className="mini-subtitle mb-[3px]">Movimento do dia</span>
            {(
              [
                [
                  '08:47',
                  'bg-[#ecfdf3] text-[#067647]',
                  'arrowDown',
                  'Mariana Alves',
                  'PIX',
                  'text-[#067647]',
                  '+R$ 150,00',
                ],
                [
                  '09:19',
                  'bg-[#fef3f2] text-[#b42318]',
                  'undo',
                  'Estorno · Renata Dias',
                  'Débito',
                  'text-[#b42318]',
                  '−R$ 180,00',
                ],
                [
                  '09:20',
                  'bg-[#ecfdf3] text-[#067647]',
                  'arrowDown',
                  'Juliana Prado',
                  'Crédito parcelado',
                  'text-[#067647]',
                  '+R$ 1.050,00',
                ],
                [
                  '09:50',
                  'bg-[#ecfdf3] text-[#067647]',
                  'arrowDown',
                  'Paula Nunes',
                  'Débito',
                  'text-[#067647]',
                  '+R$ 120,00',
                ],
              ] as const
            ).map(([text, style, icon, text2, text3, style2, text4], index) => (
              <div
                key={index}
                className="flex gap-[8px] items-start p-[6px_0] border-t border-t-[#f0f2f5]"
              >
                <span className="text-[10.5px] text-[#475467] w-[32px] flex-none pt-[2px]">
                  {text}
                </span>
                <span
                  className={`w-[22px] h-[22px] rounded-full flex items-center justify-center flex-none ${style}`}
                >
                  <Icon name={icon} size={12} strokeWidth={2} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
                  <span className="text-[11.5px] font-semibold">{text2}</span>
                  <span>
                    <span className="mini-chip bg-[#f2f4f7] text-[#344054]">
                      {text3}
                    </span>
                  </span>
                </span>
                <span
                  className={`text-[12px] font-semibold whitespace-nowrap tabular-nums ${style2}`}
                >
                  {text4}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
