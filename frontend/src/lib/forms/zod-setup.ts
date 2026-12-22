import { config } from 'zod';

// Ao montar um schema, o zod testa se pode usar `eval`. A CSP bloqueia, e cada
// teste viraria um aviso no registro de bloqueios da API.
config({ jitless: true });
