import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type {
  PatientCheck,
  PatientSuggestion,
  PatientsList,
  PatientView,
} from '@/lib/patients/patients-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  minorRow,
  patientsList,
  patientView,
  suggestion,
  TAGS,
} from '@/test/patients';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { setTableWidth } from '@/test/table-size';

let list: PatientsList;
let check: PatientCheck;
let one: PatientView;
let found: PatientSuggestion[];
let searches: Record<string, string>[];

beforeEach(() => {
  setTableWidth();
  Element.prototype.scrollIntoView = vi.fn();
  list = patientsList();
  check = { phoneOwners: [], cpfOwner: null };
  one = patientView();
  found = [suggestion()];
  searches = [];
  server.use(
    http.get(apiUrl('/patients'), () => HttpResponse.json(list)),
    http.get(apiUrl('/patients/suggestions'), ({ request }) => {
      searches.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ patients: found });
    }),
    http.get(apiUrl('/patients/:id'), () => HttpResponse.json(one)),
    http.post(apiUrl('/patients/check'), () => HttpResponse.json(check)),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof renderApp>['user'];
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });
/** Uma data de nascimento de quem tem 16 anos, em qualquer dia. */
const MINOR_BIRTH = `0101${new Date().getFullYear() - 16}`;

async function openNew(mode: 'Rápido' | 'Completo' = 'Rápido') {
  const view = renderApp('/app/pacientes', { as: 'ana' });
  await view.user.click(
    await screen.findByRole('button', { name: 'Novo paciente' }),
  );
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Novo paciente' }),
  );
  if (mode === 'Completo') {
    await view.user.click(dialog.getByRole('button', { name: mode }));
  }
  return { ...view, dialog };
}
type Dialog = Awaited<ReturnType<typeof openNew>>['dialog'];

const next = (user: User, dialog: Dialog) =>
  user.click(dialog.getByRole('button', { name: 'Continuar' }));

/** Muitos campos digitados um a um. */
const LONG = 20_000;

