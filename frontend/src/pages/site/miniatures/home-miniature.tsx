import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function HomeDesktopMiniature() {
  return (
    <div
      className="mini-window h-[auto] flex flex-col"
      role="img"
      aria-label="Miniatura da tela Início da Clínica Modelo: 10 atendimentos hoje, R$ 3.300,00 previstos para hoje, R$ 11.840,00 de faturamento no mês, 5 pendências para agir agora, como a Paula Nunes que ainda não chegou e o pedido da Sofia Martins para aprovar, e a agenda de hoje da Ana, com a Juliana Prado em atendimento."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="home" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Bom dia, Ana</span>
              <span className="mini-note">
                Terça, 8 de dezembro de 2026 · 09:20 · Clínica Modelo
              </span>
            </span>
            <span className="mini-button mini-button-primary">
              <Icon name="plus" size={12} strokeWidth={2} />
              Novo agendamento
            </span>
          </div>
          <div className="flex gap-[8px]">
            <div className="mini-card flex-1 min-w-0 p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label font-medium', 'Atendimentos hoje'],
                ['mini-figure', '10'],
                ['mini-note', '2 finalizados · 1 em atendimento · 5 por vir'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
            <div className="mini-card flex-1 min-w-0 p-[9px_11px] flex flex-col gap-[3px]">
              <span className="mini-label font-medium">Previsto para hoje</span>
              <span className="mini-figure">R$ 3.300,00</span>
              <span className="flex flex-col gap-[3px]">
                <span className="flex text-[10.5px] text-[#344054]">
                  <span className="flex-1">
                    Recebido{' '}
                    <strong className="font-semibold text-[#1a1a2e]">
                      R$ 150,00
                    </strong>
                  </span>
                  5%
                </span>
                <span className="flex h-[4px] rounded-full bg-[#e1e4e8] overflow-hidden">
                  <span className="w-[5%] bg-[#1976d2]" />
                </span>
              </span>
              <span className="mini-note">
                A falta da Bianca já saiu do previsto.
              </span>
            </div>
            <div className="mini-card flex-1 min-w-0 p-[9px_11px] flex flex-col gap-[3px]">
              <span className="mini-label font-medium">Faturamento no mês</span>
              <span className="mini-figure">R$ 11.840,00</span>
              <span className="mini-note">
                <span className="text-[#067647]">+8,0% sobre 01 a 08/11</span>
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-[7px]">
            <div className="flex items-center gap-[8px]">
              <span className="mini-subtitle">Para agir agora</span>
              <span className="mini-chip bg-[#1a1a2e] text-[#ffffff]">
                5 pendências
              </span>
            </div>
            <div className="grid grid-cols-[1fr_1fr] gap-[8px]">
              <div className="mini-card border-t-[3px] border-t-[#d92d20] p-[9px_11px] flex flex-col gap-[5px] min-w-0">
                <span>
                  <span className="mini-chip bg-[#fee4e2] text-[#912018] gap-[4px] h-[19px]">
                    <Icon name="clock" size={11} strokeWidth={2} />
                    Atrasada 5 min
                  </span>
                </span>
                <span className="text-[12px] font-semibold leading-[1.3]">
                  Paula Nunes ainda não chegou
                </span>
                <span className="mini-note text-[#3d4250]">
                  Depilação a laser às 09:15, com a Beatriz.
                </span>
                <span className="flex gap-[6px] flex-wrap mt-[2px]">
                  <span className="mini-button mini-button-whatsapp">
                    <Icon name="whatsapp" size={12} strokeWidth={2} />
                    Chamar no WhatsApp
                  </span>
                </span>
              </div>
              <div className="mini-card border-t-[3px] border-t-[#b54708] p-[9px_11px] flex flex-col gap-[5px] min-w-0">
                <span>
                  <span className="mini-chip bg-[#fef0c7] text-[#7a2e0e] gap-[4px] h-[19px]">
                    <Icon name="calendar" size={11} strokeWidth={2} />
                    Hoje, 11:00
                  </span>
                </span>
                <span className="text-[12px] font-semibold leading-[1.3]">
                  Aprovar o pedido de Sofia Martins
                </span>
                <span className="mini-note text-[#3d4250]">
                  Avaliação facial com você, pedida pelo link há 10 min.
                </span>
                <span className="flex gap-[6px] flex-wrap mt-[2px]">
                  <span className="mini-button mini-button-primary">
                    Aprovar
                  </span>
                  <span className="mini-button">Ver os 3</span>
                </span>
              </div>
            </div>
          </div>
          <div className="mini-card p-[10px_12px] flex flex-col gap-[7px]">
            <div className="flex items-baseline gap-[8px]">
              <span className="mini-subtitle flex-1">Sua agenda hoje</span>
              <span className="mini-note">4 horários · 1 em andamento</span>
            </div>
            <div className="border border-[#ddd6fe] bg-[#f5f3ff] rounded-[9px] p-[8px_10px] flex items-center gap-[10px]">
              <span className="flex-1 min-w-0 flex flex-col gap-[4px]">
                <span>
                  <span className="mini-chip bg-[#ede9fe] text-[#5b21b6]">
                    Agora · em atendimento desde 09:04
                  </span>
                </span>
                <span className="font-semibold text-[13px] leading-[1.2] font-heading">
                  Juliana Prado
                </span>
                <span className="mini-note text-[#3d4250]">
                  09:00–09:45 · Toxina botulínica · terço superior
                </span>
                <span>
                  <span className="mini-chip bg-[#fee4e2] text-[#912018] gap-[4px] h-[19px]">
                    <Icon name="alert" size={11} strokeWidth={2} />
                    Alérgica a lidocaína
                  </span>
                </span>
              </span>
              <span className="mini-button mini-button-primary">
                Voltar ao atendimento
              </span>
            </div>
            <div className="flex flex-col">
              {[
                [
                  '08:00',
                  'Mariana Alves',
                  'Avaliação facial · Pagou R$ 150,00 no PIX',
                  'bg-[#344054] text-[#ffffff]',
                  'Finalizado',
                ],
                [
                  '10:00',
                  'Helena Duarte',
                  'Preenchimento labial',
                  'bg-[#dcfce7] text-[#166534]',
                  'Confirmado',
                ],
                [
                  '11:00',
                  'Sofia Martins',
                  'Avaliação facial · Pedido online esperando aprovação',
                  'bg-[#fef3c7] text-[#92400e] border border-dashed border-[#b45309]',
                  'Solicitado',
                ],
              ].map(([text, text2, text3, style, text4], index) => (
                <div
                  key={index}
                  className="flex items-center gap-[10px] p-[5px_2px] border-t border-t-[#f0f2f5]"
                >
                  <span className="font-semibold text-[11.5px] leading-[normal] font-heading w-[34px] flex-none">
                    {text}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-[1px]">
                    <span className="text-[11.5px] font-semibold">{text2}</span>
                    <span className="text-[10.5px] text-[#475467] truncate">
                      {text3}
                    </span>
                  </span>
                  <span className={`mini-chip ${style}`}>{text4}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePhoneMiniature() {
  return (
    <div
      className="mini-window h-[auto] flex flex-col"
      role="img"
      aria-label="Miniatura da tela Início no celular: 10 atendimentos hoje, R$ 3.300,00 previstos, a Juliana Prado em atendimento e as pendências para agir agora, como a Paula Nunes que ainda não chegou e o pedido da Sofia Martins para aprovar."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[9px] overflow-hidden">
          <div className="flex flex-col gap-[2px]">
            <span className="mini-title">Bom dia, Ana</span>
            <span className="mini-note">Terça, 8 de dezembro · 09:20</span>
          </div>
          <div className="flex gap-[7px]">
            <div className="mini-card flex-1 min-w-0 p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label font-medium', 'Atendimentos hoje'],
                ['mini-figure', '10'],
                ['mini-note', '2 finalizados · 5 por vir'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
            <div className="mini-card flex-1 min-w-0 p-[9px_11px] flex flex-col gap-[3px]">
              {[
                ['mini-label font-medium', 'Previsto para hoje'],
                ['mini-figure', 'R$ 3.300,00'],
                ['mini-note', 'Recebido R$ 150,00'],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
            </div>
          </div>
          <div className="border border-[#ddd6fe] bg-[#f5f3ff] rounded-[9px] p-[8px_10px] flex flex-col gap-[4px]">
            <span className="flex-1 min-w-0 flex flex-col gap-[4px]">
              <span>
                <span className="mini-chip bg-[#ede9fe] text-[#5b21b6]">
                  Você agora · desde 09:04
                </span>
              </span>
              <span className="font-semibold text-[13px] leading-[1.2] font-heading">
                Juliana Prado
              </span>
              <span className="mini-note text-[#3d4250]">
                09:00–09:45 · Toxina botulínica
              </span>
              <span>
                <span className="mini-chip bg-[#fee4e2] text-[#912018] gap-[4px] h-[19px]">
                  <Icon name="alert" size={11} strokeWidth={2} />
                  Alérgica a lidocaína
                </span>
              </span>
            </span>
            <span className="mini-button mini-button-primary justify-center h-[28px] mt-[2px]">
              Voltar ao atendimento
            </span>
            <span className="mini-note text-[#3d4250]">
              Depois:{' '}
              <strong className="font-semibold text-[#1a1a2e]">
                10:00 Helena Duarte
              </strong>{' '}
              · Preenchimento labial
            </span>
          </div>
          <div className="flex items-center gap-[8px]">
            <span className="mini-subtitle">Para agir agora</span>
            <span className="mini-chip bg-[#1a1a2e] text-[#ffffff]">
              5 pendências
            </span>
          </div>
          <div className="mini-card border-l-[3px] border-l-[#d92d20] p-[9px_11px] flex flex-col gap-[5px] min-w-0">
            <span>
              <span className="mini-chip bg-[#fee4e2] text-[#912018] gap-[4px] h-[19px]">
                <Icon name="clock" size={11} strokeWidth={2} />
                Atrasada 5 min
              </span>
            </span>
            <span className="text-[12px] font-semibold leading-[1.3]">
              Paula Nunes ainda não chegou
            </span>
            <span className="mini-note text-[#3d4250]">
              Depilação a laser às 09:15, com a Beatriz.
            </span>
            <span className="flex gap-[6px] flex-wrap mt-[2px]">
              <span className="mini-button mini-button-whatsapp">
                <Icon name="whatsapp" size={12} strokeWidth={2} />
                Chamar no WhatsApp
              </span>
            </span>
          </div>
          <div className="mini-card border-l-[3px] border-l-[#b54708] p-[9px_11px] flex flex-col gap-[5px] min-w-0">
            <span>
              <span className="mini-chip bg-[#fef0c7] text-[#7a2e0e] gap-[4px] h-[19px]">
                <Icon name="calendar" size={11} strokeWidth={2} />
                Hoje, 11:00
              </span>
            </span>
            <span className="text-[12px] font-semibold leading-[1.3]">
              Aprovar o pedido de Sofia Martins
            </span>
            <span className="mini-note text-[#3d4250]">
              Avaliação facial com você, pedida pelo link há 10 min.
            </span>
            <span className="flex gap-[6px] flex-wrap mt-[2px]">
              <span className="mini-button mini-button-primary">Aprovar</span>
              <span className="mini-button">Ver os 3</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
