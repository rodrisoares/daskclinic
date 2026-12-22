/** O endereço de uma rota da API: `apiUrl('/ping')`. */
export function apiUrl(path = ''): string {
  return `${import.meta.env.VITE_API_URL}/api${path}`;
}
