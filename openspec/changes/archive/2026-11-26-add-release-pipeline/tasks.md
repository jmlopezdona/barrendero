# Tasks

## 1. Versión única y metadatos del paquete

- [x] 1.1 Subir la versión a `0.1.0` en `[workspace.package]` de `Cargo.toml` y en `ui/package.json` (D4); verificar con `cargo run -p barrendero-cli -- version` y que `Cargo.lock` se actualiza
- [x] 1.2 Añadir a `src-tauri/tauri.conf.json` los metadatos y ajustes de D5 (`publisher`, `copyright`, `category`, descripciones, `targets: ["app", "dmg", "nsis"]`, `macOS.minimumSystemVersion: "13.0"`, `macOS.signingIdentity: "-"`, NSIS en inglés y español con `installMode: "currentUser"`), sin `version`; verificar que `pnpm tauri build --debug --no-bundle` y `pnpm test` (incluida `bindings_are_up_to_date`) siguen pasando
- [x] 1.3 Añadir `dist/` a `.gitignore` y verificar con `git check-ignore dist/release/x`

## 2. Lógica pura del script y sus pruebas

- [x] 2.1 Crear `scripts/release/plan.mjs` (`// @ts-check`, solo biblioteca estándar) con: plan de compilaciones por SO y `--only` (D2), validación de versión `x.y.z` (D3, D4), lectura y comparación de versiones de `Cargo.toml` y `ui/package.json` (D4), nombre normalizado a partir de la ruta que genera Tauri (D6) y texto de `SHA256SUMS-<so>.txt`
- [x] 2.2 Crear `scripts/release/plan.test.mjs` con `node --test`: macOS → `universal-apple-darwin` con `app,dmg`; Windows → x64 solo con `nsis`; `--only` con un target válido e inválido; versiones `0.1.0` válida y `0.1.0-beta` / `0.1` rechazadas; nombres de `Barrendero_0.1.0_universal.dmg` y `Barrendero_0.1.0_x64-setup.exe` (un `.msi` se ignora); formato de sumas compatible con `shasum -c`; y la prueba de coherencia sobre los ficheros reales del repo. Verificar que pasan con `node --test "scripts/**/*.test.mjs"`
- [x] 2.3 Añadir `test:scripts` a `package.json` dentro de `pnpm test`, y extender Prettier y ESLint a `scripts/` (D7); verificar que `pnpm lint` y `pnpm test` pasan y que una versión desalineada en `ui/package.json` hace fallar `pnpm test`

## 3. Script de construcción

- [x] 3.1 Crear `scripts/release/release.mjs` y el script `pnpm release`: comprobaciones previas de D3 (árbol limpio salvo `--allow-dirty`, `VITE_BACKEND` definida → error, versión válida y coherente, targets de Rust instalados con el comando `rustup target add …` exacto si falta alguno); verificar a mano cada rechazo (cambio sin confirmar, `VITE_BACKEND=mock pnpm release`, target ausente simulado con `--only` a uno no instalado) y que sale con código distinto de 0 sin compilar nada
- [x] 3.2 Lanzar `pnpm tauri build --target <t> --bundles <b> --ci` por cada entrada del plan con el entorno sin `VITE_BACKEND`, copiar los paquetes a `dist/release/<versión>/` con nombre normalizado y escribir `SHA256SUMS-<so>.txt` (D6); al terminar, listar ficheros, tamaños y el commit corto. Verificar en el Mac con `pnpm release` que aparecen el `.dmg` universal y las sumas, y que `shasum -a 256 -c SHA256SUMS-macos.txt` da OK

## 4. Documentación

- [x] 4.1 `docs/01-funcional.md`: reescribir RNF-10 (`.dmg` universal, `.exe` x64, sin `.msi` ni ARM64, sin firmar por ahora) y añadir la decisión 14 de §7 (construcción local, sin firma, sin actualizaciones automáticas por RNF-6 y repo privado, 2026-11-26)
- [x] 4.2 `docs/02-arquitectura.md`: §8 con `pnpm release`, tabla de targets y paquetes, versión única, firma *ad hoc* y dónde se activaría la real, salida en `dist/release/`, updater como trabajo futuro; §3 con `scripts/release/` y `dist/`; §7 con las pruebas del script; §9 con los riesgos de Gatekeeper / SmartScreen y del hardware no probado
- [x] 4.3 `docs/03-planificacion.md`: fila 3.1 con el alcance real y un change futuro para firma, notarización y actualizaciones (p. ej. 3.7 `add-signed-updates`, pendiente de cuenta de Apple Developer, certificado, decisión sobre RNF-6 y Ajustes), con su dependencia en el diagrama
- [x] 4.4 `README.md`: `pnpm release` en «Comandos», requisitos extra (targets de Rust en el Mac, descarga de NSIS la primera vez, espacio en `target/`), secciones «Publicar una versión» (D8) e «Instalar» (Gatekeeper con «Abrir igualmente», SmartScreen con «Ejecutar de todas formas»), y la línea de estado; `AGENTS.md`: `pnpm release` y no definir `VITE_BACKEND` al construir. Verificar que los comandos documentados se ejecutan tal cual
- [x] 4.5 Revisar `docs/` (01–04 y `design-hifi/`), `README.md` y `AGENTS.md` frente a lo implementado y actualizar la sección «Impacto en docs/» de `design.md` si algo se desvió