describe('cadastro rápido', { timeout: LONG }, () => {
  it('avisa do celular repetido e cadastra assim mesmo', async () => {
    check = {
      phoneOwners: [{ id: 'renata', name: 'Renata Dias', isActive: true }],
      cpfOwner: null,
    };
    const { calls, answer } = recordCalls();
    answer('post', '/patients', () =>
      patientView({ name: 'Léo Dias', missing: ['CPF', 'BIRTH_DATE'] }),
    );
    const { user, dialog } = await openNew();
    await waitFor(() =>
      expect(dialog.getByLabelText('Nome e sobrenome')).toHaveFocus(),
    );
    await user.click(dialog.getByRole('button', { name: 'Cadastrar' }));
    expect(await dialog.findByText('Escreva nome e sobrenome.')).toBeVisible();
    await user.type(dialog.getByLabelText('Nome e sobrenome'), 'Léo Dias');
    await user.type(dialog.getByLabelText('Celular com DDD'), '11933457781');
    expect(
      await dialog.findByText(/Esse celular já está em/),
    ).toHaveTextContent('Renata Dias');
    const google = dialog.getByRole('button', { name: 'Google' });
    await user.click(google);
    await user.click(google);
    expect(google).toHaveAttribute('aria-pressed', 'false');
    await user.click(dialog.getByRole('button', { name: 'Instagram' }));
    await user.click(dialog.getByRole('button', { name: 'Cadastrar' }));

    expect(await dialog.findByText('Cadastro de Léo Dias feito')).toHaveFocus();
    expect(calls.at(-1)?.body).toEqual({
      ...{ mode: 'QUICK', name: 'Léo Dias', phone: '11933457781' },
      ...{ origin: 'INSTAGRAM' },
      ...{ referredByPatientId: null, referredByName: null },
    });
    await user.click(dialog.getByRole('button', { name: 'Cadastrar outro' }));
    expect(dialog.getByLabelText('Nome e sobrenome')).toHaveValue('');
  });

  it('a indicação é de um paciente ou de um nome', async () => {
    const { user, dialog } = await openNew();
    await user.click(dialog.getByRole('button', { name: 'Indicação' }));
    await user.type(dialog.getByLabelText('Quem indicou'), 'ren');
    await user.click(await dialog.findByRole('option', { name: /Renata/ }));
    expect(dialog.getByText('Renata Dias')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Trocar' }));
    await user.click(dialog.getByRole('button', { name: /digitar o nome/ }));
    expect(dialog.getByLabelText('Nome de quem indicou')).toBeVisible();
  });
});

describe('cadastro completo', { timeout: LONG }, () => {
  it('passa pelas etapas de um menor e revisa', async () => {
    const { calls, answer } = recordCalls();
    answer('post', '/patients', () =>
      patientView(
        {
          name: 'Manuela Dias',
          guardian: {
            ...{ name: 'Renata Dias', cpf: '11144477735' },
            ...{ phone: '11933457781', relationship: 'MOTHER' },
            patientId: 'renata',
          },
          noPromotions: true,
        },
        minorRow(),
      ),
    );
    const { user, dialog } = await openNew('Completo');
    await user.type(dialog.getByLabelText('Nome completo'), 'Manuela Dias');
    await user.type(dialog.getByLabelText('Data de nascimento'), MINOR_BIRTH);
    const guardian = within(
      await dialog.findByRole('group', { name: /Responsável legal/ }),
    );
    await next(user, dialog);
    expect(
      await guardian.findAllByText('Obrigatório para menor de idade.'),
    ).toHaveLength(3);

    await user.click(
      guardian.getByRole('button', { name: 'Usar quem já é paciente' }),
    );
    await user.type(
      guardian.getByLabelText('Buscar quem já é paciente'),
      'ren',
    );
    await user.click(await guardian.findByRole('option', { name: /Renata/ }));
    expect(searches.at(-1)).toMatchObject({ adultsOnly: 'true' });
    expect(guardian.getByLabelText('CPF do responsável')).toHaveValue(
      '111.444.777-35',
    );
    await user.selectOptions(guardian.getByLabelText('Parentesco'), 'MOTHER');
    await next(user, dialog);

    await user.click(await dialog.findByRole('button', { name: 'Látex' }));
    await user.click(dialog.getByRole('button', { name: 'Nenhuma conhecida' }));
    expect(dialog.getByRole('button', { name: 'Látex' })).toHaveAttribute(
      ...['aria-pressed', 'false'],
    );
    await user.type(dialog.getByLabelText('Outras alergias'), 'níquel');
    expect(
      dialog.getByRole('button', { name: 'Nenhuma conhecida' }),
    ).toHaveAttribute('aria-pressed', 'false');
    await user.click(dialog.getByRole('button', { name: 'Diabetes' }));
    await next(user, dialog);

    await user.click(dialog.getByRole('button', { name: 'VIP' }));
    await user.click(dialog.getByLabelText(/Não quer receber promoções/));
    await next(user, dialog);

    expect(await dialog.findByText('níquel')).toBeVisible();
    expect(dialog.getByText('Renata Dias (mãe)')).toBeVisible();
    expect(dialog.getByText('VIP, Não quer promoções')).toBeVisible();
    expect(calls).toHaveLength(0);
    await user.click(
      dialog.getByRole('button', { name: 'Cadastrar paciente' }),
    );
    expect(
      await dialog.findByText(/Os termos de Manuela serão assinados por/),
    ).toBeVisible();
    expect(calls.at(-1)?.body).toMatchObject({
      ...{ mode: 'FULL', name: 'Manuela Dias', phone: null },
      ...{ otherAllergies: 'níquel', allergies: [], tagIds: ['vip'] },
      ...{ contraindications: ['DIABETES'], noPromotions: true },
      guardian: { patientId: 'renata', relationship: 'MOTHER' },
    });
  });

  it('o aviso sai com o campo certo, e o Enter confere só a etapa', async () => {
    const { user, dialog } = await openNew('Completo');
    await next(user, dialog);
    const name = dialog.getByLabelText('Nome completo');
    expect(await dialog.findByText('Escreva nome e sobrenome.')).toBeVisible();
    await user.type(name, 'Bia Reis');
    await waitFor(() =>
      expect(dialog.queryByText('Escreva nome e sobrenome.')).toBeNull(),
    );
    await user.type(dialog.getByLabelText('Celular com DDD'), '11933457781');
    await next(user, dialog);
    await next(user, dialog);
    await user.type(await dialog.findByLabelText('E-mail'), 'bia@');
    const back = dialog.getByRole('button', { name: 'Voltar' });
    await user.click(back);
    await user.click(back);
    // O user-event não liga o Enter ao botão que fica fora do formulário.
    const first = dialog.getByLabelText<HTMLInputElement>('Nome completo');
    fireEvent.submit(first.form!);
    expect(await dialog.findByText('Outras alergias')).toBeVisible();
  });

  it('o CPF de um cadastro inativo não passa, e dá para reativar', async () => {
    check = {
      phoneOwners: [],
      cpfOwner: { id: 'juliana', name: 'Juliana Prado', isActive: false },
    };
    const { calls, answer } = recordCalls();
    answer('post', '/patients/juliana/reactivate', () => patientView());
    const { user, dialog } = await openNew('Completo');
    await user.type(dialog.getByLabelText('Nome completo'), 'Juliana Prado');
    await user.type(dialog.getByLabelText('Celular com DDD'), '11993204410');
    await user.type(dialog.getByLabelText(/^CPF/), '52998224725');
    expect(await dialog.findByText(/com o cadastro inativo/)).toBeVisible();
    await next(user, dialog);
    expect(await dialog.findByText('CPF já cadastrado.')).toBeVisible();
    check = { ...check, cpfOwner: { ...check.cpfOwner!, isActive: true } };
    await user.click(dialog.getByRole('button', { name: 'Reativar' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() =>
      expect(dialog.queryByText(/com o cadastro inativo/)).toBeNull(),
    );
  });

  it('a recusa da API volta à etapa do campo', async () => {
    const { answer } = recordCalls();
    answer('post', '/patients', () =>
      apiErrorResponse(409, 'CONFLICT', 'CPF já cadastrado.', {
        fields: { cpf: ['CPF já cadastrado.'] },
      }),
    );
    const { user, dialog } = await openNew('Completo');
    await user.type(dialog.getByLabelText('Nome completo'), 'Paula Nunes');
    await user.type(dialog.getByLabelText('Celular com DDD'), '11974125530');
    for (let step = 0; step < 3; step += 1) await next(user, dialog);
    await user.click(
      await dialog.findByRole('button', { name: 'Cadastrar paciente' }),
    );
    expect(await dialog.findByText('CPF já cadastrado.')).toBeVisible();
    expect(dialog.getByLabelText('Nome completo')).toHaveValue('Paula Nunes');
  });
});

describe('editar cadastro', () => {
  async function openEdit() {
    const view = renderApp('/app/pacientes', { as: 'ana' });
    await view.user.click(
      await screen.findByRole('button', { name: /^Editar.*Juliana/ }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Editar cadastro' }),
    );
    await dialog.findByRole('tablist');
    return { ...view, dialog };
  }
  const save = (user: User, dialog: Dialog) =>
    user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));

  it('leva ao campo com aviso, de qualquer seção', async () => {
    const { user, dialog } = await openEdit();
    await user.clear(dialog.getByLabelText('Nome completo'));
    await user.click(dialog.getByRole('tab', { name: 'Contato e origem' }));
    await save(user, dialog);
    expect(
      await dialog.findByText(
        'Não foi salvo. Corrija os campos com aviso em Identificação.',
      ),
    ).toBeVisible();
    await user.click(dialog.getByRole('tab', { name: 'Identificação' }));
    expect(dialog.getByText('Escreva nome e sobrenome.')).toBeVisible();
  });

  it('desmarcar as promoções pede a confirmação', async () => {
    one = patientView({
      noPromotions: true,
      promotions: {
        at: '2026-11-20T15:00:00.000Z',
        by: 'Fernanda Lopes',
        via: null,
      },
    });
    const { calls, answer } = recordCalls();
    answer('patch', '/patients/juliana', () => patientView());
    const { user, dialog } = await openEdit();
    await user.click(dialog.getByRole('tab', { name: 'Contato e origem' }));
    expect(dialog.getByText(/Marcado por Fernanda Lopes/)).toBeVisible();
    await user.click(dialog.getByLabelText(/Não quer receber promoções/));
    await save(user, dialog);
    expect(
      await dialog.findByText('Confirme que foi um pedido da pessoa.'),
    ).toBeVisible();
    await user.click(dialog.getByLabelText(/pediu para voltar a receber/));
    await save(user, dialog);
    expect(await toast('Cadastro atualizado.')).toBeVisible();
    expect(calls.at(-1)?.body).toEqual({
      ...{ noPromotions: false, confirmedPromotions: true },
    });
  });

  it('sem mudar nada, só fecha', async () => {
    const { user, dialog } = await openEdit();
    await save(user, dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a falha ao abrir deixa tentar de novo', async () => {
    server.use(
      http.get(
        apiUrl('/patients/:id'),
        () => apiErrorResponse(404, 'NOT_FOUND', 'Não foi encontrado.'),
        { once: true },
      ),
    );
    const { user } = renderApp('/app/pacientes', { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: /^Editar.*Juliana/ }),
    );
    expect(await screen.findByText('Não foi encontrado.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByLabelText('Nome completo')).toBeVisible();
  });
});

describe('etiquetas', () => {
  async function openTags(as: 'ana' | 'fernanda') {
    const view = renderApp('/app/pacientes', { as });
    await view.user.click(
      await screen.findByRole('button', { name: /^Editar.*Juliana/ }),
    );
    await view.user.click(
      await screen.findByRole('tab', { name: 'Contato e origem' }),
    );
    return view;
  }

  it('a recepção cria, e a nova já vem marcada', async () => {
    const { calls, answer } = recordCalls();
    const tag = { id: 'nova', name: 'Retoque' };
    let refuse = true;
    answer('post', '/patient-tags', () => {
      if (!refuse) return { tag, tags: [...TAGS, { ...tag, patients: 0 }] };
      refuse = false;
      return apiErrorResponse(409, 'CONFLICT', 'Já existe.', {
        fields: { name: ['Já existe uma etiqueta com este nome.'] },
      });
    });
    const { user } = await openTags('fernanda');
    expect(screen.queryByRole('button', { name: /Renomear ou/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Nova etiqueta' }));
    const field = screen.getByLabelText('Nome da nova etiqueta');
    await user.type(field, '{Enter}');
    expect(screen.getByText('Escreva o nome da etiqueta.')).toBeVisible();
    await user.type(field, 'Retoque{Enter}');
    expect(await screen.findByText(/Já existe uma etiqueta/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Criar' }));
    expect(
      await screen.findByRole('button', { name: 'Retoque', pressed: true }),
    ).toBeVisible();
    expect(calls.at(-1)?.body).toEqual({ name: 'Retoque' });
  });

  it('os donos renomeiam e apagam', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/patient-tags/vip', () => ({
      tags: [TAGS[0], { ...TAGS[1], name: 'Ouro' }],
    }));
    answer('delete', '/patient-tags/vip', () => ({ tags: [TAGS[0]] }));
    const { user } = await openTags('ana');
    await user.click(
      screen.getByRole('button', { name: /Renomear ou apagar/ }),
    );
    await user.click(screen.getByRole('button', { name: /^Renomear.*VIP/ }));
    const field = screen.getByLabelText('Novo nome de VIP');
    await user.clear(field);
    await user.type(field, 'Ouro{Enter}');
    await user.click(
      await screen.findByRole('button', { name: /^Apagar.*Ouro/ }),
    );
    const question = within(await screen.findByRole('alertdialog'));
    expect(question.getByText(/Ela sai de 1 paciente\./)).toBeVisible();
    await user.click(question.getByRole('button', { name: 'Apagar etiqueta' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ouro' })).toBeNull(),
    );
  });
});

describe('busca do topo', () => {
  const field = () => screen.getByRole('combobox', { name: 'Buscar paciente' });

  it('sugere enquanto a pessoa digita e abre a escolhida', async () => {
    found = [
      suggestion(),
      suggestion({ id: 'rui', name: 'Rui', isActive: false }),
    ];
    const { user, path } = renderApp('/app/vendas', { as: 'carla' });
    await user.type(field(), 'r');
    expect(searches).toHaveLength(0);
    await user.type(field(), 'e');
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(screen.getByText('Inativo')).toBeVisible();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(path()).toBe('/app/pacientes/rui');
    expect(field()).toHaveValue('');
  });

  it('o Enter leva a busca para a lista', async () => {
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await user.type(field(), 'paula{Enter}');
    expect(path()).toBe('/app/pacientes');
    expect(
      await screen.findByLabelText('Buscar na lista de pacientes'),
    ).toHaveValue('paula');
  });

  it('sem resultado, quem cadastra abre a janela', async () => {
    found = [];
    const { user, router } = renderApp('/app/vendas', { as: 'fernanda' });
    await user.type(field(), 'zzz');
    await user.click(
      await screen.findByRole('button', { name: 'Cadastrar novo paciente' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Novo paciente' }),
    ).toBeVisible();
    // O F5 não abre a janela de novo.
    expect(router.state.location.state).not.toHaveProperty('newPatient');
  });

  it('quem só consulta não vê o cadastro, e o Esc fecha', async () => {
    found = [];
    const { user } = renderApp('/app/vendas', { as: 'carla' });
    await user.type(field(), 'zzz');
    expect(await screen.findByText('Nenhum paciente encontrado')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Cadastrar/ })).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByText('Nenhum paciente encontrado')).toBeNull();
  });

  it('a falha da busca aparece no lugar', async () => {
    server.use(
      http.get(apiUrl('/patients/suggestions'), () =>
        apiErrorResponse(429, 'TOO_MANY_REQUESTS', 'Muitos pedidos.'),
      ),
    );
    const { user } = renderApp('/app/vendas', { as: 'ana' });
    await user.type(field(), 'ren');
    expect(await screen.findByText(/Não foi possível buscar/)).toBeVisible();
  });
});
