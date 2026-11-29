// Every page is prerendered and served as plain HTML and CSS (D1): no client-side router, no
// framework JavaScript. The little the browser needs is an inline script (D4, D6).
export const prerender = true;
export const csr = false;
export const trailingSlash = 'always';
