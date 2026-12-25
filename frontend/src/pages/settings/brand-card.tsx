import { useState } from 'react';
import type { Control } from 'react-hook-form';
import { useController } from 'react-hook-form';
import { TextField } from '@/components/form/text-fields';
import { WriteButton } from '@/components/subscription/write-button';
import { ImagePicker } from '@/components/ui/image-picker';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import {
  BRAND_COLORS,
  brandColorInfo,
} from '@/lib/clinic-settings/brand-color';
import type { ProfileValues } from '@/lib/clinic-settings/clinic-profile';
import {
  clinicSettingsApi,
  logoUrl,
} from '@/lib/clinic-settings/clinic-settings-api';
import type { ClinicProfile } from '@/lib/clinic-settings/clinic-settings-api';
import { ImageProblem, prepareLogo } from '@/lib/images/image-file';
import { useImage } from '@/lib/images/use-image';
import { clinicInitials } from '@/lib/session/person';
import { cn } from '@/lib/utils';

type Save = (action: () => Promise<ClinicProfile>) => Promise<ClinicProfile>;

/** O logo vale na hora, sem esperar a barra de salvar. */
function Logo({
  profile: { name, logo },
  color,
  save,
}: {
  profile: ClinicProfile;
  color: string;
  save: Save;
}) {
  const notify = useNotify();
  const { confirm, confirmation } = useConfirm();
  const [busy, setBusy] = useState<'send' | 'remove' | null>(null);
  const initials = clinicInitials(name);
  const { background, text } = brandColorInfo(color);
  const version = logo?.version ?? null;
  const { src, onError } = useImage(version && logoUrl(version));

  const run = async (
    what: 'send' | 'remove',
    action: () => Promise<ClinicProfile>,
    done: string,
  ) => {
    setBusy(what);
    try {
      await save(action);
      notify.success(done);
    } catch (error) {
      if (error instanceof ImageProblem) notify.error(error.message);
      else notify.apiError(error);
    } finally {
      setBusy(null);
    }
  };
  const send = (file: File) =>
    void run(
      'send',
      async () => clinicSettingsApi.sendLogo(await prepareLogo(file)),
      'Logo salvo.',
    );
  const remove = async () => {
    const sure = await confirm({
      title: 'Remover o logo?',
      description: `O link público e os PDFs voltam a mostrar as iniciais "${initials}" na cor da clínica.`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!sure) return;
    await run('remove', clinicSettingsApi.removeLogo, 'Logo removido.');
    // O botão clicado sumiu com o logo.
    document.getElementById('logo-upload')?.focus({ preventScroll: true });
  };

  return (
    <div className="flex flex-wrap items-center gap-3.5">
      {src ? (
        <img
          src={src}
          alt="Logo da clínica"
          onError={onError}
          className="size-16 flex-none rounded-2xl border border-surface-border bg-white object-contain p-1"
        />
      ) : (
        <span
          aria-hidden="true"
          style={{ background, color: text }}
          className="flex size-16 flex-none items-center justify-center rounded-2xl font-heading text-xl font-bold"
        >
          {initials}
        </span>
      )}
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h3 className="text-sm font-medium">Logo</h3>
        <p className="text-xs leading-[1.4] text-subtle">
          {version
            ? 'Aparece inteiro, sem corte.'
            : `Ainda sem logo: o link e os PDFs mostram as iniciais "${initials}" na cor da clínica.`}{' '}
          PNG ou JPG, até 2 MB. O logo é público, como a foto de capa: aparece
          no link, no orçamento e nos PDFs.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-md:w-full">
        <ImagePicker
          id="logo-upload"
          variant="secondary"
          size="sm"
          icon={busy === 'send' ? undefined : 'upload'}
          loading={busy === 'send'}
          loadingText="Enviando..."
          disabled={busy === 'remove'}
          className="max-md:h-11 max-md:flex-1"
          onPick={send}
        >
          {version ? 'Trocar logo' : 'Enviar logo'}
        </ImagePicker>
        {version && (
          <WriteButton
            variant="secondary"
            size="sm"
            loading={busy === 'remove'}
            loadingText="Removendo..."
            disabled={busy === 'send'}
            className="text-error-text max-md:h-11 max-md:flex-1"
            onClick={() => void remove()}
          >
            Remover
          </WriteButton>
        )}
      </div>
      {confirmation}
    </div>
  );
}

function ColorPills<Output>({
  control,
}: {
  control: Control<ProfileValues, unknown, Output>;
}) {
  const { field } = useController({ control, name: 'brandColor' });
  const current = field.value.trim().toUpperCase();
  return (
    <div
      role="group"
      aria-label="Cor da clínica"
      className="flex flex-wrap gap-2.5"
    >
      {BRAND_COLORS.map(({ hex, name }) => {
        const on = hex === current;
        return (
          <button
            key={hex}
            type="button"
            aria-pressed={on}
            onClick={() => field.onChange(hex)}
            className={cn(
              'flex h-11 items-center gap-2 rounded-full border bg-button-secondary pr-3 pl-1.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) md:h-[38px]',
              on
                ? 'border-brand inset-ring inset-ring-brand'
                : 'border-button-secondary-border',
            )}
          >
            <span
              aria-hidden="true"
              style={{ background: hex, color: brandColorInfo(hex).text }}
              className="flex size-[26px] items-center justify-center rounded-full"
            >
              {on && '✓'}
            </span>
            {name}
          </button>
        );
      })}
    </div>
  );
}

/** O logo e a cor com que a clínica aparece para as pacientes. */
export function BrandCard<Output>({
  profile,
  control,
  color,
  readOnly,
  save,
}: {
  profile: ClinicProfile;
  control: Control<ProfileValues, unknown, Output>;
  /** A cor que está na tela, salva ou não. */
  color: string;
  readOnly: boolean;
  save: Save;
}) {
  const { background, text, onWhite, reading } = brandColorInfo(color);
  return (
    <SectionCard
      anchor="logo-e-cor"
      icon="palette"
      title="Logo e cor"
      subtitle="Como a clínica aparece para as pacientes."
    >
      <Logo profile={profile} color={color} save={save} />
      <fieldset
        disabled={readOnly}
        className="flex min-w-0 flex-col gap-2 border-t border-overlay-divider pt-3"
      >
        <h3 className="text-sm font-medium">Cor da clínica</h3>
        <ColorPills control={control} />
        <TextField
          control={control}
          name="brandColor"
          label="Outra cor (código)"
          placeholder="#1976D2"
          maxLength={7}
          autoComplete="off"
          hint="No formato #RRGGBB."
          className="mt-1 md:max-w-60"
        />
      </fieldset>
      {/* O link público é sempre claro, também no tema escuro. */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-surface-border bg-white px-3.5 py-3">
        <span className="text-[13px] text-[#475467]">Prévia no link:</span>
        <span
          aria-hidden="true"
          style={{ background, color: text }}
          className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium"
        >
          Agendar horário
        </span>
        <span
          aria-hidden="true"
          style={{ color: onWhite }}
          className="text-sm font-medium underline"
        >
          Como chegar
        </span>
        <span
          aria-hidden="true"
          style={{ color: onWhite }}
          className="text-sm font-semibold"
        >
          R$ 150,00
        </span>
      </div>
      <p role="status" className="text-[13px] leading-[1.45] text-label">
        {reading}
      </p>
      <Notice>
        A cor da clínica vale para o <strong>link público</strong>, a{' '}
        <strong>página pública do orçamento</strong> e os <strong>PDFs</strong>{' '}
        (recibo e orçamento). Dentro do sistema, as cores continuam as da
        DaskClinic, para todas as clínicas. Recibos já emitidos não mudam.
      </Notice>
    </SectionCard>
  );
}
