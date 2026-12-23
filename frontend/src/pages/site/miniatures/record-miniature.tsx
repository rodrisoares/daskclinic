import { Icon } from '@/components/icon';
import { MiniSide, MiniTop } from './miniature-parts';

export function RecordDesktopMiniature() {
  return (
    <div
      className="mini-window h-[520px] flex flex-col"
      role="img"
      aria-label="Miniatura da página da paciente Juliana Prado: alerta de alergia a lidocaína, a ficha estética com anamnese, avaliação, plano e evoluções, e as fotos por área, de antes e depois."
    >
      <MiniTop />
      <div className="flex-1 min-h-0 flex">
        <MiniSide current="patients" />
        <div className="flex-1 min-w-0 p-[14px_16px] flex flex-col gap-[10px] overflow-hidden">
          <div className="mini-card p-[11px_13px] flex gap-[10px] items-center">
            <span className="mini-avatar w-[40px] h-[40px] bg-[#e3f2fd] text-[#0d47a1] text-[16px]">
              JP
            </span>
            <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
              <span className="flex items-center gap-[6px] flex-wrap">
                {[
                  [
                    'font-semibold text-[16px] leading-[normal] font-heading',
                    'Juliana Prado',
                  ],
                  ['mini-chip bg-[#f2f4f7] text-[#344054]', 'VIP'],
                  ['mini-chip bg-[#f2f4f7] text-[#344054]', 'Pacote ativo'],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </span>
              <span className="mini-note">
                34 anos · paciente desde mar/2024 · veio pelo Instagram
              </span>
            </div>
            <span className="flex gap-[6px]">
              <span className="mini-button mini-button-primary">
                <Icon name="plus" size={12} strokeWidth={2} />
                Agendar
              </span>
              <span className="mini-button">Editar</span>
            </span>
          </div>
          <div className="border border-[#fda29b] bg-[#fef3f2] rounded-[9px] p-[7px_11px] flex gap-[7px] items-center text-[11px] text-[#912018]">
            <span className="flex">
              <Icon name="alert" size={13} strokeWidth={2} />
            </span>
            <strong className="font-semibold">Alergia: lidocaína.</strong>
            <span className="text-[#3d4250]">
              Não usar anestésico com lidocaína.
            </span>
          </div>
          <div className="mini-tabs">
            <span>Resumo</span>
            <span>Agendamentos (14)</span>
            <span className="mini-tab-current">Ficha</span>
            {['Fotos (6)', 'Financeiro', 'Pacotes (1)', 'Termos (2)'].map(
              (text, index) => (
                <span key={index}>{text}</span>
              ),
            )}
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-[10px] flex-1 min-h-0">
            <div className="mini-card p-[10px_12px] flex flex-col gap-[6px]">
              <span className="mini-subtitle">Ficha estética</span>
              {[
                [
                  'Anamnese',
                  'Alergia a lidocaína; sem medicamentos de uso contínuo; não gestante.',
                  '12/11/2026 · Dra. Ana Lima',
                ],
                [
                  'Avaliação',
                  'Rugas dinâmicas moderadas na testa e na glabela.',
                  '12/11/2026 · editada em 13/11',
                ],
                [
                  'Plano sugerido',
                  'Toxina botulínica no terço superior (1 sessão).',
                  'Toxina aprovada em 12/11',
                ],
                [
                  'Evoluções',
                  '10 evoluções, com histórico de versões.',
                  'Última em 05/12/2026',
                ],
              ].map(([text, text2, text3], index) => (
                <div
                  key={index}
                  className="border border-[#e1e4e8] rounded-[8px] p-[7px_10px] flex flex-col gap-[2px]"
                >
                  <span className="text-[11.5px] font-semibold">{text}</span>
                  <span className="text-[10.5px] leading-[1.35] text-[#3d4250]">
                    {text2}
                  </span>
                  <span className="text-[10px] text-[#475467]">{text3}</span>
                </div>
              ))}
            </div>
            <div className="mini-card p-[10px_12px] flex flex-col gap-[7px]">
              <span className="flex items-baseline gap-[6px] flex-wrap">
                <span className="mini-subtitle">Fotos por área</span>
                <span className="mini-note">
                  Uso de imagem: só no prontuário, sem divulgação.
                </span>
              </span>
              <div className="grid grid-cols-[repeat(3,1fr)] gap-[8px]">
                {[
                  [
                    'bg-[image:linear-gradient(160deg,#E9DCD3,#CDB9AC)]',
                    '12/11 · antes',
                    'Terço superior',
                  ],
                  [
                    'bg-[image:linear-gradient(160deg,#E6D7CD,#C7B2A4)]',
                    'hoje · durante',
                    'Terço superior',
                  ],
                  [
                    'bg-[image:linear-gradient(160deg,#EADFD6,#D2C0B2)]',
                    '02/05 · antes',
                    'Abdômen',
                  ],
                  [
                    'bg-[image:linear-gradient(160deg,#E4D6CB,#CBB7A9)]',
                    '20/06 · depois',
                    'Abdômen',
                  ],
                  [
                    'bg-[image:linear-gradient(160deg,#ECE1D9,#D5C4B8)]',
                    '10/03 · antes',
                    'Rosto, frente',
                  ],
                  [
                    'bg-[image:linear-gradient(160deg,#E8DCD2,#CFBCAE)]',
                    '24/03 · depois',
                    'Rosto, frente',
                  ],
                ].map(([style, text, text2], index) => (
                  <span key={index} className="flex flex-col gap-[3px] min-w-0">
                    <span
                      className={`h-[74px] rounded-[7px] flex items-end p-[4px] ${style}`}
                    >
                      <span className="text-[9.5px] font-semibold text-[#1a1a2e] bg-[rgba(255,255,255,0.88)] rounded-[4px] p-[1px_4px]">
                        {text}
                      </span>
                    </span>
                    <span className="text-[10px] text-[#344054] truncate">
                      {text2}
                    </span>
                  </span>
                ))}
              </div>
              <span className="flex items-center gap-[6px] text-[10.5px] text-[#166534] mt-auto">
                <Icon name="check" size={12} strokeWidth={2} />
                Termo de uso de imagem assinado em 12/11
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecordPhoneMiniature() {
  return (
    <div
      className="mini-window h-[470px] flex flex-col"
      role="img"
      aria-label="Miniatura da página da paciente Juliana Prado no celular: alerta de alergia, fotos por área de antes e depois e a anamnese."
    >
      <MiniTop compact />
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-[12px] flex flex-col gap-[8px] overflow-hidden">
          <div className="mini-card p-[10px] flex gap-[10px] items-center">
            <span className="mini-avatar w-[34px] h-[34px] bg-[#e3f2fd] text-[#0d47a1] text-[14px]">
              JP
            </span>
            <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
              <span className="flex items-center gap-[6px] flex-wrap">
                {[
                  [
                    'font-semibold text-[14px] leading-[normal] font-heading',
                    'Juliana Prado',
                  ],
                  ['mini-chip bg-[#f2f4f7] text-[#344054]', 'VIP'],
                  ['mini-chip bg-[#f2f4f7] text-[#344054]', 'Pacote ativo'],
                ].map(([style, text], index) => (
                  <span key={index} className={` ${style}`}>
                    {text}
                  </span>
                ))}
              </span>
              <span className="mini-note">
                34 anos · paciente desde mar/2024
              </span>
            </div>
          </div>
          <div className="border border-[#fda29b] bg-[#fef3f2] rounded-[9px] p-[7px_11px] flex gap-[7px] items-center text-[11px] text-[#912018]">
            <span className="flex">
              <Icon name="alert" size={13} strokeWidth={2} />
            </span>
            <strong className="font-semibold">Alergia: lidocaína.</strong>
            <span className="text-[#3d4250]">
              Não usar anestésico com lidocaína.
            </span>
          </div>
          <div className="mini-card p-[10px] flex flex-col gap-[7px]">
            <span className="mini-subtitle">Fotos por área</span>
            <div className="grid grid-cols-[repeat(3,1fr)] gap-[7px]">
              {[
                [
                  'bg-[image:linear-gradient(160deg,#E9DCD3,#CDB9AC)]',
                  '12/11 · antes',
                  'Terço superior',
                ],
                [
                  'bg-[image:linear-gradient(160deg,#E6D7CD,#C7B2A4)]',
                  'hoje · durante',
                  'Terço superior',
                ],
                [
                  'bg-[image:linear-gradient(160deg,#EADFD6,#D2C0B2)]',
                  '02/05 · antes',
                  'Abdômen',
                ],
                [
                  'bg-[image:linear-gradient(160deg,#E4D6CB,#CBB7A9)]',
                  '20/06 · depois',
                  'Abdômen',
                ],
                [
                  'bg-[image:linear-gradient(160deg,#ECE1D9,#D5C4B8)]',
                  '10/03 · antes',
                  'Rosto, frente',
                ],
                [
                  'bg-[image:linear-gradient(160deg,#E8DCD2,#CFBCAE)]',
                  '24/03 · depois',
                  'Rosto, frente',
                ],
              ].map(([style, text, text2], index) => (
                <span key={index} className="flex flex-col gap-[3px] min-w-0">
                  <span
                    className={`h-[62px] rounded-[7px] flex items-end p-[4px] ${style}`}
                  >
                    <span className="text-[9.5px] font-semibold text-[#1a1a2e] bg-[rgba(255,255,255,0.88)] rounded-[4px] p-[1px_4px]">
                      {text}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#344054] truncate">
                    {text2}
                  </span>
                </span>
              ))}
            </div>
            <span className="mini-note">
              Uso de imagem: só no prontuário, sem divulgação.
            </span>
          </div>
          <div className="mini-card p-[9px_10px] flex flex-col gap-[2px]">
            <span className="text-[11.5px] font-semibold">Anamnese</span>
            <span className="text-[10.5px] text-[#3d4250]">
              Alergia a lidocaína; sem medicamentos de uso contínuo.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
