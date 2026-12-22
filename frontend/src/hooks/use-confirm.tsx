import { useCallback, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { ConfirmOptions } from '@/components/ui/confirm-dialog';

/**
 * A pergunta como uma função: `if (await confirm({ ... })) desativar()`. O
 * `confirmation` vai dentro da tela, ou do `Modal`, se a pergunta nascer nele.
 */
export function useConfirm() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const answerRef = useRef<((answer: boolean) => void) | null>(null);

  const answer = (value: boolean) => {
    setOpen(false);
    answerRef.current?.(value);
    answerRef.current = null;
  };

  const confirm = useCallback((next: ConfirmOptions) => {
    answerRef.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      answerRef.current = resolve;
    });
  }, []);

  // As opções ficam até a próxima pergunta, para o texto não sumir ao fechar.
  const confirmation = options && (
    <ConfirmDialog
      {...options}
      open={open}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  );

  return { confirm, confirmation };
}
