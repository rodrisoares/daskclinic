import { escapeHtml } from './escape-html';

/** O conteúdo de um e-mail do sistema. Texto puro: o HTML escapa tudo. */
export interface EmailContent {
  subject: string;
  headline: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Outro caminho, num botão discreto ao lado. */
  secondButton?: { label: string; url: string };
  /** Linhas "nome: valor", como o dia e o aparelho. */
  facts?: [label: string, value: string][];
  /** O que fazer se não foi a pessoa. */
  footnote?: string;
}

const SIGNATURE =
  'Este é um e-mail automático da DaskClinic. Não é preciso responder.';

const FONT =
  "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";

/** O HTML, com estilos na própria marca, que é o que os leitores aceitam. */
export function renderHtml(content: EmailContent): string {
  const text = (value: string, color = '#344054', size = 15) =>
    `<p style="margin:16px 0;font-size:${size}px;line-height:1.6;color:${color};">${escapeHtml(value)}</p>`;
  const url = content.button && escapeHtml(content.button.url);
  const second = content.secondButton
    ? ` <a href="${escapeHtml(content.secondButton.url)}" style="display:inline-block;padding:11px 24px;font-size:15px;font-weight:600;color:#1565C0;background:#ffffff;border:1px solid #D0D5DD;text-decoration:none;border-radius:8px;">${escapeHtml(content.secondButton.label)}</a>`
    : '';
  const body = [
    ...content.paragraphs.map((paragraph) => text(paragraph)),
    content.facts?.length
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;font-size:14px;line-height:1.7;color:#344054;">${content.facts
          .map(
            ([label, value]) =>
              `<tr><td style="padding-right:16px;color:#475467;">${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`,
          )
          .join('')}</table>`
      : '',
    content.button
      ? `<p style="margin:24px 0;"><a href="${url}" style="display:inline-block;padding:12px 28px;font-size:15px;font-weight:600;color:#ffffff;background:#1976D2;text-decoration:none;border-radius:8px;">${escapeHtml(content.button.label)}</a>${second}</p><p style="margin:16px 0;font-size:13px;line-height:1.6;color:#475467;">Se o botão não abrir, copie este endereço no navegador:<br><a href="${url}" style="color:#1565C0;word-break:break-all;">${url}</a></p>`
      : '',
    content.footnote ? text(content.footnote, '#475467', 13) : '',
  ].join('');
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F2F4F7;${FONT};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:32px 16px;"><tr><td align="center">
<table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;"><tr><td style="padding:32px;">
<p style="margin:0 0 16px;font-size:16px;font-weight:700;color:#1565C0;">DaskClinic</p>
<h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:600;color:#101828;">${escapeHtml(content.headline)}</h1>
${body}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #EAECF0;font-size:12px;line-height:1.5;color:#667085;">${SIGNATURE}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
}

/** O mesmo e-mail em texto puro. */
export function renderText(content: EmailContent): string {
  return [
    content.headline,
    ...content.paragraphs,
    content.facts?.map(([label, value]) => `${label}: ${value}`).join('\n'),
    content.button && `${content.button.label}:\n${content.button.url}`,
    content.secondButton &&
      `${content.secondButton.label}:\n${content.secondButton.url}`,
    content.footnote,
    `--\n${SIGNATURE}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
