# Pruebas del servidor

Pruebas de lo que corre en Netlify Functions (`servidor/`, `netlify/functions/`), con Node 22 y sin compilar: Node quita los tipos al vuelo. Esta carpeta está excluida de `tsconfig.json`, así que no afecta `tsc` ni `npm run build`. No usa la red: los simuladores escuchan en 127.0.0.1.

## Correr

Siempre desde `calendario/`:

```sh
bash pruebas/correr.sh              # todas las suites (*.test.ts y *.test.mts)
bash pruebas/correr.sh google       # sólo las que tienen "google" en la ruta
VER=1 bash pruebas/correr.sh        # con la salida completa de cada una
```

Una sola suite:

```sh
node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/google/cuenta.test.ts
```

Cada suite imprime una línea `OK …` o `MAL …` por comprobación y termina con código 1 si hubo algún `MAL`. `correr.sh` resume por suite y también falla si una suite no imprimió ningún resultado o se cayó.

## Piezas

- `registrar.mjs` y `hooks.mjs`: ganchos de módulos. `@netlify/blobs` va a `blobs-mock.mjs`, `@/…` a la raíz de `calendario/`, y los imports sin extensión prueban `.ts`, `.tsx`, `.mts` y `/index.ts`. Los `.tsx` se transpilan con TypeScript (JSX de React), así una prueba puede armar un componente con `react-dom/server` (p. ej. `regalones/dibujo.test.ts`). Las rutas salen de `import.meta.url` (no hay rutas de una máquina en particular).
- `blobs-mock.mjs`: Netlify Blobs en memoria, con ETag (`onlyIfNew`, `onlyIfMatch`), `get` / `getWithMetadata` / `getMetadata` / `set` / `setJSON` / `delete` / `list`. Ganchos: `globalThis.__blobsHook = async (operacion, clave, valor, almacen) => …` se espera antes de cada operación (para demorar, contar o lanzar), y `globalThis.__blobsSinEtag = true` imita al simulador local de Netlify, que no entrega ETag. `reiniciarBlobs()` borra todo.
- `google/clave-prueba.ts`: arma el JSON de una cuenta de servicio **de prueba** (par RSA nuevo con `generateKeyPairSync`, nunca una clave real), en crudo y en base64, con un `token_uri` trampa que el código tiene que ignorar.
- `google/mock-token.mts`: simulador del endpoint de token de Google (verifica la firma RS256 con la clave pública registrada, `iss`, `aud`, `scope`, `iat`/`exp`; desfase de reloj, cuentas deshabilitadas o borradas, 503, demoras y fallas inyectables; cuenta los POST). Se monta dentro de otro servidor `node:http` con `mock.atender(req, res)`, y `mock.verificar("Bearer …")` dice si un token lo emitió él (la firma completa está al inicio del archivo).
- `google/mock-google.mts`: simulador fiel de la Calendar API v3 (eventos, instancias y ACL) más el `/token`, en un solo `node:http` en 127.0.0.1 y puerto al azar. Escrito contra la documentación de Google, no contra el transporte; lo que Google no documenta queda detrás de un interruptor con su valor por omisión. Trae fallas inyectables por pedido, actores que cambian el calendario como lo haría cada cliente («web», «iPhone», «invitación», «cumpleaños») y un registro de pedidos (la API completa está al inicio del archivo).
- `h.ts`: arnés de punta a punta del motor con Google: motor real (`servidor/sincronizar.ts`) + transporte real + simulador + Blobs en memoria (`arrancar`, `familia`, `conexionGoogle`, `sync`, `proyeccion`, `comparar`…).
- `google/arnes-api.ts`: arnés de las pruebas de la API (`api-calendario.mts` llamada como la llama Netlify, con el simulador y la clave de prueba).
- `google/simulador-local.ts`: no es una suite. Levanta el simulador con un calendario «Familia» para probar el panel a mano con `netlify dev` (ver README → Calendario de Google → Probar en local).

## Suites

