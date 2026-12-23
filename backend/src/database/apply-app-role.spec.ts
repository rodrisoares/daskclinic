import { Client } from 'pg';
import { applyAppRole } from './apply-app-role';

const env = {
  DATABASE_URL: 'postgresql://daskclinic_app:senha-api@localhost:5432/x',
  DIRECT_URL: 'postgresql://postgres:senha-dono@localhost:5432/x',
};

let connect: jest.SpyInstance;
let query: jest.SpyInstance;
let end: jest.SpyInstance;
let superuser: boolean;
let roleExists: boolean;
let failOn: RegExp | null;

beforeEach(() => {
  superuser = true;
  roleExists = false;
  failOn = null;
  connect = jest.spyOn(Client.prototype, 'connect') as jest.SpyInstance;
  connect.mockResolvedValue(undefined);
  end = jest.spyOn(Client.prototype, 'end') as jest.SpyInstance;
  end.mockResolvedValue(undefined);
  query = jest.spyOn(Client.prototype, 'query') as jest.SpyInstance;
  query.mockImplementation((sql: string) => {
    if (failOn?.test(sql)) return Promise.reject(new Error('recusado'));
    if (sql.includes('current_user')) {
      return Promise.resolve({
        rows: [{ name: 'postgres', rolsuper: superuser }],
      });
    }
    return Promise.resolve({ rows: [], rowCount: roleExists ? 1 : 0 });
  });
});

afterEach(() => jest.restoreAllMocks());

const commands = () => query.mock.calls.map(([sql]) => String(sql));

it.each([
  [false, 'criado'],
  [true, 'atualizado'],
])('com o papel existente = %s, diz %s, sem a senha', async (exists, word) => {
  roleExists = exists;
  const message = await applyAppRole(env);

  expect(message).toContain(`papel daskclinic_app ${word} no banco x`);
  expect(message).not.toContain('senha-');
  expect(commands()).toContain('COMMIT');
  expect(end).toHaveBeenCalled();
});

it('um erro no meio desfaz tudo e fecha a conexão', async () => {
  failOn = /ROLE/;
  await expect(applyAppRole(env)).rejects.toThrow('recusado');

  expect(commands()).toContain('ROLLBACK');
  expect(commands()).not.toContain('COMMIT');
  expect(end).toHaveBeenCalled();
});

it('recusa quem não é superusuário, sem mudar nada', async () => {
  superuser = false;
  await expect(applyAppRole(env)).rejects.toThrow('não é superusuário');
  expect(commands()).not.toContain('BEGIN');
});

it('sem achar o papel de quem conectou, também recusa', async () => {
  query.mockResolvedValue({ rows: [], rowCount: null });
  await expect(applyAppRole(env)).rejects.toThrow('entra como "?"');
  expect(commands()).not.toContain('BEGIN');
});

it('recusa a DIRECT_URL ausente ou de outro banco, sem conectar', async () => {
  await expect(
    applyAppRole({ DATABASE_URL: env.DATABASE_URL }),
  ).rejects.toThrow('DIRECT_URL não definida');
  await expect(
    applyAppRole({
      ...env,
      DIRECT_URL: env.DIRECT_URL.replace('5432', '5434'),
    }),
  ).rejects.toThrow('bancos diferentes');
  expect(connect).not.toHaveBeenCalled();
});

it('sem conexão, explica o motivo sem a senha', async () => {
  connect.mockRejectedValue(
    Object.assign(new Error('x'), { code: 'ECONNREFUSED' }),
  );
  const error: Error = await applyAppRole(env).then(
    () => new Error('não falhou'),
    (err: Error) => err,
  );
  expect(error.message).toContain('não respondeu em localhost:5432');
  expect(error.message).not.toContain('senha-');
});
