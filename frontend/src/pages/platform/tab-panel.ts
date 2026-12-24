export const tabId = (id: string) => `aba-${id}`;
export const panelId = (id: string) => `painel-${id}`;

/** O que a área da aba precisa ter para o leitor de tela. */
export const tabPanel = (id: string) => ({
  role: 'tabpanel' as const,
  id: panelId(id),
  'aria-labelledby': tabId(id),
});
