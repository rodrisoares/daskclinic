import type { SeedContext } from '../seed-part';
import { exampleDays } from './example-notifications';
import { notifications } from './notifications';

type Row = Record<string, unknown>;

/** Os avisos que o seed gravaria nesta hora. */
async function rowsAt(now: Date): Promise<Row[]> {
  const rows: Row[] = [];
  const upsert = ({ create }: { create: Row }) => {
    rows.push(create);
    return Promise.resolve(create);
  };
  const context = { tx: { notification: { upsert } }, now };
  await notifications.run(context as unknown as SeedContext);
  return rows;
}

describe('avisos de exemplo', () => {
  it('cabem nas colunas, sem repetir o id e sem um fixo adiado', async () => {
    const rows = await rowsAt(new Date('2026-12-22T12:00:00Z'));
    expect(rows).toHaveLength(99);
    expect(new Set(rows.map((row) => row.id)).size).toBe(99);
    for (const { title, body, screen, isFixed, snoozedUntil } of rows) {
      expect((title as string).length).toBeLessThanOrEqual(120);
      expect((body as string).length).toBeLessThanOrEqual(500);
      expect((screen as string).length).toBeLessThanOrEqual(80);
      expect(isFixed && snoozedUntil).toBeFalsy();
    }
  });

  it('nenhum é do futuro, nem com o seed de madrugada', async () => {
    // 00:10 de 22/12 em Brasília.
    const now = new Date('2026-12-22T03:10:00Z');
    for (const { createdAt, snoozedUntil } of await rowsAt(now)) {
      expect(createdAt).not.toBeUndefined();
      expect((createdAt as Date) <= now).toBe(true);
      expect(!snoozedUntil || (snoozedUntil as Date) > now).toBe(true);
    }
  });

  it('escreve as datas no fuso de Brasília', () => {
    // Ainda 31/01 em Brasília.
    const days = exampleDays(new Date('2027-02-01T02:00:00Z'));
    expect(days.date(0)).toBe('31/01');
    expect(days.weekday(1)).toBe('segunda, 01/02');
    expect(days.onWeekday(1)).toBe('na segunda, 01/02');
    expect(days.onWeekday(6)).toBe('no sábado, 06/02');
    expect(days.onWeekday(0)).toBe('no domingo, 31/01');
    expect(days.month(-1)).toBe('dezembro');
    expect(days.monthYear(1)).toBe('02/2027');
    expect(days.ago(60)).toBe('31/01, 22:00');
  });
});