- `infra.test.ts`: los ganchos, el mock de Blobs y el simulador de token montado en otro servidor.
- `equipo/aviso.test.ts`: la franja de equipo sin unir, sin navegador: `esFamiliaDeEjemplo` (`lib/ejemplo.ts`, con sus casos de familia propia) y que «Usar sólo en este equipo» se olvide al unirse o crear la familia (`lib/datos/nube.ts`, con un `localStorage` en memoria).
- `comidas/*.test.ts`: el menú por espacios (`lib/comidas.ts`, `lib/compras.ts`, `normalizar`), sin navegador: `espacios`, `normalizar`, `compras` (la lista que sale del menú), `compatibilidad` y `sin-red` (equipos con la versión anterior), `conservar-nota` y `repetir` («Repetir la semana pasada» y su «Deshacer», que quita sólo las comidas copiadas que siguen igual; y la fila que los guarda de a uno, con un modelo de la nube que recibe los guardados al revés).
- `cantidades/*.test.ts`: cantidades con fracciones y «🚰 No se compra», sin navegador. `lector` (`leerCantidad`, `cantidadAlComienzo` e `interpretarCompra` de `lib/cantidades.ts`: fracciones con glifo o con barra, mixtos, coma y punto de miles, palabras, rangos, negativos, cero, máximos por unidad y lo que se escribe a mano en Compras), `formato` (`textoCantidad`, `textoParaEditar`, singular y plural, ida y vuelta texto → número → texto en todas las unidades, `redondeoCocina` y cómo queda en Generar lista) y `no-se-compra` (qué es agua de la casa, Generar lista, normalizar con `alimentoId`, `alimentos` y `glosario`, la tabla de reposición del esquema 3 y `api-datos.mts` de verdad con un equipo de esquema 2 guardando 300 veces al azar).
- `regalones/*.test.ts`: 🐾 Regalones, sin navegador. `logica` (`lib/regalones.ts` y `lib/tareas.ts`: animales y nombres, la energía de cada día con sus números, la medianoche de Santiago y los cambios de hora de 2026, dormir de noche, textos sin «triste» ni parecidos, crecimiento, energía que vale, compactar, y `planMarcar` / `planEditar` iguales a la versión publicada sin regalones: `viejo.ts`, con 700 casos al azar) y `datos` (normalizar, respaldo, familia nueva, `RepositorioLocal`, `api-datos.mts` de verdad con dos equipos marcando a la vez con demoras al azar, y un equipo viejo que guarda sin borrarlos) y `dibujo` (`lib/regalonesDibujo.ts` y `components/RegalonDibujo.tsx`: los 675 dibujos posibles, nunca tristes, la noche distinta de «le falta energía», lo que ganó, sin `id` ni texto, y que todas las animaciones de `.reg-` estén dentro de `prefers-reduced-motion: no-preference`; el pingüino sin ceño y la luna y las «z» dentro del cielo) y `correcciones` (los arreglos de la última verificación: toques dobles y borrar con `energiaAlGuardar`, en miles de órdenes con dos equipos; guardar con la red cortada; adopción por hora con margen; una vez ↔ repetida en cadena y 500 historias al azar sin refs repetidas ni energía perdida; respaldo de 150 000 movimientos; nombres invisibles; el cariño en la burbuja; cuándo se festeja). `regalones/navegador.e2e.mjs` (manual, no la corre `correr.sh`; necesita `npm run build` y Playwright): lo mismo en Chromium con la app compilada y la nube local, pared y celular a la vez, más doble toque y borrar, sin red (no guarda ni festeja) y adoptar sin red en una familia de antes; con `--viejo <out de la versión publicada>`, también ese equipo de verdad.
- `recetas/importar.test.ts`: «📥 Importar receta» (`servidor/importar.ts` y lo que cambia en `servidor/dictados.ts`): tipo de la foto, texto pegado, direcciones que no se aceptan (locales, privadas, redes sociales), página → texto (JSON-LD y texto del artículo, páginas rotas), el lector de páginas con una red falsa (redirecciones a direcciones privadas, plazos, tamaños), la API y la corrida con el simulador de Gemini (foto, texto, enlace, cupo, errores, guardado) y los textos de la app. `recetas/importar.e2e.mjs` (manual, no la corre `correr.sh`) hace lo mismo en un Chromium con la app compilada.
- `recetas/juntar.test.ts`: arreglos de Recetas sin navegador (`lib/recetas-juntar.ts`, `quitarRecetaDelPlan` de `lib/comidas.ts` y lo nuevo de `lib/dictados/textos.ts`): juntar dos ediciones de una receta (campos, ingredientes por id, pasos con `diff3`, dudas), los choques y lo elegido, una receta borrada en otro equipo (`ponerReceta`, que no revive), un modelo de la nube con versiones y 409, 300 pares de ediciones al azar, `hayCambiosReceta` (preguntar antes de salir), borrar una receta del menú (hoy y antes queda el nombre), buscar por ingrediente, el aviso de una foto que no subió y el avance de dictar con la nube llena o sin internet.
- `google/cuenta.test.ts`: `servidor/google/cuenta.ts` (lectura de `GOOGLE_CUENTA_SERVICIO`, JWT, caché y pedidos simultáneos, renovación, desfase de reloj, tabla de errores, plazos y que la aserción nunca salga hacia otro sitio).
- `google/mock.test.ts`: el simulador de Google contra lo documentado (cada regla importante tiene un caso).
- `google/ids.test.ts`: `servidor/google/ids.ts` (id reversible a partir del UID, generaciones, ids ajenos y de prueba).
- `google/serie.test.ts`: `servidor/google/serie.ts` (del listado a series y .ics, leído con `leerRecurso` como el motor; marca `cfh`).
- `google/escritura.test.ts`: `servidor/google/escritura.ts` (`planear` como función pura, cuerpos de hora, insert, días cambiados al recrear).
- `google/transporte.test.ts`: `servidor/google/transporte.ts` contra el simulador (contrato del motor, listado completo o error, tabla de errores por motivo, `If-Match`, 401, plazos, crear/actualizar/borrar), `servidor/proveedores.ts` y la revisión de repeticiones con BYSETPOS.
- `google/compartir.test.ts`: `servidor/google/compartir.ts` (ACL: permisos por rol, invitar, cambiar permiso, quitar, guardas, caso «manual»).
- `google/motor.test.ts`: punta a punta con `h.ts` (subir, traer, cambios de los dos lados, borrados, lápidas, avisos, sin hora de término, días cambiados…), unos 25 s.
- `google/fuzz.test.ts`: cambios al azar en la pared, la web y el iPhone; después de cada paso la pared y Google tienen que verse igual. Por omisión 6 semillas × 40 pasos (≈1 min); `FUZZ_SEMILLAS=3,7` (separadas por coma), `FUZZ_PASOS=80`, `FUZZ_CONFIG=n` (una combinación fija de interruptores, para repetir un MAL) y `FUZZ_VER=1` (muestra las escrituras y las piezas de Google que difieren).
- `google/api.test.ts`: `api-calendario.mts` con Google (GET, `/probar` con cada caso, `/conectar`, `/desconectar`) y la función programada.
- `google/compartir-api.test.ts`: `/personas`, `/invitar`, `/permiso`, `/quitar` y `/dueno`.

## Reglas para suites nuevas

- Nombre `*.test.ts` o `*.test.mts`, con `import` (módulo ES; se puede usar `await` arriba).
- Nada de claves reales ni de red: `GOOGLE_TOKEN_URL`, `GOOGLE_API_URL` e `ICLOUD_CALDAV_URL` apuntan a simuladores en 127.0.0.1 (el código ignora las de Google si no son `http://127.0.0.1` o `localhost`).
- Imprimir `OK …` / `MAL …` y terminar con `process.exit(malas ? 1 : 0)`; cerrar los servidores al final.
