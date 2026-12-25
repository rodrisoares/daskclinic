import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';
import { AffixBox, AffixField } from '@/components/form/affix-field';
import { Field } from '@/components/form/field';
import { Form } from '@/components/form/form';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { SectionCard, SoonTag } from '@/components/ui/section-card';
import { Switch } from '@/components/ui/switch';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type { ClinicParameters } from '@/lib/clinic-settings/clinic-settings-api';
import { useClinicParameters } from '@/lib/clinic-settings/use-clinic-settings';
import { onlyDigits } from '@/lib/format/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { useReadOnly } from '@/lib/subscription/read-only';

const MIN = 5;
const MAX = 60;

const isInRange = (text: string) =>
  text !== '' && Number(text) >= MIN && Number(text) <= MAX;

const schema = z.object({
  arrivalAlertMinutes: z.string().refine(isInRange),
});

const toValues = ({ arrivalAlertMinutes }: ClinicParameters) => ({
  arrivalAlertMinutes: String(arrivalAlertMinutes),
});

/** A hora do aviso de quem está marcada para as 10:00. */
function alertTime(minutes: number): string {
  const at = 10 * 60 - minutes;
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(Math.floor(at / 60))}:${two(at % 60)}`;
}

/** Um parâmetro: o campo à esquerda, o que ele faz à direita. */
function Parameter({
  field,
  effect,
  children,
}: {
  field: ReactNode;
  /** O efeito com o valor de agora. */
  effect?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2.5 border-t border-overlay-divider py-3">
      {field}
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm leading-[1.45] md:pt-[26px]">
        <p>{children}</p>
        {effect}
      </div>
    </div>
  );
}

const FIELD_WIDTH = 'w-full md:w-[230px] md:flex-none';

/** Um campo que ainda não funciona, com o valor padrão. */
function SoonField({
  label,
  value = '',
  ...affixes
}: {
  label: string;
  value?: string;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <Field label={label} className={FIELD_WIDTH}>
      {(attributes) => (
        <AffixBox
          {...attributes}
          {...affixes}
          disabled
          value={value}
          readOnly
        />
      )}
    </Field>
  );
}

function SoonSwitch({
  label,
  on,
  children,
}: {
  label: string;
  on: boolean;
  children: string;
}) {
  return (
    <div className="flex items-start gap-3 py-1">
      <Switch on={on} disabled aria-label={label} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs leading-[1.4] text-subtle">{children}</span>
      </div>
    </div>
  );
}

function ParametersForm({
  parameters,
  save,
}: {
  parameters: ClinicParameters;
  save: ReturnType<typeof useClinicParameters>['save'];
}) {
  const { isReadOnly } = useReadOnly();
  const form = useZodForm(schema, toValues(parameters));
  const { control, reset } = form;
  void form.formState.dirtyFields;
  const text = useWatch({ control, name: 'arrivalAlertMinutes' });
  const isValid = isInRange(text);
  const minutes = Number(text);

  useEffect(() => {
    reset(toValues(parameters), { keepDirtyValues: true });
  }, [reset, parameters]);

  const isChanged = text === '' || minutes !== parameters.arrivalAlertMinutes;

  return (
    <>
      <SectionCard icon="wallet" title="Dinheiro parado" soon>
        <Parameter
          field={
            <SoonField
              label="Paciente sumida depois de"
              value="90"
              suffix="dias"
            />
          }
        >
          Sem atendimento há esse tempo, a paciente entra na lista de quem
          chamar de volta.
        </Parameter>
        <Parameter
          field={
            <SoonField
              label="Pacote parado depois de"
              value="30"
              suffix="dias"
            />
          }
        >
          Pacote com sessões sobrando, sem sessão há esse tempo e sem nenhuma
          marcada vira alerta.
        </Parameter>
        <Parameter
          field={
            <SoonField
              label="Lembrar orçamento aberto em"
              value="5"
              suffix="dias"
            />
          }
        >
          Depois de enviado, o orçamento sem resposta volta para a lista de
          contato.
        </Parameter>
      </SectionCard>
      <SectionCard icon="alert" title="Avisos">
        <Form form={form} onSubmit={() => undefined}>
          <Parameter
            field={
              <fieldset disabled={isReadOnly} className={FIELD_WIDTH}>
                <AffixField
                  control={control}
                  name="arrivalAlertMinutes"
                  label="Paciente próxima do horário"
                  suffix="min antes"
                  inputMode="numeric"
                  clean={(typed) =>
                    onlyDigits(typed)
                      .replace(/^0+(?=\d)/, '')
                      .slice(0, 3)
                  }
                />
              </fieldset>
            }
            effect={
              <span
                role="status"
                className={
                  isValid
                    ? 'text-[13px] text-info-text'
                    : 'text-[13px] font-medium text-error-text'
                }
              >
                {isValid
                  ? `Para a paciente das 10:00, o aviso sai às ${alertTime(minutes)}.`
                  : `Use de ${MIN} a ${MAX}.`}
              </span>
            }
          >
            A recepção e a profissional recebem o aviso de que a paciente está
            chegando. De 5 a 60 minutos.
          </Parameter>
        </Form>
        <Parameter
          field={
            <SoonField
              label="Prazo do pedido de exclusão (LGPD)"
              value="15"
              suffix="dias"
            />
          }
          effect={
            <span>
              <SoonTag />
            </span>
          }
        >
          Se um pedido de exclusão de dados não for atendido nesse prazo, você
          recebe um aviso fixo no sino.
        </Parameter>
      </SectionCard>
      <SectionCard icon="phoneCalendar" title="Agenda no celular" soon>
        <SoonSwitch
          on
          label="Deixar quem atende ver a própria agenda no calendário do celular"
        >
          Vem ligado. Cada pessoa que atende gera, em Meu perfil, um link
          secreto para assinar a agenda no Google ou no iPhone. Só leitura: cada
          horário mostra o primeiro nome da paciente e a hora, sem o serviço.
        </SoonSwitch>
      </SectionCard>
      <SectionCard icon="chart" title="Financeiro" soon>
        <Parameter
          field={<SoonField label="Dia do pagamento das comissões" value="5" />}
        >
          O mesmo dia das Comissões: mudar aqui muda lá.
        </Parameter>
        <Parameter
          field={
            <SoonField label="Saldo inicial do fluxo de caixa" prefix="R$" />
          }
        >
          Banco e dinheiro somados no dia em que a clínica começou a usar o
          fluxo de caixa. Informado uma vez.
        </Parameter>
        <Parameter
          field={
            <SoonField
              label="Validade padrão do vale-presente"
              value="12"
              suffix="meses"
            />
          }
        >
          Vem preenchida na venda de cada vale-presente. Os vales já vendidos
          não mudam.
        </Parameter>
      </SectionCard>
      <SectionCard icon="box" title="Estoque" soon>
        <SoonSwitch on={false} label="Usar o controle de estoque">
          Vem desligado nas clínicas novas. Ligado, cada serviço tem os seus
          insumos e o estoque dá baixa ao finalizar o atendimento.
        </SoonSwitch>
      </SectionCard>
      <SaveChanges
        changes={
          isChanged
            ? [
                {
                  label: 'Aviso antes do horário',
                  from: `${parameters.arrivalAlertMinutes} min`,
                  to: `${text} min`,
                },
              ]
            : []
        }
        effects={[
          'Os próximos avisos de paciente próxima do horário usam a antecedência nova.',
        ]}
        acknowledge=""
        blocked={isValid ? '' : 'Corrija o valor fora do limite para salvar.'}
        onSave={async () => {
          const next = await save(() =>
            clinicSettingsApi.saveParameters({ arrivalAlertMinutes: minutes }),
          );
          reset(toValues(next));
          return true;
        }}
        savedMessage="Parâmetros salvos. A mudança fica na auditoria."
        onDiscard={() => reset(toValues(parameters))}
      />
    </>
  );
}

function OwnerParametersPage() {
  const { query, save } = useClinicParameters();
  return (
    <SettingsPage
      title="Parâmetros e avisos"
      description="Os prazos e números que alimentam os painéis, os avisos e o financeiro. Ao lado de cada um, o efeito com o valor de agora."
      query={query}
      skeleton={{
        mobile: [577, 483, 214, 577, 160],
        desktop: [385, 289, 148, 385, 131],
      }}
    >
      {(parameters) => <ParametersForm parameters={parameters} save={save} />}
    </SettingsPage>
  );
}

/** Configurações › Parâmetros e avisos. */
export function ParametersPage() {
  return <OwnersOnly>{() => <OwnerParametersPage />}</OwnersOnly>;
}
