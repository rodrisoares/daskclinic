import {
  databaseName,
  decodeComponent,
  parseDatabaseUrl,
  sameDatabase,
  withUtcSession,
} from './database-url';

describe('parseDatabaseUrl', () => {
  it('aceita postgresql:// e postgres://', () => {
    expect(
      parseDatabaseUrl('postgresql://u:p@localhost:5432/db', 'X').hostname,
    ).toBe('localhost');
    expect(parseDatabaseUrl('postgres://u:p@h/db', 'X').hostname).toBe('h');
  });

  it('recusa um texto que não é URL, sem repetir o valor', () => {
    expect(() =>
      parseDatabaseUrl('senha-secreta sem url', 'DIRECT_URL'),
    ).toThrow('DIRECT_URL não é uma URL válida');
    try {
      parseDatabaseUrl('senha-secreta sem url', 'DIRECT_URL');
    } catch (err) {
      expect((err as Error).message).not.toContain('senha-secreta');
    }
  });

  it('recusa outro protocolo', () => {
    expect(() =>
      parseDatabaseUrl('mysql://u:p@h:3306/db', 'DATABASE_URL'),
    ).toThrow('DATABASE_URL precisa começar com postgresql://');
  });

  it('recusa a URL sem o banco', () => {
    expect(() =>
      parseDatabaseUrl('postgresql://u:p@localhost:5432', 'DATABASE_URL'),
    ).toThrow('DATABASE_URL não diz o banco');
  });
});

describe('databaseName', () => {
  it('lê o nome do banco, com os códigos traduzidos', () => {
    expect(databaseName('postgresql://u:p@h:5432/daskclinic')).toBe(
      'daskclinic',
    );
    expect(databaseName('postgresql://u:p@h/meu%20banco?x=1')).toBe(
      'meu banco',
    );
  });
});

describe('sameDatabase', () => {
  const base = 'postgresql://postgres:a@localhost:5432/daskclinic';

  it('compara host, porta e banco, sem olhar usuário nem senha', () => {
    expect(
      sameDatabase(base, 'postgresql://daskclinic_app:b@LOCALHOST/daskclinic'),
    ).toBe(true);
  });

  it('diferencia o banco, a porta e o host', () => {
    expect(
      sameDatabase(
        base,
        'postgresql://postgres:a@localhost:5432/daskclinic_test',
      ),
    ).toBe(false);
    expect(
      sameDatabase(base, 'postgresql://postgres:a@localhost:5433/daskclinic'),
    ).toBe(false);
    expect(
      sameDatabase(base, 'postgresql://postgres:a@outro:5432/daskclinic'),
    ).toBe(false);
  });
});

describe('decodeComponent', () => {
  it('traduz os códigos da senha', () => {
    expect(decodeComponent('a%40b%3Ac%25')).toBe('a@b:c%');
  });

  it('recusa um % solto com a instrução', () => {
    expect(() => decodeComponent('100%')).toThrow('troque % por %25');
  });
});

describe('withUtcSession', () => {
  const options = (url: string) => new URL(url).searchParams.get('options');

  it('põe a sessão do banco em UTC', () => {
    expect(
      options(withUtcSession('postgresql://app:s@localhost:5432/daskclinic')),
    ).toBe('-c timezone=UTC');
  });

  it('soma ao que a URL já pede, e o UTC vem por último', () => {
    const url = withUtcSession(
      'postgresql://app:s@localhost:5432/daskclinic?options=-c%20role%3Dteste&sslmode=disable',
    );

    expect(options(url)).toBe('-c role=teste -c timezone=UTC');
    expect(new URL(url).searchParams.get('sslmode')).toBe('disable');
  });

  it('mantém o usuário, a senha com código e o banco', () => {
    const url = new URL(
      withUtcSession('postgresql://app:p%40ss@db:5433/daskclinic'),
    );

    expect(url.username).toBe('app');
    expect(url.password).toBe('p%40ss');
    expect(url.host).toBe('db:5433');
    expect(url.pathname).toBe('/daskclinic');
  });
});
