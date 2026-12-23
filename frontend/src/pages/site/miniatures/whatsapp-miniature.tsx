import { MiniSide, MiniTop } from './miniature-parts';

export function WhatsappDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura das mensagens de WhatsApp: os modelos de confirmação, lembrete, link, orientações, orçamento e pós-atendimento, o texto do lembrete com as variáveis e como ele chega à paciente."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="sliders" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <span className="mini-note">
            Configurações › Mensagens de WhatsApp
          </span>
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Mensagens de WhatsApp</span>
              <span className="mini-note">
                Os textos que a equipe envia pelo WhatsApp. As variáveis entre
                chaves viram os dados de cada paciente.
              </span>
            </div>
          </div>
          <div className="grid grid-cols-[170px_1fr_196px] gap-[10px] flex-1 min-h-0">
            <div className="flex flex-col gap-[5px]">
              <div className="mini-card p-[6px_9px] flex flex-col gap-[1px]">
                <span className="text-[11.5px] font-semibold">Confirmação</span>
                <span className="text-[10px] text-[#475467]">
                  Ao marcar, e no pedido de confirmação
                </span>
              </div>
              <div className="mini-card p-[6px_9px] flex flex-col gap-[1px] border-[1.5px] border-[#1976d2] bg-[#f5faff]">
                <span className="text-[11.5px] font-semibold">Lembrete</span>
                <span className="text-[10px] text-[#475467]">Um dia antes</span>
                <span>
                  <span className="mini-chip bg-[#e3f2fd] text-[#0d3c78]">
                    Personalizado
                  </span>
                </span>
              </div>
              {[
                ['Link do agendamento', 'Quando a paciente pede o link'],
                ['Orientações', 'Antes e depois do procedimento'],
                ['Orçamento', 'Ao enviar um orçamento'],
                ['Pós-atendimento', 'No dia seguinte ao atendimento'],
              ].map(([text, text2], index) => (
                <div
                  key={index}
                  className="mini-card p-[6px_9px] flex flex-col gap-[1px]"
                >
                  <span className="text-[11.5px] font-semibold">{text}</span>
                  <span className="text-[10px] text-[#475467]">{text2}</span>
                </div>
              ))}
            </div>
            <div className="mini-card p-[10px_12px] flex flex-col gap-[7px]">
              <span className="flex items-baseline gap-[8px]">
                <span className="mini-subtitle text-[15px]">Lembrete</span>
                <span className="mini-note">Quando: um dia antes.</span>
              </span>
              <span className="inline-flex self-start border border-[#d0d5dd] rounded-[7px] overflow-hidden text-[10.5px]">
                <span className="p-[4px_9px] bg-[#e3f2fd] text-[#1565c0] font-semibold">
                  Paciente adulta
                </span>
                <span className="p-[4px_9px]">
                  Responsável (paciente menor)
                </span>
              </span>
              {[
                [
                  'text-[11px] font-semibold text-[#344054]',
                  'Texto para a paciente',
                ],
                [
                  'border border-[#7d8696] rounded-[8px] p-[8px_10px] text-[11px] leading-[1.5] flex-1',
                  'Oi, {paciente}! Passando para lembrar do seu horário amanhã, {data}, às {hora}, com {profissional}. Chegue 10 minutinhos antes. Para confirmar ou remarcar: {link}',
                ],
                [
                  'text-[10.5px] font-semibold text-[#344054]',
                  'Inserir variável no fim do texto',
                ],
              ].map(([style, text], index) => (
                <span key={index} className={` ${style}`}>
                  {text}
                </span>
              ))}
              <span className="flex flex-wrap gap-[5px]">
                {[
                  '{paciente}',
                  '{data}',
                  '{hora}',
                  '{profissional}',
                  '{link}',
                ].map((text, index) => (
                  <span
                    key={index}
                    className="font-medium text-[10.5px] leading-[normal] font-mono text-[#0d3c78] bg-[#f5faff] border border-[#bbdefb] rounded-[6px] p-[2px_6px]"
                  >
                    {text}
                  </span>
                ))}
              </span>
            </div>
            <div className="flex flex-col gap-[6px]">
              <span className="text-[11px] font-semibold text-[#344054]">
                Como chega no WhatsApp
              </span>
              <div className="bg-[#e9e2d9] rounded-[10px] p-[12px] flex flex-col gap-[8px] items-center">
                <span className="text-[9.5px] text-[#344054] bg-[#ffffff] rounded-[6px] p-[2px_7px]">
                  Para: Larissa Costa · (11) 97788-1290
                </span>
                <span className="self-stretch bg-[#dcf8c6] rounded-[9px_9px_9px_2px] p-[8px_10px] text-[11px] leading-[1.45] text-[#1a1a2e] flex flex-col gap-[3px]">
                  Oi, Larissa! Passando para lembrar do seu horário amanhã,
                  15/12 (terça), às 11:00, com Carla Souza. Chegue 10 minutinhos
                  antes. Para confirmar ou remarcar: daskclinic.com.br/a/7Kq2Xp
                  <span className="self-end text-[9.5px] text-[#475467]">
                    09:20
                  </span>
                </span>
              </div>
              <span className="text-[10px] leading-[1.4] text-[#475467]">
                A mensagem abre no WhatsApp já escrita; quem envia confere e
                aperta enviar.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WhatsappPhoneMiniature() {
  return (
    <div
      className="mini-window h-[auto] flex flex-col"
      role="img"
      aria-label="Miniatura das mensagens de WhatsApp no celular: o modelo de lembrete com as variáveis e como ele chega à paciente."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="flex items-start gap-[10px]">
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="mini-title">Mensagens de WhatsApp</span>
              <span className="mini-note">Lembrete · um dia antes</span>
            </div>
          </div>
          <div className="flex gap-[5px] flex-wrap">
            {[
              ['border border-[#d0d5dd] text-[#344054]', 'Confirmação'],
              [
                'bg-[#e3f2fd] border-[1.5px] border-[#1976d2] text-[#0d3c78]',
                'Lembrete',
              ],
              ['border border-[#d0d5dd] text-[#344054]', 'Link do agendamento'],
              ['border border-[#d0d5dd] text-[#344054]', 'Orientações'],
            ].map(([style, text], index) => (
              <span
                key={index}
                className={`p-[4px_9px] rounded-full text-[10.5px] font-medium ${style}`}
              >
                {text}
              </span>
            ))}
          </div>
          <span className="border border-[#7d8696] rounded-[8px] p-[8px_10px] text-[11px] leading-[1.5] bg-[#ffffff]">
            {
              'Oi, {paciente}! Passando para lembrar do seu horário amanhã, {data}, às {hora}, com {profissional}.'
            }
          </span>
          <span className="text-[11px] font-semibold text-[#344054]">
            Como chega no WhatsApp
          </span>
          <div className="bg-[#e9e2d9] rounded-[10px] p-[10px] flex flex-col gap-[8px] items-center">
            <span className="text-[9.5px] text-[#344054] bg-[#ffffff] rounded-[6px] p-[2px_7px]">
              Para: Larissa Costa · (11) 97788-1290
            </span>
            <span className="self-stretch bg-[#dcf8c6] rounded-[9px_9px_9px_2px] p-[8px_10px] text-[11px] leading-[1.45] text-[#1a1a2e] flex flex-col gap-[3px]">
              Oi, Larissa! Passando para lembrar do seu horário amanhã, 15/12
              (terça), às 11:00, com Carla Souza. Chegue 10 minutinhos antes.
              Para confirmar ou remarcar: daskclinic.com.br/a/7Kq2Xp
              <span className="self-end text-[9.5px] text-[#475467]">
                09:20
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
