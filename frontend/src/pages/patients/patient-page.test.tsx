import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { PatientView, Referral } from '@/lib/patients/patients-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { minorRow, patientView, quickRow, TAGS } from '@/test/patients';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { lockedView, sessionIn } from '@/test/subscription';
import { viewedSession } from '@/test/support';
import { setTableWidth } from '@/test/table-size';

let one: PatientView;

beforeEach(() => {
  setTableWidth();
  one = patientView({
    ...{ email: 'juliana@exemplo.com', zipCode: '04117040', sex: 'FEMALE' },
    ...{ address: 'Rua das Acácias, 120', notes: 'Prefere a manhã.' },
    notesEdited: { at: '2026-11-12T15:00:00.000Z', by: 'Fernanda Lopes' },
  });
  server.use(
    http.get(apiUrl('/patients/:id'), () => HttpResponse.json(one)),
    http.get(apiUrl('/patient-tags'), () => HttpResponse.json({ tags: TAGS })),
    http.post(apiUrl('/patients/check'), () =>
      HttpResponse.json({ phoneOwners: [], cpfOwner: null }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Options = Parameters<typeof renderApp>[1];
const open = async (
  options: Options = { as: 'ana' },
  path = '/app/pacientes/juliana',
) => {
  const app = renderApp(path, options);
  await screen.findByRole('heading', { name: one.name });
  return app;
};
const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
const card = (name: string) => within(screen.getByRole('region', { name }));
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });
const answerPatch = (changes: Partial<PatientView>) => {
  const { calls, answer } = recordCalls();
  answer('patch', '/patients/juliana', () => {
    one = { ...one, ...changes };
    return one;
  });
  return calls;
};

describe('o que cada papel vê', () => {
  it('dono: as 8 abas, os quadros e o menu Mais ações', async () => {
    const { user } = await open();
    expect(tabs()).toEqual([
      ...['Resumo', 'Agendamentos', 'Ficha', 'Fotos', 'Financeiro'],
      ...['Pacotes', 'Termos', 'Dados do cadastro'],
    ]);
    expect(screen.getByText('Presença')).toBeVisible();
    expect(screen.getByRole('button', { name: /Agendar/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Desativar/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    const menu = within(
      await screen.findByRole('dialog', { name: 'Mais ações' }),
    );
    for (const name of [/Lançar pacote/, /Exportar/, /Anonimizar/]) {
      expect(menu.getByRole('button', { name })).toBeDisabled();
    }
    await user.click(menu.getByRole('button', { name: /Desativar/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Desativar Juliana Prado?' }),
    ).toBeVisible();
  });

  it('recepção: sem ficha, com Cobrar, Modo paciente e Desativar', async () => {
    await open({ as: 'fernanda' });
    expect(tabs()).toEqual([
      ...['Resumo', 'Agendamentos', 'Cobranças', 'Pacotes'],
      'Dados do cadastro',
    ]);
    expect(screen.getByText(/ficam só com os donos/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Cobrar/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Modo pac/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Desativar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Mais ações' })).toBeNull();
    expect(card('Pós-atendimento').getByText('Em breve')).toBeVisible();
  });

  it('profissional: abre na Ficha e só consulta', async () => {
    one = { ...one, notesEdited: null };
    const { user } = await open({ as: 'carla' });
    expect(tabs()).toEqual([
      ...['Ficha', 'Horários comigo', 'Meus valores', 'Dados do cadastro'],
    ]);
    expect(screen.getByRole('tabpanel', { name: 'Ficha' })).toHaveTextContent(
      'Ainda não disponível nesta versão.',
    );
    expect(screen.getByText(/só para consulta/)).toBeVisible();
    expect(
      screen.getByText('34 anos · (11) 99320-4410 · alergia a lidocaína'),
    ).toBeVisible();
    expect(screen.queryByText('Saldo pendente')).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Dados do cadastro' }));
    expect(screen.getByText('Prefere a manhã.')).toBeVisible();
    for (const name of [/Editar/, /Desativar/, /Mais ações/, /Cobrar/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });
});

describe('abas e dados', () => {
  it('a aba fica no endereço, e o cadastro aparece inteiro', async () => {
    const { user, router } = await open();
    await user.click(screen.getByRole('tab', { name: 'Dados do cadastro' }));
    expect(router.state.location.search).toBe('?aba=dados');
    const panel = within(screen.getByRole('tabpanel'));
    for (const text of [
      ...['529.982.247-25', '10/03/1992 (34 anos)', 'Feminino', '04117-040'],
      ...['Rua das Acácias, 120', 'Instagram', 'VIP', 'Lidocaína'],
      ...['Nenhuma informada', 'Fernanda Lopes, em 05/03/2024'],
    ]) {
      expect(panel.getByText(text)).toBeVisible();
    }
    // As observações ficam no Resumo.
    expect(panel.queryByText('Prefere a manhã.')).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Resumo' }));
    expect(router.state.location.search).toBe('');
    expect(
      screen.getByText('Editado por Fernanda Lopes em 12/11/2026'),
    ).toBeVisible();
  });

  it('uma aba que não é do papel abre a primeira', async () => {
    await open({ as: 'fernanda' }, '/app/pacientes/juliana?aba=ficha');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
      'Resumo',
    );
  });

  it('o cadastro vazio e o do link', async () => {
    one = patientView({
      ...{ phone: null, contactPhone: null, cpf: null, birthDate: null },
      ...{ age: null, tags: [], origin: 'ONLINE_BOOKING', createdBy: null },
      health: {
        allergies: [],
        otherAllergies: 'camarão',
        contraindications: [],
      },
    });
    await open(undefined, '/app/pacientes/juliana?aba=dados');
    expect(screen.getByText('Celular não informado')).toBeVisible();
    expect(screen.getByText('CPF não informado')).toBeVisible();
    expect(screen.getByText('Camarão')).toBeVisible();
    expect(
      screen.getByText(/A própria pessoa, pelo link do agendamento, em/),
    ).toBeVisible();
  });
});

describe('alergias', () => {
  const NONE = { allergies: [], otherAllergies: null, contraindications: [] };
  const see = async (health: PatientView['health'], as: 'ana' | 'carla') => {
    one = patientView({ health });
    return open({ as });
  };

  it('diz a orientação e as contraindicações', async () => {
    await see(
      {
        ...{ allergies: ['LATEX', 'DIPYRONE'], otherAllergies: 'camarão' },
        contraindications: ['DIABETES'],
      },
      'carla',
    );
    expect(
      screen.getByText('Alergia: látex, dipirona e camarão.'),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Não usar luvas nem materiais de látex. Não indicar dipirona.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Contraindicações: diabetes')).toBeVisible();
  });

  it('só a contraindicação', async () => {
    await see({ ...NONE, contraindications: ['KELOID'] }, 'ana');
    expect(screen.getByText('Contraindicações: queloide.')).toBeVisible();
    expect(screen.getByText('Alergias: não informadas')).toBeVisible();
  });

  it('nenhuma conhecida', async () => {
    await see({ ...NONE, allergies: ['NONE_KNOWN'] }, 'ana');
    expect(screen.getByText(/^Nenhuma alergia conhecida/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Preencher' })).toBeNull();
  });

  it('não informadas: Preencher abre a seção Saúde', async () => {
    const { user } = await see(NONE, 'ana');
    await user.click(screen.getByRole('button', { name: 'Preencher' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Editar cadastro' }),
    );
    expect(dialog.getByRole('tab', { selected: true })).toHaveTextContent(
      'Saúde',
    );
  });

  it('quem só consulta não preenche', async () => {
    await see(NONE, 'carla');
    expect(screen.getByText('Alergias não informadas')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Preencher' })).toBeNull();
  });

  it('ficam ocultas no acesso de suporte', async () => {
    one = patientView({ health: null });
    await open({ session: viewedSession() });
    expect(screen.getByText(/oculto no acesso de suporte/)).toBeVisible();
  });
});

describe('faixas', () => {
  it('incompleto e duplicado, com o que cada papel pode fazer', async () => {
    one = patientView({}, quickRow());
    const { user } = await open();
    expect(screen.getByText(/têm o mesmo celular/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Completar agora' }));
    expect(
      await screen.findByRole('dialog', { name: 'Editar cadastro' }),
    ).toBeVisible();
  });

  it('a recepção vê o duplicado como etiqueta', async () => {
    one = patientView({}, quickRow());
    await open({ as: 'fernanda' });
    expect(screen.queryByText(/têm o mesmo celular/)).toBeNull();
    expect(screen.getByText('Possível duplicado')).toBeVisible();
  });

  it('o menor, com o celular do responsável', async () => {
    one = patientView(
      {
        guardian: {
          ...{ name: 'Renata Dias', relationship: 'MOTHER' },
          ...{ cpf: '11144477735', phone: '11933457781', patientId: 'renata' },
        },
      },
      minorRow(),
    );
    await open(undefined, '/app/pacientes/manuela?aba=dados');
    expect(
      screen.getByText(/Renata Dias \(mãe\), \(11\) 93345-7781\. O resp/),
    ).toBeVisible();
    expect(screen.getByText('(11) 93345-7781 (responsável)')).toBeVisible();
    expect(
      screen.getByText(
        'Renata Dias (mãe) · CPF 111.444.777-35 · (11) 93345-7781',
      ),
    ).toBeVisible();
  });
});

describe('ações', () => {
  it('editar atualiza a página com a resposta', async () => {
    const calls = answerPatch({ name: 'Juliana Prado Lima' });
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Editar cadastro' }),
    );
    await user.type(dialog.getByLabelText('Nome completo'), ' Lima');
    await user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));
    expect(
      await screen.findByRole('heading', { name: 'Juliana Prado Lima' }),
    ).toBeVisible();
    expect(calls).toHaveLength(1);
  });

  it('reativa pela página, e a falha solta o botão', async () => {
    one = patientView({ isActive: false });
    server.use(
      http.post(apiUrl('/patients/:id/reactivate'), () =>
        apiErrorResponse(409, 'CONFLICT', 'Tente outra vez.'),
      ),
    );
    const { user } = await open();
    expect(screen.getByText('Inativo')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reativar' }));
    await toast('Tente outra vez.');
    expect(screen.getByRole('button', { name: 'Reativar' })).toBeEnabled();
    server.use(
      http.post(apiUrl('/patients/:id/reactivate'), () => {
        one = { ...one, isActive: true };
        return HttpResponse.json(one);
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Reativar' }));
    await toast('Juliana Prado: cadastro reativado.');
    expect(screen.queryByText('Inativo')).toBeNull();
  });

  it('em somente leitura, os botões ganham o cadeado', async () => {
    server.use(
      http.get(apiUrl('/subscription'), () => HttpResponse.json(lockedView())),
    );
    const { user } = await open({ session: sessionIn('READ_ONLY') });
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    expect(
      screen.queryByRole('dialog', { name: 'Editar cadastro' }),
    ).toBeNull();
  });
});

describe('promoções', () => {
  it('marca com o jeito do pedido', async () => {
    const calls = answerPatch({
      noPromotions: true,
      promotions: {
        ...{ at: '2026-12-22T15:00:00.000Z', by: 'Ana Lima', via: 'WHATSAPP' },
      },
    });
    const { user } = await open();
    const promotions = card('Promoções');
    expect(promotions.getByText('Recebe')).toBeVisible();
    await user.click(promotions.getByRole('button'));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Não quer receber promoções' }),
    );
    await user.selectOptions(
      dialog.getByLabelText('Como foi o pedido'),
      'Pelo WhatsApp',
    );
    await user.click(dialog.getByRole('button', { name: 'Marcar' }));
    await toast('Juliana Prado não recebe mais promoções.');
    expect(calls[0].body).toEqual({
      ...{ noPromotions: true, promotionsVia: 'WHATSAPP' },
    });
    expect(
      card('Promoções').getByText(
        'Marcado por Ana Lima, em 22/12/2026, às 12:00, a pedido da pessoa (pelo WhatsApp).',
      ),
    ).toBeVisible();
  });

  it('desmarca só com a confirmação, e a falha fica na janela', async () => {
    one = patientView({
      noPromotions: true,
      promotions: { at: '2026-12-22T15:00:00.000Z', by: null, via: null },
    });
    server.use(
      http.patch(apiUrl('/patients/:id'), () =>
        apiErrorResponse(409, 'CONFLICT', 'Tente outra vez.'),
      ),
    );
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Desmarcar' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Voltar a enviar promoções?' }),
    );
    expect(dialog.getByText(/a própria pessoa, pelo link/)).toBeVisible();
    const confirm = dialog.getByRole('button', { name: 'Desmarcar' });
    expect(confirm).toBeDisabled();
    await user.click(dialog.getByRole('checkbox'));
    await user.click(confirm);
    expect(await dialog.findByText('Tente outra vez.')).toBeVisible();
    const calls = answerPatch({ noPromotions: false, promotions: null });
    await user.click(confirm);
    await toast('Juliana Prado voltou a receber promoções.');
    expect(calls[0].body).toEqual({
      ...{ noPromotions: false, confirmedPromotions: true },
    });
  });
});

describe('indicações', () => {
  const referral = (n: number, isActive = true): Referral => ({
    ...{ id: `p${n}`, name: `Pessoa ${n}`, isActive },
    createdAt: '2025-04-08T15:00:00.000Z',
  });

  it('mostra 5, e o resto ao pedir', async () => {
    one = patientView({
      origin: 'REFERRAL',
      referredBy: { patientId: 'paula', name: 'Paula Nunes' },
      referrals: [1, 2, 3, 4, 5, 6].map((n) => referral(n, n !== 2)),
    });
    const { user, path } = await open();
    const referrals = card('Indicações');
    expect(referrals.getByRole('link', { name: 'Paula Nunes' })).toBeVisible();
    expect(referrals.getAllByRole('listitem')).toHaveLength(5);
    expect(referrals.getByText('Inativo')).toBeVisible();
    await user.click(referrals.getByRole('button', { name: 'Ver todos (6)' }));
    expect(referrals.getAllByRole('listitem')).toHaveLength(6);
    await user.click(referrals.getByRole('link', { name: 'Pessoa 6' }));
    await waitFor(() => expect(path()).toBe('/app/pacientes/p6'));
  });

  it('ninguém ainda, e quem indicou só pelo nome', async () => {
    one = patientView({
      ...{ origin: 'REFERRAL', referredBy: { patientId: null, name: 'Bia' } },
    });
    await open();
    expect(card('Indicações').getByText('Ninguém ainda')).toBeVisible();
    expect(card('Indicações').getByText('Indicação, de Bia')).toBeVisible();
    expect(card('Indicações').queryByRole('link')).toBeNull();
  });
});

describe('quando não abre', () => {
  it.each([
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION_ERROR'],
  ])('o paciente não existe (%i)', async (status, code) => {
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        apiErrorResponse(status, code, 'Não achei.'),
      ),
    );
    renderApp('/app/pacientes/nada', { as: 'ana' });
    expect(
      await screen.findByText('Este paciente não foi encontrado'),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Voltar para a lista de pacientes' }),
    ).toHaveAttribute('href', '/app/pacientes');
  });

  it('a falha deixa tentar de novo', async () => {
    let fails = true;
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        fails
          ? apiErrorResponse(429, 'RATE_LIMITED', 'Muitos pedidos.')
          : HttpResponse.json(one),
      ),
    );
    const { user } = renderApp('/app/pacientes/juliana', { as: 'ana' });
    const again = await screen.findByRole('button', { name: 'Tentar de novo' });
    fails = false;
    await user.click(again);
    expect(
      await screen.findByRole('heading', { name: 'Juliana Prado' }),
    ).toBeVisible();
  });
});
