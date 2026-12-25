import { useRef } from 'react';
import type { ComponentProps } from 'react';
import { WriteButton } from '@/components/subscription/write-button';
import { IMAGE_ACCEPT } from '@/lib/images/image-file';

/**
 * O botão que abre o seletor de imagens do aparelho. Recebe outro botão em
 * `button` quando a trava não é a de somente leitura.
 */
export function ImagePicker({
  onPick,
  button: PickButton = WriteButton,
  ...props
}: Omit<ComponentProps<typeof WriteButton>, 'onClick'> & {
  onPick: (file: File) => void;
  button?: typeof WriteButton;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <PickButton {...props} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        data-testid="image-input"
        onChange={({ target }) => {
          const file = target.files?.[0];
          // Vazio, o mesmo arquivo pode ser escolhido de novo.
          target.value = '';
          if (file) onPick(file);
        }}
      />
    </>
  );
}