## 5. Comprobación manual en cada SO

- [x] 5.1 macOS (MacBook, Apple Silicon): `pnpm release` desde un árbol limpio; `lipo -archs` del binario dentro del `.app` muestra `x86_64 arm64`; `codesign -dv` muestra firma *ad hoc*; copiar el `.dmg` con la cuarentena puesta (`xattr -w com.apple.quarantine …`), instalar en Aplicaciones y comprobar que macOS ofrece «Abrir igualmente» (no «dañada»); la app arranca en el idioma del sistema, lista unidades, analiza, abre un análisis guardado y muestra el `.app` instalado con candado; leer la ventana sin capturas (ver memoria de comprobación). Anotar que Intel queda sin probar en hardware
- [x] 5.2 Windows 11 x64 (pc-juegos): `pnpm release` desde un árbol limpio deja solo el `.exe` y `SHA256SUMS-windows.txt`; `Get-FileHash` coincide; instalar el `.exe` (sin pedir administrador), comprobar el idioma del instalador y de la app, que arranca sin consola, lista unidades, analiza y que la carpeta de instalación sale con candado; desinstalar. Sin `.msi` ni ARM64 (decisiones del usuario)
- [x] 5.3 Ejecutar `openspec validate add-release-pipeline --strict` y verificar que pasa

## Notas de implementación

- 1.2: `pnpm tauri build --debug --no-bundle` y `pnpm test` pasan con los metadatos nuevos.
- 2.2 / 2.3: `node --test scripts/` falla en Node 24 (toma el directorio por un fichero); se usa `node --test "scripts/**/*.test.mjs"`. ESLint con `--config ui/eslint.config.js` desde la raíz: desde `ui/` ignora `../scripts`. Con `ui/package.json` en 0.1.1, `pnpm test:scripts` falla con «they must match».
- 3.1: comprobados en el Mac los rechazos (árbol sucio, `VITE_BACKEND=mock`, target `x86_64-apple-darwin` ausente, `--only foo`, argumento desconocido): todos salen con código ≠ 0 y sin crear `dist/`. Se instaló después el target con `rustup target add x86_64-apple-darwin`.
- 3.2: `pnpm release --allow-dirty` (árbol con este change sin confirmar) deja `dist/release/0.1.0/Barrendero_0.1.0_macos_universal.dmg` (9,4 MB) y `SHA256SUMS-macos.txt`; `shasum -a 256 -c` da OK. Tauri avisa de que no notariza (sin variables `APPLE_*`), como se espera.
- 5.1 (parcial, por el agente): `lipo -archs` → `x86_64 arm64`; `codesign -dv` → `Signature=adhoc`, `codesign --verify --deep --strict` OK; `Info.plist` con `LSMinimumSystemVersion` 13.0, versión 0.1.0 y categoría `public.app-category.utilities`; `spctl -a` la rechaza (sin notarizar, esperado). El `.app` de release, abierto desde `target/`, muestra Unidades en español con las unidades reales y «Ver último análisis» abre el Explorador del análisis guardado (leído por accesibilidad). El usuario validó después en el Mac la instalación desde el `.dmg` (2026-11-26).
- Sin ARM64 en Windows: el usuario decidió que no se necesita (2026-11-26); se quitó de `plan.mjs`, de las pruebas y de los documentos. Además, `lint:scripts` pasa `--config .prettierrc` a Prettier: sin él, `scripts/` se formateaba con el estilo por omisión (comillas dobles, espacios) y no con el de la UI.

- 5.2: en pc-juegos, `pnpm release` sobre `dac7df6` (árbol limpio) deja los dos `.msi` (en-US, es-ES, 4,5 MB) y el `.exe` (3,2 MB); la CLI de Tauri descargó WiX y NSIS. `Get-FileHash` coincide con `SHA256SUMS-windows.txt` en los tres. Node avisaba `DEP0190` por pasar argumentos con `shell: true`: en Windows el script pasa ahora una sola línea de órdenes. Repetido sobre `51a43d1`: sin el aviso, reemplaza los tres instaladores (la carpeta queda con 4 ficheros) y las sumas siguen coincidiendo. Un primer intento falló con `EPERM` porque el usuario tenía abierto el `.msi` en español; el script se detuvo sin compilar.

- Sin `.msi`: el usuario decidió que basta el `.exe` (2026-11-26). Se quitó `msi` del plan, de `bundle.targets` y `bundle.windows.wix`, de las pruebas y de los documentos.
- 5.2: el usuario validó la instalación del `.exe` en Windows 11 x64 (2026-11-26).

## Workflow follow-up

- Archivar con `/openspec-archive-change add-release-pipeline` con `--skip-specs` (el change no tiene specs).
- Al archivar, marcar 3.1 como hecho en la tabla del hito 3 de `docs/03-planificacion.md`.
- Opcional, a decisión del usuario: etiquetar `v0.1.0` y crear la Release en borrador con `gh release create` (no lo hace el script).
