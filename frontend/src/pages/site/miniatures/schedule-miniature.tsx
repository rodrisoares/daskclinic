import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function ScheduleDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura da agenda do dia: terça, 8 de dezembro, com as colunas da Dra. Ana Lima, da Carla Souza e da Beatriz Melo e os horários de cada paciente, de finalizado a solicitado."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="calendar" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-center gap-[10px]">
            <span className="mini-title">Agenda</span>
            <span className="mini-button p-[0_6px]">
              <Icon name="chevronLeft" size={12} strokeWidth={2} />
            </span>
            <span className="text-[12px] font-semibold">
              Terça, 8 de dezembro
            </span>
            <span className="mini-button p-[0_6px]">
              <Icon name="chevronRight" size={12} strokeWidth={2} />
            </span>
            <span className="inline-flex border border-[#d0d5dd] rounded-[7px] overflow-hidden text-[11px]">
              <span className="p-[4px_9px] bg-[#e3f2fd] text-[#1565c0] font-semibold">
                Dia
              </span>
              <span className="p-[4px_9px]">Semana</span>
            </span>
            <span className="ml-auto flex gap-[6px]">
              <span className="mini-button max-lg:hidden">
                Filas da recepção{' '}
                <span className="mini-chip bg-[#fef3c7] text-[#92400e] ml-[2px]">
                  14
                </span>
              </span>
              <span className="mini-button mini-button-primary">
                <Icon name="plus" size={12} strokeWidth={2} />
                Novo agendamento
              </span>
            </span>
          </div>
          <div className="mini-card flex-1 flex flex-col overflow-hidden">
            <div className="flex border-b border-b-[#e1e4e8]">
              <span className="w-[44px] flex-none" />
              {[
                [
                  'bg-[#f3c6da] text-[#6b1d45]',
                  'AL',
                  'Dra. Ana Lima',
                  'Harmonização facial',
                ],
                [
                  'bg-[#c3daf5] text-[#123e6b]',
                  'CS',
                  'Carla Souza',
                  'Estética corporal',
                ],
                [
                  'bg-[#d5f0e3] text-[#0b5a36]',
                  'BM',
                  'Beatriz Melo',
                  'Biomédica esteta',
                ],
              ].map(([style, text, text2, text3], index) => (
                <div
                  key={index}
                  className="flex-1 flex items-center gap-[7px] p-[7px_8px] border-l border-l-[#e1e4e8] min-w-0"
                >
                  <span
                    className={`mini-avatar w-[24px] h-[24px] text-[10px] ${style}`}
                  >
                    {text}
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span className="text-[11.5px] font-semibold whitespace-nowrap">
                      {text2}
                    </span>
                    <span className="text-[10px] text-[#475467] whitespace-nowrap">
                      {text3}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <div className="relative flex h-[340px] mt-[8px] bg-[image:linear-gradient(#EEF0F3_1px,transparent_1px)] bg-size-[100%_42px]">
              <div className="w-[44px] flex-none relative">
                {[
                  ['top-[-6px]', '08:00'],
                  ['top-[78px]', '09:00'],
                  ['top-[162px]', '10:00'],
                  ['top-[246px]', '11:00'],
                ].map(([style, text], index) => (
                  <span
                    key={index}
                    className={`absolute right-[6px] text-[10px] text-[#475467] ${style}`}
                  >
                    {text}
                  </span>
                ))}
              </div>
              <div className="flex-1 relative z-[1] border-l border-l-[#e1e4e8]">
                <div className="mini-stack absolute left-[3px] right-[3px] top-0 h-[39px] rounded-[6px] bg-[#fceff5] border border-[#f3c6da] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Mariana Alves
                  </span>
                  <span className="flex items-center gap-[4px] min-w-0">
                    <span className="mini-chip bg-[#344054] text-[#ffffff]">
                      Finalizado
                    </span>
                    <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                      Avaliação facial
                    </span>
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[84px] h-[60px] rounded-[6px] bg-[#fceff5] border border-[#f3c6da] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    <span className="text-[#b42318] flex">
                      <Icon name="alert" size={11} strokeWidth={2} />
                    </span>
                    Juliana Prado
                  </span>
                  <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                    Toxina botulínica · 09:00–09:45
                  </span>
                  <span>
                    <span className="mini-chip bg-[#ede9fe] text-[#5b21b6]">
                      Em atendimento
                    </span>
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[168px] h-[81px] rounded-[6px] bg-[#fceff5] border border-[#f3c6da] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Helena Duarte
                  </span>
                  <span className="flex items-center gap-[4px] min-w-0">
                    <span className="mini-chip bg-[#dcfce7] text-[#166534]">
                      Confirmado
                    </span>
                    <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                      Preenchimento labial
                    </span>
                  </span>
                  <span className="m-[1px_-6px_0] p-[2px_6px] bg-[image:repeating-linear-gradient(135deg,#F2F4F7_0_6px,#FFFFFF_6px_12px)] border-t border-dashed border-t-[#c9a3b6] border-b border-dashed border-b-[#c9a3b6] text-[10px] text-[#344054] whitespace-nowrap">
                    Espera do anestésico · livre
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[252px] h-[39px] rounded-[6px] bg-[#fffbeb] border border-dashed border-[#b45309] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Sofia Martins
                  </span>
                  <span className="flex items-center gap-[4px] min-w-0">
                    <span className="mini-chip bg-[#fef3c7] text-[#92400e]">
                      Solicitado
                    </span>
                    <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                      Pedido online
                    </span>
                  </span>
                </div>
              </div>
              <div className="flex-1 relative z-[1] border-l border-l-[#e1e4e8]">
                {[
                  [
                    'right-[3px] top-0',
                    'Bianca Rocha',
                    'Drenagem linfática · 08:00–08:50',
                    'bg-[#fee2e2] text-[#991b1b]',
                    'Faltou',
                  ],
                  [
                    'right-[3px] top-[126px]',
                    'Larissa Costa',
                    'Drenagem linfática · 09:30–10:20',
                    'bg-[#dbeafe] text-[#1e40af]',
                    'Chegou',
                  ],
                  [
                    'right-[50%] top-[210px]',
                    'Camila Reis',
                    'Drenagem linfática',
                    'bg-[#dcfce7] text-[#166534]',
                    'Confirmado',
                  ],
                ].map(([style, text, text2, style2, text3], index) => (
                  <div
                    key={index}
                    className={`mini-stack absolute left-[3px] h-[67px] rounded-[6px] bg-[#eaf3fd] border border-[#c3daf5] p-[3px_6px] overflow-hidden flex flex-col gap-[2px] ${style}`}
                  >
                    <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                      {text}
                    </span>
                    <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                      {text2}
                    </span>
                    <span>
                      <span className={`mini-chip ${style2}`}>{text3}</span>
                    </span>
                  </div>
                ))}
                <div className="mini-stack absolute left-[52%] right-[3px] top-[231px] h-[39px] rounded-[6px] bg-[#eaf3fd] border border-[#c3daf5] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Rafaela Gomes
                  </span>
                  <span className="flex items-center gap-[4px] min-w-0">
                    <span className="mini-chip bg-[#e3f2fd] text-[#0d3c78]">
                      Encaixe
                    </span>
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[294px] h-[39px] rounded-[6px] bg-[image:repeating-linear-gradient(135deg,#F2F4F7_0_6px,#FFFFFF_6px_12px)] border border-[#d0d5dd] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[10px] text-[#344054] whitespace-nowrap">
                    Bloqueio · Reunião de equipe
                  </span>
                </div>
              </div>
              <div className="flex-1 relative z-[1] border-l border-l-[#e1e4e8]">
                <div className="mini-stack absolute left-[3px] right-[3px] top-0 h-[81px] rounded-[6px] bg-[#f4fbf7] border border-[#b5e0cb] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Renata Dias
                  </span>
                  <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                    Limpeza de pele · 08:00–09:00
                  </span>
                  <span>
                    <span className="mini-chip bg-[#344054] text-[#ffffff]">
                      Finalizado
                    </span>
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[84px] h-[18px] rounded-[6px] bg-[image:repeating-linear-gradient(135deg,#F2F4F7_0_6px,#FFFFFF_6px_12px)] border border-[#d0d5dd] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[9.5px] leading-[1] text-[#344054] whitespace-nowrap">
                    Preparo da sala
                  </span>
                </div>
                <div className="mini-stack absolute left-[3px] right-[3px] top-[105px] h-[39px] rounded-[6px] bg-[#f4fbf7] border border-[#b5e0cb] p-[3px_6px] overflow-hidden flex flex-col gap-[2px]">
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    Paula Nunes{' '}
                    <span className="text-[#b42318] font-semibold text-[10px]">
                      atrasada 5 min
                    </span>
                  </span>
                  <span className="flex items-center gap-[4px] min-w-0">
                    <span className="mini-chip bg-[#dcfce7] text-[#166534]">
                      Confirmado
                    </span>
                  </span>
                </div>
              </div>
              <div className="absolute z-0 left-[40px] right-0 top-[112px] h-0 border-t-[2px] border-t-[#1976d2]" />
              <span className="absolute z-[2] left-[2px] top-[105px] text-[9.5px] font-semibold text-[#ffffff] bg-[#1976d2] rounded-[4px] p-[1px_3px]">
                09:20
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SchedulePhoneMiniature() {
  return (
    <div
      className="mini-window h-[400px] flex flex-col"
      role="img"
      aria-label="Miniatura da agenda no celular: a Dra. Ana Lima na terça, 8 de dezembro, com quatro horários, de finalizado a solicitado."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[10px] overflow-hidden">
          <div className="flex items-center gap-[8px]">
            <span className="mini-title">Agenda</span>
            <span className="text-[12px] font-semibold ml-auto">
              Ter, 8 de dezembro
            </span>
          </div>
          <div className="flex gap-[6px]">
            {[
              [
                'bg-[#e3f2fd] border-[1.5px] border-[#1976d2] text-[#0d3c78]',
                'bg-[#f3c6da] text-[#6b1d45]',
                'AL',
                'Dra. Ana',
              ],
              [
                'bg-[#ffffff] border border-[#d0d5dd] text-[#344054]',
                'bg-[#c3daf5] text-[#123e6b]',
                'CS',
                'Carla',
              ],
              [
                'bg-[#ffffff] border border-[#d0d5dd] text-[#344054]',
                'bg-[#d5f0e3] text-[#0b5a36]',
                'BM',
                'Beatriz',
              ],
            ].map(([style, style2, text, text2], index) => (
              <span
                key={index}
                className={`inline-flex items-center gap-[5px] h-[28px] p-[0_9px_0_3px] rounded-full text-[11px] font-medium ${style}`}
              >
                <span
                  className={`mini-avatar w-[22px] h-[22px] text-[9px] ${style2}`}
                >
                  {text}
                </span>
                {text2}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-[6px]">
            {[
              [
                '08:00',
                'bg-[#fceff5] border-[#f3c6da]',
                'Mariana Alves',
                'Avaliação facial · 08:00–08:30',
                'bg-[#344054] text-[#ffffff]',
                'Finalizado',
              ],
              [
                '09:00',
                'bg-[#fceff5] border-[#f3c6da]',
                'Juliana Prado',
                'Toxina botulínica · 09:00–09:45',
                'bg-[#ede9fe] text-[#5b21b6]',
                'Em atendimento',
              ],
              [
                '10:00',
                'bg-[#fceff5] border-[#f3c6da]',
                'Helena Duarte',
                'Preenchimento labial · 10:00–11:00',
                'bg-[#dcfce7] text-[#166534]',
                'Confirmado',
              ],
              [
                '11:00',
                'bg-[#fffbeb] border-dashed border-[#b45309]',
                'Sofia Martins',
                'Avaliação facial · pedido online',
                'bg-[#fef3c7] text-[#92400e]',
                'Solicitado',
              ],
            ].map(([text, style, text2, text3, style2, text4], index) => (
              <div key={index} className="flex gap-[8px] items-stretch">
                <span className="w-[34px] flex-none text-[10.5px] text-[#475467] pt-[5px]">
                  {text}
                </span>
                <div
                  className={`flex-1 min-w-0 rounded-[8px] border p-[6px_8px] flex flex-col gap-[3px] ${style}`}
                >
                  <span className="text-[11px] font-semibold leading-[1.2] flex items-center gap-[3px] truncate">
                    {text2}
                  </span>
                  <span className="text-[10px] leading-[1.2] text-[#3d4250] truncate">
                    {text3}
                  </span>
                  <span>
                    <span className={`mini-chip ${style2}`}>{text4}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
