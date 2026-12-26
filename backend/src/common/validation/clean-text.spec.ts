import { plainToInstance } from 'class-transformer';
import { UpdateProfileDto } from '../../modules/auth/account/account.dto';
import { UpdateClinicProfileDto } from '../../modules/clinic-settings/clinic-settings.dto';
import { cleanText } from './clean-text';

describe('cleanText', () => {
  it('tira o nulo, o meio emoji e os espaços das pontas', () => {
    expect(cleanText(' a\0b \ud83c ')).toBe('ab');
    expect(cleanText('Flor 🌸 ')).toBe('Flor 🌸');
  });

  it('vale nos nomes da clínica e da conta', () => {
    const name = 'Clínica \ud83c';
    expect(plainToInstance(UpdateClinicProfileDto, { name }).name).toBe(
      'Clínica',
    );
    expect(plainToInstance(UpdateProfileDto, { name }).name).toBe('Clínica');
  });
});
