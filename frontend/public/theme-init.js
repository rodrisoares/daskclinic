// Põe o tema guardado neste aparelho antes de a página aparecer, para o escuro
// não piscar em claro. Fica num arquivo próprio porque a CSP bloqueia script
// embutido. A chave e as cores são as mesmas do src/lib/theme/theme.ts.
(function () {
  var theme = null;
  try {
    theme = window.localStorage.getItem('daskclinic:theme');
  } catch (error) {
    // Sem armazenamento, fica o claro.
  }
  // O site de vendas, na raiz, é sempre claro.
  if (theme !== 'dark' || window.location.pathname === '/') return;
  document.documentElement.classList.add('dark');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#25272c');
})();
