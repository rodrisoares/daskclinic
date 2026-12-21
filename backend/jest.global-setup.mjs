// Os testes rodam em UTC, como o processo da API (src/config/timezone.ts):
// uma data montada no teste dá o mesmo resultado em qualquer máquina. Os
// processos dos testes nascem depois daqui e herdam o TZ.
export default function globalSetup() {
  process.env.TZ = 'UTC';
}
