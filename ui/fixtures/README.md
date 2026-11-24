# fixtures/

Datos de ejemplo que usa el backend simulado (`src/lib/ipc/mock.ts`) para desarrollar y probar la UI en el navegador, sin Tauri.

- Hoy está vacía: el único comando (`app_info`) devuelve datos fijos definidos en `mock.ts`.
- Los árboles de ejemplo (`*.json`) llegan con los changes que los usan (a partir de 1.4).
- Cada fixture debe coincidir con los tipos generados en `src/lib/ipc/bindings.ts`.
- Los fixtures que salgan de discos reales se anonimizan con `barrendero-cli dump --anonymize` antes de entrar en el repo.

El backend simulado se usa automáticamente fuera de Tauri (`pnpm dev`, Playwright) y se puede forzar dentro de Tauri con `VITE_BACKEND=mock`.
