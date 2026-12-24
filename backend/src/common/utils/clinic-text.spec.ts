import {
  inClinic,
  joinNames,
  ofClinic,
  theClinic,
  toClinic,
} from './clinic-text';

it('concorda com "Clínica" e não supõe o gênero dos outros nomes', () => {
  expect(ofClinic('Clínica Modelo')).toBe('da Clínica Modelo');
  expect(inClinic('Clinica Modelo')).toBe('na Clinica Modelo');
  expect(theClinic('Clínica Modelo')).toBe('A Clínica Modelo');
  expect(ofClinic('Instituto Aurora')).toBe('de Instituto Aurora');
  expect(inClinic('Instituto Aurora')).toBe('em Instituto Aurora');
  expect(theClinic('Instituto Aurora')).toBe('Instituto Aurora');
  expect(toClinic('Clínica Modelo')).toBe('à Clínica Modelo');
  expect(toClinic('Instituto Aurora')).toBe('a Instituto Aurora');
});

it('junta os nomes', () => {
  expect(joinNames([])).toBe('');
  expect(joinNames(['Ana'])).toBe('Ana');
  expect(joinNames(['Ana', 'Bia', 'Carla'])).toBe('Ana, Bia e Carla');
});
