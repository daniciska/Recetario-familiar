# Plan: lo que falta para que el calendario quede como Skylight (o mejor)

Estado al 10 de noviembre de 2026. Hecho y publicado: calendario, menú con colación, recetas, lista de compras
inteligente, quehaceres con estrellas y premios, cuentas regresivas (y repetición anual), PIN para la pared, datos
compartidos entre equipos y calendario de iCloud en ambos sentidos.
Publicado el 10 de noviembre (falta que la familia lo pruebe): menú por ítems, recetas dictadas con Gemini (Fase 4) y
Google Calendar (Fase 2b; publicado el 11 nov con 55acb33 y **conectado por la familia**: el calendario se ve en el
iPhone de la dueña; falta invitar al otro adulto y probar en los dos sentidos).
Publicado en https://calendario-familiar-pared.netlify.app (Netlify, proyecto `calendario-familiar-pared`).
Publicado el 12 de diciembre de 2026 (todo junto, con Next.js 16.4.6): Importar receta, vista del celular, rotación de
modelos de Gemini, fracciones y «🚰 No se compra», Agregar varias recetas, arreglos de Recetas, del probador y de las
tres vueltas de las verificadoras. Revisado en el sitio publicado (iPhone y pared, sin errores; `/api/salud` con Blobs y
Gemini «ok»). Los equipos que tenían la app abierta toman la versión nueva al recargar.
Publicado el 13 de diciembre de 2026: 🐾 Regalones (mascota virtual por niño, opcional y apagada por omisión). Revisado
en el sitio publicado (iPhone y pared: sección en Familia, adoptar, tarjeta en Tareas y «⚡ +energía», sin errores y sin
escribir en la nube). Cada equipo tiene que recargar una vez para que lo que marque le dé energía al regalón.
Publicado el 13 de diciembre de 2026 (en la tarde): 🥛 Alimentos de la casa (datos, pantallas; esquema 4) y 📖 Palabras
de la familia, con los 12 arreglos de la verificación final y las sub-pestañas de Recetas en una sola línea en el
celular. Revisado en el sitio publicado (iPhone y pared: tres sub-pestañas en una línea, lista sugerida de 17 alimentos,
editor de Leche, «¿Las dicen en su casa?», sin errores, sin 5xx y sin escribir en la nube; 66 OK). Cada equipo tiene
que recargar una vez: mientras un equipo no recargue, su *Generar lista* puede borrar lo pendiente de los alimentos.
Falta que la familia lo pruebe en el celular y en la pared, y mandar los audios para proponer palabras.

## Decisiones de la familia

| Tema | Decisión |
|---|---|
| Equipos | Todo Apple: iPhone, iPad, Mac, iCloud. |
| Correo y calendario dedicados | **Apple ID nuevo sólo para el panel** (p. ej. `familia.apellido.panel@icloud.com`). Tiene el correo dedicado y el calendario "Familia", que se comparte con los iPhone de la familia. La app sólo accede a esa cuenta, nunca a las personales. |
| Calendario (9 nov 2026) | **Google Calendar en vez de iCloud**. El calendario "Familia" es del **Gmail de uno de los adultos** (con su rol: madre, padre u otro adulto). Desde el panel se **invita al otro adulto** como **editor** (ve y cambia eventos) o **solo lectura**, y Google le manda la invitación por correo. El panel entra con una cuenta de servicio a la que el dueño comparte el calendario. iCloud queda hecho por si se quiere volver. (Antes se había pensado en una cuenta de Google nueva de la familia; se cambió.) |
| Base de datos compartida | **No Supabase** (la familia lo descartó). Se eligió Netlify Database, pero Netlify falló al crearla (error interno 500, dos veces) y la familia eligió **Netlify Blobs** (Functions + Blobs, en el mismo Netlify). Las fases de abajo dicen "Supabase" en algunos nombres: se traducen a Netlify (funciones programadas cada 5 min, Blobs para fotos y audios, variables de entorno secretas). |
| Diseño | Pastel, parecido a Skylight (hecho): fondo claro lavanda, tarjetas blancas, eventos con relleno pastel del color de cada persona, letra redondeada (Fredoka) en títulos y reloj. |
| Recetas | **Separadas** del "Recetario familiar" de la mamá (`/recetas`). El calendario tiene su propio recetario. |
| Menú (10 nov 2026) | **Cada comida por ítems**: desayuno 4 espacios libres, colación 3 (p. ej. 2 frutas y 1 carbohidrato), almuerzo proteína / carbohidrato / verduras / postre, cena proteína / carbohidrato / verduras, once 1. («En colación siempre ponemos 3 items, por ej 2 frutas y 1 carbo… En almuerzo, 1 proteína, 1 carbo, verduras, y postre. En cena, 1 proteína, carbo, verduras. En desayuno … unos 4 items.») Hecho en código (`ESPACIOS_COMIDA` en `lib/comidas.ts`). **Once**: no dijeron nada, quedó con 1 espacio libre como antes (preguntar). Porciones por comida, no por ítem. Los equipos con la versión anterior ven sólo el primer espacio; para que no borren los demás al guardar, el servidor los repone (`conservarItemsPlan` en `api-datos.mts`, con `esquema: 2` en `repositorioNube.ts`): se publica junto con el menú por ítems, nunca después, y se quita en enero de 2027. |
| IA | **Gemini, plan gratis** (Google AI Studio). Ojo: en el plan gratis Google puede usar lo que se le manda para mejorar sus productos y revisores humanos pueden leerlo; si después se quiere más privacidad, se cambia a pago por uso sin tocar el código (README → Dictar receta (Gemini) → Privacidad). |
| 🥛 Alimentos de la casa (13 dic 2026) | La familia no respondió las preguntas del diseño: van las recomendadas, para cambiarlas si quieren. Un **catálogo de alimentos** aparte de las recetas (sub-pestaña «Alimentos · N» en Recetas, sin otra pestaña en la barra del celular). Se parte con una **lista sugerida de 17** con ids fijos (Plátano, Manzana, Mandarina, Uvas, Palta ½, Leche ½ taza que se compra en litros, Yogur, Queso 20 g, Jamón 20 g, Huevo, Pan por unidad, Galletas en paquete de 6 ajustable, Barra de cereal, Jugo en caja, Té, Café 1 cdta, Agua que no se compra), editable y borrable. Para la lista: **por persona × porciones de la comida**; un alimento por espacio y «＋ Otro ítem» para sumar espacios (hasta 12). Cada comida nueva parte con las últimas porciones de su tipo. Lo ya escrito a mano **no se convierte solo**: aviso con «Convertir en alimento» y «No es un alimento». Al generar la lista, lo escrito a mano sale aparte y desmarcado. Sólo el Agua no se compra. Borrar un alimento lo deja escrito. «Fruta» genérica queda como texto. En la pared, crear, editar y borrar pide el PIN. |
| 🐾 Regalones (12 dic 2026) | **Una mascota virtual por niño**, opcional y **apagada por omisión** (apagada, no se ve en ninguna parte y Tareas queda igual que hoy). Juego **original**: nunca el nombre ni el aparato, los personajes, dibujos, sonidos o la estética de juegos conocidos. **Animales chilenos** con dibujos SVG propios (pudú, chinchilla, pingüino de Humboldt, zorro chilote, monito del monte); adoptar = elegir animal y nombre (con sugerencia). **Energía** por cualquier tarea que hace su dueño (también «Quien pueda» cuando la hizo él); desmarcar la quita; días sin tareas la bajan. Estados: lleno, bien, poca, sin energía (descansa hasta que vuelvan las tareas): **le falta energía, nunca está triste** (no llora, no se enferma, no se muere, no se va). De noche duerme (distinto de «sin energía»). Aparte de las estrellas y los premios. Crece con las tareas (cría → joven → adulto, con bufanda, gorro de lana chilote…), sin compras. Hacerle cariño no pide PIN; adoptar o cambiar, sí. Respetar `prefers-reduced-motion`. |

## Lo que tiene que preparar la familia (sin pegar contraseñas en el chat)

1. **Google Calendar** (decisión del 9 nov): con el Gmail del adulto dueño, el calendario «Familia» y un proyecto de
   Google Cloud con una cuenta de servicio, cuya clave va en `GOOGLE_CUENTA_SERVICIO`; después se conecta y se invita a
   los demás desde el panel. Paso a paso en [Pasos para Google Calendar](#pasos-para-google-calendar), aquí abajo.
2. **iCloud** (sólo si se quiere volver a iCloud en vez de Google; hay un solo calendario conectado a la vez): un Apple ID
   nuevo del panel (https://account.apple.com, con iCloud Mail), con el calendario "Familia" compartido (con permiso de
   edición) con el Apple ID de cada integrante, y una contraseña de app llamada "Panel" (account.apple.com → Inicio de
   sesión y seguridad → Contraseñas de app) en `ICLOUD_USUARIO` e `ICLOUD_CLAVE_APP`. Ver README → Calendario de iCloud.
3. **Dónde van las claves**: siempre en los secretos del proveedor (en Netlify: Project configuration → Environment
   variables, marcadas como secretas), nunca en el repositorio ni en el chat. Después de cambiarlas hay que volver a
   publicar para que las funciones las tomen.
4. **Clave de Gemini** (hecho: la familia ya la puso): en https://aistudio.google.com → Get API key. Se guarda igual, como
   `GEMINI_API_KEY`. Después de publicar, comprobar que `/api/salud` diga `"gemini":"ok"` y *Familia → 🎙️ Recetas por
   audio (Gemini) → Probar conexión*. Ver README → Dictar receta (Gemini).

### Pasos para Google Calendar

Sin pegar claves en el chat ni en el repositorio. El calendario es del Gmail de uno de los adultos (el *dueño*: madre,
padre u otro adulto); los pasos A–C se hacen con ese Gmail.

**A. Calendario.** En un computador, en calendar.google.com: junto a «Otros calendarios», «+» → «Crear calendario» →
nombre «Familia» → zona horaria Santiago («(GMT-03:00) Santiago» en verano, «(GMT-04:00) Santiago» en invierno) →
«Crear calendario». No usar el calendario principal: trae los cumpleaños de los contactos y los eventos de Gmail (la
pared no los muestra).

**B. Google Cloud.** En console.cloud.google.com, con el mismo Gmail. Aceptar los términos; no hace falta facturación.
1. Crear un proyecto («panel-familia»).
2. Menú → APIs y servicios → Biblioteca → «Google Calendar API» → Habilitar.
3. IAM y administración → Cuentas de servicio → Crear cuenta de servicio («panel-familia») → Crear y continuar → sin
   roles → Listo.
4. Abrirla → pestaña Claves → Agregar clave → Crear clave nueva → JSON → Crear. Se descarga una sola vez. Esperar
   1 minuto antes de usarla.
5. Si aparece «La creación de claves de la cuenta de servicio está inhabilitada»: en el selector de arriba elegir la
   organización → IAM → Otorgar acceso → asignarse «Administrador de políticas de la organización» → IAM y
   administración → Políticas de la organización → buscar «Inhabilitar la creación de claves de cuentas de servicio».
   Hay DOS entradas (la normal y la «managed»); en cada una: Administrar política → Anular la política del elemento
   superior → Aplicación: desactivada → Establecer política. Esperar hasta 15 minutos y volver a crear la clave.

**C. Netlify.** Proyecto `calendario-familiar-pared` → Project configuration → Environment variables → Add a variable.
- Key: `GOOGLE_CUENTA_SERVICIO`. Valor: el archivo en base64 (en la Mac, en Terminal:
  `base64 -i ~/Downloads/<archivo>.json | pbcopy`, y pegar) o el JSON tal cual.
- Marcar «Contains secret values» (si el plan lo permite, con Functions en el alcance).
- Guardar y volver a publicar, para que las funciones tomen la clave (el sitio se publica subiendo el código, no desde
  GitHub: pedirle a Claude que lo publique de nuevo).
- Después, borrar el archivo descargado o guardarlo en un gestor de contraseñas. Nunca subirlo a GitHub (Google
  deshabilita las claves expuestas) ni pegarlo en el chat.

**D. En el panel: de quién es, y compartir con el panel.** Familia → 📅 Calendario del iPhone (Google Calendar) →
«¿De quién es el calendario?»: el integrante (o un nombre), su Gmail y su rol (Madre / Padre / Otro adulto). Después,
«📋 Copiar» el correo de la cuenta de servicio (…@….iam.gserviceaccount.com) y, en calendar.google.com → junto a
«Familia», ⋮ → Configuración y uso compartido → Compartido con → Agregar personas y grupos → pegar
el correo → **«Realizar cambios y administrar el uso compartido»** → Enviar. No hay que aceptar nada. (Con «Realizar
cambios y ver los detalles del evento» también se sincroniza, pero las invitaciones del paso F se hacen a mano.)

**E. ID del calendario.** En esa misma página, en «Integrar el calendario», copiar el «ID de calendario»
(`c_…@group.calendar.google.com`) y pegarlo en el panel → 🔎 Probar (todo ✅; si avisa que la zona no es Santiago,
cambiarla en la configuración del calendario) → 🔗 Conectar, eligiendo si se suben los eventos que ya están en la pared.

**F. Invitar a los demás desde el panel.** 👥 Quiénes lo ven → «Invitar a otro adulto» → nombre (o integrante), Gmail,
rol y permiso: «Editor» (ve y cambia los eventos desde su iPhone) o «Solo lectura» (solo los ve) → ✉️ Enviar
invitación. Google le manda un correo: abrirlo y tocar el enlace. Si alguien no tiene Gmail: accounts.google.com →
Crear cuenta → Para mi uso personal → «Usar tu correo electrónico existente»; primero se crea la cuenta y después se
invita. Si el panel dice que no puede compartir, el dueño sigue los pasos que aparecen en la fila de esa persona (en
Google, «Compartido con»; Solo lectura es «Ver los detalles de todos los eventos»), o le da al panel «Realizar cambios
y administrar el uso compartido» y, en el panel, 🔄 Revisar de nuevo → ✉️ Invitar ahora en esa fila.

**G. Cada iPhone o iPad.**
- Configuración → Apps → Calendario → Cuentas de Calendario → Agregar cuenta → Google → iniciar sesión → dejar
  encendido solo «Calendarios».
- Cuentas de Calendario → Obtener datos → «Cada 15 minutos». Calendario predeterminado → Familia.
- Al dueño, «Familia» le aparece solo. A un invitado, si no aparece: en un computador, con esa cuenta,
  calendar.google.com/calendar/syncselect → marcar Familia → Guardar. En el iPhone: Calendarios → deslizar hacia abajo.
- Para decidir cada uno: la app Calendario de Apple (recomendado, junto con sus otros calendarios) o la app Google
  Calendar (los cambios llegan más rápido y los avisos se configuran ahí). Con las dos, los avisos llegan repetidos.

**H. Avisos (cada persona).** calendar.google.com → Configuración → Familia → Notificaciones de eventos → Agregar
notificación (p. ej. 30 minutos antes). En el iPhone: Calendarios → (i) junto a Familia → Alertas de eventos activado.
El panel no pone avisos: le suenan a cada uno según lo que configuró.

**I. Mac.** Calendario → Configuración → Cuentas → + → Google. En «Actualizar calendarios», cada 5 o 15 minutos.

## Fases

### Fase 1 · Datos compartidos — HECHA con Netlify Blobs (ver README → Datos)

Lo de abajo era el plan original con Supabase; se hizo con Netlify Functions + Blobs: colecciones con
versión (sin pisarse entre equipos), sondeo cada 20 s que sólo lee Blobs, copia local para abrir sin internet,
invitación con QR y código de un uso, lista de equipos con "quitar acceso", fotos de recetas en Blobs.

<details><summary>Plan original</summary>

- Proyecto en São Paulo (`sa-east-1`). Tablas por colección (miembros, eventos, recetas, plan, compras, tareas,
  premios, estrellas, ajustes) con `familia_id` y **RLS** por familia; o una tabla `documentos (familia_id, coleccion,
  id, datos jsonb, actualizado)` para calzar con la interfaz `Repositorio` actual y mezclar cambios por elemento.
- Ingreso: enlace mágico por correo (Supabase Auth). El tablet de la pared entra una vez y queda con sesión.
- `lib/datos/repositorioSupabase.ts` implementa `Repositorio` (cargar, guardar, reemplazarTodo, **suscribir** con
  Realtime). Se elige en `lib/datos/index.ts`. Caché local (localStorage) para que la pared siga mostrando todo sin
  internet.
- Migración: al entrar por primera vez, se suben los datos que ya están en el equipo (con confirmación).
- Fotos de recetas → Supabase Storage (hoy van como data URL dentro del JSON).

</details>

### Fase 2 · Calendario de iCloud — HECHA (ver README → Calendario de iCloud)

CalDAV en ambos sentidos con Netlify Functions: función programada cada 5 min (`calendario-programado`) + al guardar
un evento (`/api/calendario/sincronizar`). Estado por evento en Blobs (ETag + huella), escrituras condicionales,
"gana el más reciente", seguro contra borrados masivos, reconectar sin duplicar. Personas: emoji al inicio del título
(lo pone el panel), o nombre en el título, o `@Nombre` en la nota; sin nada, para todos. El modelo de eventos ganó
varios días, lugar, "cada N" y varios días de la semana. Falta que la familia ponga `ICLOUD_USUARIO` e
`ICLOUD_CLAVE_APP` en Netlify y conecte "Familia" desde *Familia → 📅 Calendario del iPhone*.

### Fase 2b · Google Calendar — HECHA en código; falta que la familia la configure (ver README → Calendario de Google)
- Se usa la **Calendar API v3**, no CalDAV: el CalDAV de Google exige que una persona inicie sesión (OAuth) y no
  acepta cuentas de servicio. El panel entra con una **cuenta de servicio** (gratis) y un token JWT, sin que nadie tenga
  que volver a iniciar sesión; la clave va en la variable secreta `GOOGLE_CUENTA_SERVICIO`.
- El motor es el mismo de iCloud (`servidor/sincronizar.ts` + `servidor/ics.ts`): el transporte de Google
  (`servidor/google/`) cumple el mismo contrato que CalDAV, con ids reversibles (crear sin duplicar), `If-Match` en
  cada cambio, listado completo o error y la marca de escritura propia `cfh`. iCloud no cambió de comportamiento
  (regresión contra Radicale) y su sección se oculta si el servidor no tiene sus credenciales.
- «Familia» es del Gmail de un adulto (el dueño, con su rol) y se comparte con la cuenta de servicio con «Realizar
  cambios y administrar el uso compartido»: así el panel **invita a los demás** como Editor o Solo lectura (reglas de
  la ACL; Google les manda el correo). Con «Realizar cambios y ver los detalles del evento» (el permiso que antes se
  llamaba «Hacer cambios en eventos», que ya no existe) se sincroniza igual, pero las invitaciones se hacen a mano.
- **Una sola conexión a la vez** (Google o iCloud). La cuenta de servicio no invita personas a los *eventos* (no hace
  falta): comparte el *calendario*.
- Sin `syncToken` por ahora: el listado completo de cada vuelta cuesta 1 pedido por cada 2.500 eventos. Si el
  calendario pasa de unos 10.000 eventos, conviene agregarlo (cambia una línea de la firma del motor).
- Probado con un simulador de la API escrito contra la documentación de Google (`pruebas/google/mock-google.mts`),
  pruebas del motor de punta a punta, de la API y de la interfaz (recorrido en el navegador con el simulador).
- **Falta:**
  1. Publicar (con el permiso de la familia) y que la familia siga los [Pasos para Google Calendar](#pasos-para-google-calendar).
  2. «Probar» con la cuenta real: mide lo que Google no documenta y el panel cubre con un respaldo (evento con fin
     igual al inicio, reglas como «el último día del mes» con BYSETPOS, que un evento borrado deje ocupado su id, que
     la marca `cfh` vuelva igual después de un cambio). Queda sin medir que Google acepte quitarle la hora de término
     a un evento existente (`end: null` en un PATCH, el respaldo cuando no acepta fin igual al inicio): si no, el
     cambio queda con aviso.
  3. Pruebas reales en los iPhone: que «Familia» aparezca (syncselect para los invitados), las demoras con «Cada
     15 minutos» y que los avisos de Google suenen en el Calendario de Apple.
- **Pendientes técnicos** (no bloquean; ninguno pierde datos):
  - Un día borrado en el iPhone y después la serie cortada antes de ese día: si la pared vuelve a alargar el «hasta»,
    en **iCloud** la pared muestra ese día y el iPhone no (en Google ya se relee). Propuesta para `subirGrupo` en
    `servidor/sincronizar.ts`: si `huellaGrupo(leerRecurso(nuevo, ctx).eventos) !== h`, guardar `etag: null`.
    No se cambió para no tocar iCloud sin otra revisión.
  - Una nota escrita en la pared que parezca HTML (p. ej. «<b>») queda tal cual en Google y vuelve a la pared sin las
    marcas. Opción: escaparla en `servidor/google/escritura.ts` (decidir antes qué se ve en el iPhone).
  - Los días «fantasma» (copias idénticas que Google a veces crea) reciben el cambio de título, nota, lugar u hora de
    término de su serie; los que no alcanzan quedan «rezagados» (marca `cfv`, README → Calendario de Google) y se ponen
    al día después. Casos raros que quedan (revisión del 11 nov, ninguno pierde lo que la familia ve en la pared):
    - Con una serie de más de ~40 rezagadas la marca se llena; si además Google rechaza una y responde 429/500 a otra
      en la misma vuelta, se borra la marca y esas quedan como días cambiados con el valor viejo. Arreglo probado por
      el verificador (no aplicado): en `pendientes()`, no borrar la marca de una serie que aún tiene rezagadas sin
      poner al día en esa vuelta (scratchpad `revision-google/verif6-0/arbolfix`).
    - Lo mismo en línea (en `actualizar`) con la marca casi llena y poco plazo: antes de anotar, si
      `marcaConRechazadas` daría null y no queda `PLAZO_MARCA + RESERVA_RELEER`, dejarla para `pendientes()`.
    - Con fantasmas en la serie, cambiar la hora, mover la serie, pasarla a «no se repite» o acortar el «hasta» antes
      de ellas se rehúsa con «tiene días cambiados uno por uno», aunque la pared no muestra ninguno (regla G1 de
      `planear`, ya estaba antes). Arreglar junto con «cambiar sólo un día» (mover las fantasmas con la serie, o al
      menos otro texto).
  - Al volver a crear una serie con días cambiados (borrada en Google y cambiada en la pared), un día cuyo cambio no se
    pudo pasar (Google lo rechazó o falló dos veces) queda como un día normal, con aviso, y no se vuelve a intentar:
    habría que permitir en `planear` el PATCH de una instancia que todavía no es excepción.
  - Borrar una serie usa el etag del evento principal: un día cambiado por otra persona en los segundos entre la
    lectura y el borrado se borra junto con la serie.

### Fase 3 · Correo dedicado
- Función programada `correo-entrante`: IMAP a `imap.mail.me.com:993` con la misma contraseña de app, cada 5 min
  (o Gmail: `imap.gmail.com:993` con una contraseña de aplicación de Google, que pide verificación en 2 pasos).
- Cada correo nuevo (texto, PDF, fotos) va a Gemini con un esquema JSON: ¿eventos? ¿receta? ¿ítems de compras?
  Crea lo que corresponda, marca el correo como leído y responde con un resumen ("Agregué 3 eventos…") con opción de
  deshacer desde la app. Los nombres de los integrantes en el asunto asignan las personas.
- Una nota de voz reenviada al correo (una receta dictada) pasa por lo mismo que «🎙️ Dictar receta» (Fase 4,
  `servidor/dictados.ts`): queda en Recetas → 🎙️ Dictadas para revisar.

### Fase 4 · Recetas por audio con Gemini — HECHA en código; falta que la familia la pruebe (ver README → Dictar receta (Gemini))
- En Recetas → «🎙️ Dictar receta»: se graba en el panel (MediaRecorder: WebM/Opus o MP4/AAC según el equipo, hasta
  15 min) o se sube un audio (nota de voz de WhatsApp, Notas de Voz, m4a, mp3…). El audio se guarda primero en el
  equipo (IndexedDB) y después en Netlify Blobs (≤ 4 MB, hasta 20 sin revisar por familia), con una subida
  idempotente que no duplica.
- En vez de la Edge Function `receta-audio` del plan original: una **Background Function** de Netlify
  (`dictados-proceso-background.mts`, hasta 15 min) le manda el audio a Gemini por REST con el esquema JSON (nombre,
  porciones, tiempo, ingredientes con `comoLoDijo`, `estimado` y nota, pasos, dudas). Modelos en `GEMINI_MODELOS`
  (por omisión 4: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite`; ante un 503
  «high demand» o un 429 se pasa al siguiente al tiro, y la app reintenta sola a los 3, 10, 20 y luego cada 30 min), con reintentos ante 429/5xx, cambio de modelo si se
  acaba la cuota del día y espera hasta la medianoche del Pacífico si se acaban todos. Un error de Gemini no borra el
  audio: espera en la nube y la app lo vuelve a pedir sola cuando corresponde.
- Las cantidades vagas se convierten en cantidades medibles marcadas como **estimadas** («≈» en la receta y en la vista
  previa de la lista de compras; se corrigen con un toque). El escalado por porciones lo sigue haciendo la app
  (exacto, sin IA). Queda como borrador para revisar (en cualquier equipo de la familia) antes de guardarla; la
  transcripción y el audio quedan en Blobs para escucharlos y leerlos después (no van en el respaldo).
- Protección de los equipos con la versión anterior (`esquema: 2`, `servidor/conservar.ts`): se publica junto con el
  botón o antes, nunca después.
- Probado con un simulador de la API de Gemini (`pruebas/recetas/mock-gemini.mts`), pruebas del servidor, la corrida y
  el cliente (`bash pruebas/correr.sh recetas`), y de punta a punta en Chrome con `netlify dev` (tablet, iPhone y un
  equipo sin nube; `pruebas/recetas/navegador.e2e.mjs`). Nunca con la API real.
- **Falta:**
  1. Publicar (con el permiso de la familia) y que **la familia lo pruebe** en sus iPhone/iPad y en la pared con PIN:
     permiso del micrófono (en la app de la pantalla de inicio lo pide cada vez), el selector de archivos, escuchar
     audios Ogg/WebM en iOS, que el nivel y el aviso de silencio respondan con una voz real, y la grabación de 13–15
     minutos (aviso «quedan 2 minutos» y corte solo).
  2. Medir con la clave real (unos 3 a 6 dictados): que Gemini acepte tal cual `audio/m4a` (Safari), `audio/ogg`
     (WhatsApp) y `audio/webm` (hay respaldo con el tipo alterno), qué forma de salida estructurada prefiere (hay
     respaldo), la latencia, la calidad de las cantidades «≈» en español de Chile y que la función en segundo plano
     se dispare en producción (en `netlify dev` funciona; si el disparo falla, la app lo vuelve a pedir a los 30 s).
  3. **Reenviar una nota de voz al correo del panel** depende de la **Fase 3** (correo dedicado): la nota adjunta
     pasaría por lo mismo que «Dictar receta» (`servidor/dictados.ts`).
  4. Quitar en enero de 2027 la protección de los equipos viejos (`conservarCamposNuevos` y `conservarItemsPlan` en
     `api-datos.mts`).
- **Pendientes técnicos** (no bloquean):
  - Los cupos del plan gratis no son públicos (≈ 20 pedidos al día con 3.8 Flash, según terceros): un día con muchos
    reintentos los agota y se sigue al otro día.
  - Los modelos de Gemini cambian rápido: revisar `GEMINI_MODELOS` cada pocos meses (si todos dan 404, el dictado queda
    con error «interno»).
  - Los audios se acumulan en Blobs (≈ 0,25–0,5 MB por minuto) sin limpieza automática; un equipo viejo que borra una
    receta dictada deja su audio huérfano.
  - Si iOS cierra la app a mitad de una grabación, lo grabado se pierde (lo ya terminado queda en IndexedDB).

### Formato de las recetas y cómo compartirlas
- Se guardan estructuradas (como hoy en `Receta`), más: audio original, transcripción, `como_lo_dijo` por ingrediente
  y marca de estimado. (Hecho con la Fase 4: `comoLoDijo`, `estimado`, `nota`, `dudas` y `dictado` en la receta; el
  audio y la transcripción en Blobs.)
- **Compartir**: enlace público de solo lectura por receta (página con JSON-LD **schema.org/Recipe**, así apps de
  Apple como Mela, Paprika o Crouton la importan desde el enlace), archivo `.json` (schema.org/Recipe), PDF/imprimir,
  e importar con un toque si otra familia usa la app.

### Publicado el 12 dic 2026 · Importar receta desde una foto, un enlace o un texto (14 nov 2026)
Salió de comparar con la competencia (Skylight, Cozyla, Cozi y FamilyWall importan recetas; ver
`negocio/notas/competencia_05_alimentacion.md`): era lo que más se repetía y lo que al panel le faltaba.
- *📖 Recetas → 📥 Importar receta*: foto o captura, enlace de una página, o texto pegado. Entra por el mismo
  camino que un dictado (cola, reintentos, lista «🎙️ Dictadas e importadas», revisión) y la receta guarda su
  original (ver README → Importar receta).
- Probado sin red (`pruebas/recetas/importar.test.ts`), en un navegador con el simulador de Gemini
  (`importar.e2e.mjs`, tablet y iPhone) y el lector de páginas contra sitios chilenos de verdad.
- **Falta:** que la familia lo pruebe con la clave real (letra manuscrita, capturas de Instagram).
- **Después** (en este orden, según el plan de comidas del 14 nov): la foto del menú del casino del colegio
  que llena el almuerzo de la semana (reutiliza esto), mandar la lista al carro de Jumbo, «Proponme la semana»
  con las recetas propias, modo compra en el celular y «ya lo tengo» en la vista previa de la lista. Y de
  importar: varias fotos por receta y enlaces de YouTube (medir el costo antes).

### Publicado el 12 dic 2026 · Cantidades con fracciones y «🚰 No se compra» (parte 1, 12 dic 2026)
- Un lector y un formato comunes (`lib/cantidades.ts`) para el editor de recetas, el detalle, Generar lista y
  Compras: «1 ½», «1 1/2», «½», «0,5», «media», «tres cuartos», «una y media»; rechaza negativos, cero, rangos y
  cantidades imposibles con un aviso. Se muestra con fracción (tazas, cucharadas, lo que se cuenta) o con coma
  (g, kg, ml, l). El editor tiene botones ¼ ⅓ ½ ⅔ ¾, marca en rojo lo que no entiende y no deja guardar. Al
  cambiar las porciones redondea a medidas de cocina; en las porciones de la receta, exacto. Nunito no trae ⅓ ⅔ ⅛:
  se dibujan con la letra del sistema y se leen bien (revisado en captura).
- Categoría «🚰 No se compra» (agua de la llave, hielo de la casa), sola por el nombre; Generar lista no la manda
  y deja sin marcar el agua de la llave que las recetas de antes tienen en Bebidas (sin tocar lo guardado).
- Gemini (dictar e importar): el agua de la llave y el hielo van a «No se compra»; las cantidades en palabras o
  fracciones se convierten en número y no se pierden (`receta-audio/3`, `receta-importada/2`; desde Palabras de la
  familia, publicado el 13 dic 2026, `receta-audio/4` y `receta-importada/3`).
- **Esquema de datos 3** (un solo salto para esta parte y la siguiente): la categoría nueva, `alimentoId` en cada
  espacio del menú y las colecciones `alimentos` y `glosario`, con el servidor que repone lo que borraría un
  equipo con la versión publicada (tabla en `servidor/conservar.ts`; ver README → Datos). Probado con la
  versión publicada de verdad (`base/out`) contra la nube local: guarda recetas y menú y no se pierde nada.
- **Falta:** que la familia lo pruebe en la cocina (y en un celular de verdad que ¼ ½ ¾ se vean con el teclado abierto).

### Publicado el 12 dic 2026 · Agregar varias recetas (12 dic 2026)
Pedido de la familia: «quiero agregar masivamente recetas, pero más que la preparación deberían ser los
ingredientes que involucran esa receta». Ver README → Varias recetas.
- *📥 Importar → 📋 Varias recetas* (y un botón en el recetario vacío: así quedó decidido dónde va). En una sola
  ventana: lo pegado con ingredientes se usa tal cual (líneas «Nombre: a, b», «Nombre - 500 g
  …», bloques, WhatsApp, listas numeradas o con viñetas, planillas); los nombres solos reciben ingredientes típicos
  chilenos con cantidades para las porciones elegidas (por omisión, los integrantes de la familia, o 4).
- Siempre se revisa antes de guardar: lo propuesto dice «sugerido» y se acepta o se quita, lo escrito por la
  familia no se toca, las que ya existen ofrecen *No agregar* (por omisión) / *Agregar como nueva* / *Completar sus
  ingredientes*, y las repetidas se juntan. Topes: 40 recetas y 20.000 letras por pegado. *Guardar N recetas* deja
  el aviso «Se agregaron N recetas · Deshacer», como en el Menú.
- El lector es local y determinista (`lib/varias.ts`); Gemini sólo completa lo que falta, en tandas de 5, por
  `POST /api/varias` (con la clave del equipo y topes de tamaño) y su instrucción propia `recetas-varias/1` (`/2` desde
  Palabras de la familia, publicado el 13 dic 2026). Sin
  nube o si Gemini falla, la app lo dice y esas recetas quedan sin ingredientes para completarlas a mano.
- Una receta sin pasos se ve bien («Sin preparación escrita · ✏️ Agregar pasos») y entra al Menú y a Generar lista
  como cualquier otra. Sigue el esquema de datos 3 (sin campos nuevos).
- Probado: `bash pruebas/correr.sh varias` (lector, revisión y `/api/varias` con el simulador) y
  `pruebas/varias/varias.e2e.mjs` en un Chromium de verdad (10 recetas mezcladas en la pared, revisión, guardar,
  deshacer, Menú y Generar lista; un iPhone; una falla de Gemini). Recorrido en teléfono (390, 360, 320 y de noche)
  y en la pared (1280×800 y 800×1280) sin desbordes ni errores; Calendario, Tareas y Familia de la pared idénticos
  píxel a píxel a la versión publicada.
- **Falta:** medir con la clave real (también cuántas tandas aguanta el tope de 80 al día) qué tan buenos son los
  ingredientes y cantidades que propone Gemini para platos chilenos, y que la familia lo pruebe con su lista.

### Publicado el 12 dic 2026 · Arreglos de Recetas (12 dic 2026)
Lo que encontró la revisión de Recetas («bugs-recetas»), con lo que ahí se recomendó. Ver README → Qué trae y Datos.
- **Editor:** con cambios sin guardar, ✕, *Cancelar*, tocar afuera o Escape preguntan «¿Salir sin guardar?» (sin
  cambios se cierra no más; arrastrar desde un campo y soltar afuera ya no cierra). Mientras se confirma *Borrar*,
  *Guardar* queda apagado. Los pasos y la nota crecen con el texto (sin una barra dentro de la ventana en el
  celular). 📝 abre la nota de cada ingrediente también en las recetas escritas a mano, y «Dijo:» / «Decía:» se
  puede corregir. El ícono que puso Gemini (🥟) aparece en la grilla. En la pared, unidad y categoría se leen
  enteras; en el celular la 📝 va al lado del nombre para que unidad y categoría sigan a todo el ancho.
- **Dos equipos:** las ediciones a la misma receta se juntan campo por campo y sólo se pregunta lo que chocó; una
  receta borrada en otro equipo no revive al guardar (*Guardarla de nuevo*) y el detalle avisa que la borraron.
- **Borrar** una receta deja su nombre como texto en el menú de hoy y de antes, y la quita de los días que vienen.
- **Porciones** hasta 100 en la receta, el menú y *Varias recetas* (antes 30 y 40).
- **Fotos:** un PNG con fondo transparente queda con fondo blanco (antes negro). El aviso de una foto que no subió
  dice la verdad («La nube no aceptó la foto (…)» o «no hay conexión») y se va al cambiar o quitar la foto.
- **Buscar** por nombre o ingrediente (primero las del nombre); en la pared vertical el buscador va en su fila.
- **Dictar:** con la nube llena dice «⏸️ Espera lugar en la nube» y sin internet «📶 Se sube cuando vuelva
  internet» (antes «⬆️ Subiendo…» para siempre). Con un error que va a repetirse (formato, bloqueado),
  *Intentar de nuevo* advierte antes de gastar la cuota de Gemini (en la ventana y en la lista). «📝 Ver lo que se
  dijo» y «¿Cómo saco una nota de voz de WhatsApp?» se tocan con 44 px.
- **Lector de pantalla:** buscador, «Menos/Más porciones», íconos, pasos («Paso 1», tachado con `aria-pressed`) y
  las opciones de un choque tienen nombre. Textos del recetario vacío sin botones que no existen; un paso en
  blanco no se muestra como un número solo.
- Probado: `pruebas/recetas/juntar.test.ts` (109 casos: juntar, choques, borrada, modelo de la nube con 409, 300
  pares al azar, borrar del menú, búsqueda, avisos de la foto, avance de dictar) y recorridos con la nube local
  en el celular (390 desde el ícono, 360, 320, de noche) y en la pared (1280×800 y 800×1280): dos equipos, choques,
  borrada, menú, fotos, dictadas, importadas y *Varias*, sin desbordes ni errores. Calendario, Tareas y Familia
  de la pared idénticos píxel a píxel a la versión publicada.
- **Falta:** que la familia lo pruebe con dos teléfonos.

### Publicado el 13 dic 2026 · Alimentos de la casa (13 dic 2026)
Parte 1 de 3: **datos y lógica**, probada y documentada (README → 🥛 Alimentos de la casa). Sin pantallas nuevas: lo
único que cambia a la vista es el Menú (el emoji del alimento en sus celdas y filas, los atajos y lo escrito que se
llaman como un alimento lo ponen, y las porciones de una comida nueva) y *Generar lista* (las líneas de los alimentos y
«✍️ Escrito a mano en el menú (sin cantidad)»). Con los datos de ejemplo, Calendario, Tareas y Compras de la pared
quedan iguales píxel a píxel a lo publicado (1280 × 800 y 800 × 1280, de día y de noche).

Decisiones de modelo (y por qué):
- **La lista sugerida no se guarda hasta el primer cambio.** Sin la colección `alimentos`, todos leen
  `ALIMENTOS_BASE` (ids fijos), así una familia de antes la tiene sin que nadie suba nada y dos equipos hablan del
  mismo «Plátano»; la primera edición guarda la lista entera (`editarCatalogo`, para `actualizar`: con 409 se vuelve a
  aplicar sobre lo último). Guardada vacía queda vacía (la familia borró todo); dañada, vacía (no se inventa).
  *Empezar mi familia*, el ejemplo y *Volver a los datos de ejemplo* parten con una copia nueva (`opcionalesNuevas`);
  un respaldo sin la colección deja el catálogo que hay (`antesDeReemplazar`, que reemplazó a `revincularAlimentos`).
- **Nada se convierte solo.** Se quitó `revincularAlimentos` (al cargar un respaldo convertía textos en alimentos por
  el nombre). Sólo ponen el alimento: tocar un atajo con su nombre o escribir exactamente su nombre (sin tildes,
  mayúsculas ni plural, `itemDesdeTexto`); lo demás queda como texto hasta «Convertir en alimento» (`convertirTexto`,
  en las comidas desde 4 semanas atrás donde está escrito igual, en un solo guardado del plan).
- **«No es un alimento» va en `ajustes.textosIgnorados`** (de la familia, no del equipo): lo marcado en el celular
  tampoco aparece en la pared. Hasta 200, de hasta 60 letras; *Empezar mi familia* no los hereda. La versión
  publicada los borraba al cambiar algo de Familia: en la parte 2 se subió el esquema a 4 y el servidor los repone
  (ver abajo).
- **«No se compra» de un alimento es `noComprar`**, nunca la categoría (`normalizar` pasa la categoría «No se compra»
  a `noComprar` con una categoría de Compras): así hay una sola forma. Un alimento `noComprar` (el Agua) se salta en la
  lista y también los ingredientes de recetas con el mismo nombre (al pie «🚰 No van a la lista»).
- **Generar lista igual que antes sin alimentos**: comparado con 400 menús al azar contra una copia de la función
  publicada (`pruebas/alimentos/viejo.ts`). Con la lista sugerida, la única diferencia es el «Agua» de una receta (en
  Bebidas), que pasa de línea desmarcada a pie. Las líneas de alimentos llevan `alimentoId`, `emoji` y, con envases,
  `necesario` («10 en total»); lo escrito a mano sale con `escritoEnMenu` (desmarcado, salvo que ya esté pendiente).
- **Porciones de una comida nueva**: las de la última comida de ese tipo con receta o alimento (`porcionesIniciales`,
  sale del menú, sin datos nuevos); si no hay, cuántos son en la familia.
- Sin subir el esquema en la parte 1 (3): la versión publicada ya conserva `alimentoId` al guardar el menú (y el
  servidor se lo repone a las de antes). `textosIgnorados` lo subió a 4 en la parte 2.

Pruebas: `pruebas/alimentos/logica.test.ts` (98), `lista.test.ts` (56), `datos.test.ts` (43) y
`navegador.e2e.mjs` (manual: 52 con `--viejo`, la versión publicada de verdad; 31 sin él).

La parte 2 (pantallas) y la parte 3 (**📖 Palabras de la familia**) están hechas (secciones siguientes); falta, si la
piden, «Lo de siempre» en Compras.

### Publicado el 13 dic 2026 · Pantallas de Alimentos de la casa (13 dic 2026)
Parte 2 de 3, probada y documentada (README → 🥛 Alimentos de la casa → «Pantallas»):
- **Recetas con sub-pestañas** «🍲 Recetas · 6» / «🥛 Alimentos · 17» (`SubPestanas`, `components/ui.tsx`; caben
  tres a 320 px, sin emoji, con «📖 Palabras · N»; desde la verificación final la de recetas lleva 🍲 y no 📖). Lista por categoría, editor (íconos sugeridos, ¼ ⅓ ½ ⅔ ¾ junto al
  teclado, «Se compra en», «🚰 No va a la lista», cómo queda para la familia), borrar con «Está en N comidas»,
  renombrar cambia el menú; con PIN en la pared (`useCandado`), sin PIN en el teléfono
  (`components/VistaAlimentos.tsx`).
- **Lo escrito a mano**: aviso plegado con la frase «Yogur · 3, Manzana · 2…» y «Revisar»; «Convertir en alimento» (o
  «Usar «Yogur»» si ya existe) en las comidas donde está escrito igual, en un solo guardado, y «No es un alimento» con
  «↩ Deshacer». Nada se convierte solo.
- **Editor de una comida del menú** (`AsignarComida`): un buscador para recetas y alimentos, «Más usados en …» y
  «Todos los alimentos ›», alimentos primero en desayuno, colación y once; «＋ Agregar «Kiwi» a los alimentos» (lo crea
  y lo pone) y «Ponerlo como texto»; «2 en total» en el espacio; porciones de la última de su tipo; «＋ Otro ítem» hasta
  12; llenar el último espacio vacío cierra. *Generar lista* muestra los alimentos sumados y lo escrito a mano.
- Lo nuevo escrito en un buscador o en el editor queda con mayúscula inicial (`nombreDesdeBusqueda`: «kiwi» → «Kiwi»;
  «iPhone» y «McKay» no se tocan).

Decisión: **esquema 4.** La versión publicada (manda `esquema: 3`) descarta `ajustes.textosIgnorados` al guardar los
ajustes (su `normalizar` no lo conoce): lo marcado «No es un alimento» volvía al aviso cada vez que alguien cambiaba
algo de Familia en un equipo sin recargar. Ahora los equipos al día mandan 4 y `api-datos.mts` repone
`textosIgnorados` a los que mandan menos (o nada) cuando falta y estaba (`conservarAjustesNuevos`, fila `ajustes` de
`tablaReponer` en `servidor/conservar.ts`); un equipo al día sí puede vaciarlo. *Reemplazar todo* no lo repone (es
empezar de nuevo). **Se publica servidor y página juntos**, como siempre.

Pruebas: `pruebas/alimentos/pantallas.test.ts` (41: nombre desde el buscador, frase del aviso, la fila nueva de la
tabla y `api-datos.mts` de verdad con una copia del `normalizar` publicado) y `pantallas.e2e.mjs` (manual, 105 OK con
`--viejo`: iPhone 390 × 844 desde el ícono, Android 360 × 800, 320 × 568 de noche, pared 1280 × 800 y 800 × 1280 a la
vez contra la nube local, con PIN, sin red, choques 409 y el equipo publicado de verdad guardando menú y ajustes).
`pruebas/correr.sh`: 52 grupos, 5500 OK, 0 MAL. Calendario, Tareas, Familia y Compras de la pared iguales píxel a píxel
a lo publicado (1280 × 800 y 800 × 1280, de día y de noche); Menú (emoji en la celda) y Recetas (sub-pestañas) cambian
a propósito.

Quedó para después (no bloquea):
- ~~En *Generar lista*, las cdtas. del Café salen como «1 ⅓ cdas.» o «⅔ taza»~~: resuelto en la verificación final, el
  Café de la lista sugerida va «al gusto» (ver *Verificación final de Alimentos y Palabras*).
- En la pared vertical (800 × 1280) el texto de ayuda del buscador de Recetas se corta un poco.
- Un equipo con la versión publicada no tiene el buscador de alimentos en el menú (escribe texto; el aviso lo ofrece
  convertir después).
- `pantallas.e2e.mjs` y `navegador.e2e.mjs` son manuales (necesitan Chromium y la versión publicada en una carpeta).
- **Falta:** que la familia lo pruebe en el celular y en la pared.

### Publicado el 13 dic 2026 · Palabras de la familia (13 dic 2026)
Parte 3 de 3, probada y documentada (README → 📖 Palabras de la familia):
- **Recetas → «📖 Palabras · N»** (tercera sub-pestaña; las tres caben en una fila a 320 px): las de la familia en orden
  alfabético con «🥄 2 cdas.» si es medida, buscar y «＋ Agregar «…» a Palabras», y la lista para partir «¿Las dicen en
  su casa?» (79 expresiones en 4 grupos, **ninguna marcada**; «＋ Agregar» de un toque con «✏️ Cambiar»). Editor con
  significado, «🥄 Es una medida de la casa» (¼ ⅓ ½ ⅔ ¾), «Subrayar al leer las recetas» y borrar con confirmación
  (`components/VistaPalabras.tsx`, lógica en `lib/glosario.ts` y `lib/glosario-semilla.ts`).
- **Al leer una receta**, las palabras se subrayan (ingredientes, «dijo «…»», pasos y nota) y al tocarlas un recuadro
  accesible dice qué son y cuánto es en esta casa; Escape lo cierra sin cerrar la receta y el foco vuelve a la palabra.
- **Medida de la casa:** reemplaza a la tabla general sólo para esta familia, siempre con «≈» y sólo en lo estimado
  (al leer la receta, en *Generar lista* y al normalizar lo que devuelve Gemini). Lo escrito con número manda.
- **Gemini:** el servidor lee las palabras de la nube (`servidor/palabras.ts`) y las manda como datos en
  `<palabras_de_la_familia>` (JSON por línea, `<` `>` escapados, tope 6.000 letras: medidas primero, después las más
  nuevas); `receta-audio/4`, `receta-importada/3`, `recetas-varias/2`. Dictar e importar proponen «📖 Palabras para
  explicar» (gris, «sugerencia, confirmar») en la revisión; «＋ Agregar a Palabras» abre el editor y vuelve a la
  revisión. Nunca se guardan solas. *Varias recetas* recibe las palabras, sin propuestas.

Decisiones:
- En la pantalla se llama «Palabras de la familia», nunca «glosario» (el nombre interno de la colección sigue).
- **Sin cambio de esquema** (sigue el 4): la colección `glosario` ya estaba en el esquema 3; la versión publicada la
  conserva entera (también al cargar un respaldo) y nunca la guarda. Probado con la versión publicada de verdad.
- Sin guardar no existe; el ejemplo, *Empezar mi familia* y *Volver a los datos de ejemplo* la dejan vacía.
- En la pared, agregar, cambiar, borrar y «＋ Agregar» de la lista piden el PIN; en el teléfono no.
- Las palabras dentro del texto son botones del alto de la línea (excepción «en línea» de WCAG 2.5.8,
  `data-en-linea`); el número de un paso con palabras es el botón de «hecho» de 44 px.
- El recuadro «qué es» sigue a la palabra al desplazar (antes se cerraba con cualquier desplazamiento y en el iPhone se
  cerraba solo) y recibe el foco cuando ya se ve.

Pruebas: `pruebas/palabras/logica.test.ts` (85), `gemini.test.ts` (54, con el simulador), `datos.test.ts` (40: respaldo
viejo y nuevo, familia nueva, ejemplo, *Generar lista* idéntica sin medidas, `api-datos.mts` de verdad con dos equipos,
doble toque y la versión publicada) y `navegador.e2e.mjs` (manual, 105 OK con `--viejo`: iPhone 390 × 844 desde
el ícono, Android 360 × 800, 320 × 568 de noche, pared 1280 × 800 y 800 × 1280 a la vez contra la nube local, el
simulador de Gemini, PIN, sin red, 409, datos raros o enormes y el equipo publicado de verdad). `pruebas/correr.sh`: 55 grupos, 5681 OK, 0 MAL; `alimentos/pantallas.e2e.mjs` (105 OK) y `recetas/importar.e2e.mjs` (44 OK) siguen pasando.
Calendario, Tareas, Familia y Compras de la pared iguales píxel a píxel a lo publicado (1280 × 800 y 800 × 1280, de día
y de noche); Menú y Recetas cambian a propósito.

Lo que falta (no bloquea):
- **Cuando la familia mande los audios, transcribirlos aquí y proponer palabras** de lo que dice la mamá (para que la
  familia elija cuáles agregar; nunca se agregan solas).
- Propuestas de palabras en *Varias recetas* (hoy sólo las recibe).
- Un `herramientas/glosario.json` para el recetario estático (raíz del repositorio): las mismas palabras para que
  `procesar.py` y la adaptación con Claude las usen. Hoy el recetario estático no las conoce.
- Sinónimos y faltas de ortografía no se reconocen (sólo la palabra escrita igual, con o sin artículo y en plural).
- Las recetas guardadas no se reescriben con la medida de la casa: se aplica al leerlas y en la lista.
- `navegador.e2e.mjs` es manual (necesita Chromium y la versión publicada en una carpeta).
- **Falta:** que la familia lo pruebe en el celular y en la pared (publicado el 13 dic 2026, servidor y página
  juntos).

### Publicado el 13 dic 2026 · Verificación final de Alimentos y Palabras (13 dic 2026)
La última revisión de las verificadoras (no habrá otra) encontró 12 cosas. Todas quedaron arregladas, cada una con su
caso en las pruebas del repositorio, y se repitieron sus sondas contra la compilación final:
- **Grave · una receta que pide un alimento en su envase.** «Galletas» de la colación (paquetes de 6) y una torta con
  «1 paquete de galletas» salían en dos líneas, y después de comprar, la del alimento volvía a pedir lo ya comprado.
  Ahora lo que una receta pide en el envase de un alimento que está en el menú suma en la línea del alimento
  («Galletas 3 paquetes · Colación ×5 (2 c/u) · Torta de galletas», 16 en total), y lo comprado o pendiente en ese
  envase se descuenta de ella (`envaseDeAlimento`, `generarLista`). Sin el alimento en el menú, la receta sale como
  antes (`pruebas/alimentos/lista.test.ts` §10, A1–A3).
- **Media · doble toque en un alimento del editor del menú.** Lo ponía en dos espacios y la lista lo contaba doble.
  Ahora un segundo toque sobre lo mismo antes de 600 ms no cuenta (`DOBLE_TOQUE_MS`, `AsignarComida`;
  `pantallas.e2e.mjs` 6c2 y 6c3).
- **Media · lo escrito a mano con el nombre de una línea.** «Yogur» escrito junto al alimento Yogur desaparecía de la
  lista. Ahora se anota en esa línea, «Colación ×3 (escrito a mano, sin cantidad)» (`ESCRITO_A_MANO`), sin sumarle
  nada (`lista.test.ts` §11, G1 y T4). Es la única diferencia con la lista publicada cuando no hay alimentos.
- **Menores de Alimentos** (`pruebas/alimentos/logica.test.ts` §10):
  - Al convertir lo escrito, una comida de puro texto toma las porciones de la última de su tipo (antes quedaba con
    las de toda la familia, que nunca se veían).
  - Una tabulación dentro del texto separa palabras (`claveTexto`): «Usar en 2 comidas» ya no convierte 0.
  - Lo que es sólo emoji o signos («🍎») no se ofrece en el aviso.
  - El Café de la lista sugerida va «al gusto».
- **Grave · «un pocillo y medio».** Con «un pocillo» definida valía ½ taza en vez de ¾, y una receta ya guardada
  pedía menos en la lista. Ahora `medidaEn` suma «y medio», «y un cuarto» y «y tres cuartos» (`Y_PARTE` y
  `SUMA_PARTE`, exportadas de `lib/cantidades.ts`). Si después viene otra cantidad que no entiende, no adivina y deja lo
  de Gemini o de la tabla general. Probado en la lógica, en el servidor (`normalizarReceta`) y en *Generar lista*:
  150 g con y sin la palabra (`pruebas/palabras/logica.test.ts` §8).
- **Menores de Palabras:**
  - «pa'l» y «ají (de color)» se subrayan y miden: los signos entre las partes no importan, y el paréntesis va
    subrayado con la palabra.
  - Con «un chorrito» y «chorrito» definidas las dos, cada texto usa la suya.
  - La sub-pestaña de las recetas lleva 🍲, y el 📖 queda sólo para Palabras.
- **Recorridos en el navegador al día.** El buscador del Menú dice «🔎 Buscar receta o alimento…» (`varias.e2e.mjs`,
  `recetas/navegador.e2e.mjs`). `regalones/navegador.e2e.mjs --viejo` sirve con la versión publicada, que ya conoce
  los regalones, y también con una anterior (`VIEJO_CONOCE`).

Decisión (la familia la puede cambiar): **el Café de la lista sugerida va «al gusto».** Con 1 cdta. por persona la
lista pedía «⅔ taza», que no sirve para comprar. Así sale sin cantidad, parte desmarcado y dice de qué comidas viene. Si
la familia prefiere, se le pone cantidad o un envase («frasco» o «paquete» con «trae») desde Alimentos.

Verificación final, contra la compilación de este commit:
- **Sondas de las verificadoras:** `sonda-lista` 17 OK, `sonda-textos` 4 OK, `sonda-logica` 33 OK. `sonda-ymedio` da
  ¾ taza y 150 g con y sin la palabra. Las de navegador: Alimentos 32 OK, con el doble toque 1d; Palabras 27 OK, con
  S1 en ≈ ¾ taza y 250 g con y sin la palabra; dictar 14 OK. Ninguna MAL.
- **Pruebas:** `npx tsc --noEmit` sin errores. `pruebas/correr.sh`: 55 grupos, 5718 OK, 0 MAL; entre ellos
  `alimentos/logica` 104, `lista` 72 y `palabras/logica` 100. `npm run build` OK.
- **Recorridos con la versión publicada como `--viejo`:**
  - `alimentos/pantallas.e2e.mjs` 107 OK
  - `alimentos/navegador.e2e.mjs` 52 OK
  - `palabras/navegador.e2e.mjs` 105 OK
  - `regalones/navegador.e2e.mjs` 77 OK
- **Recorridos sin `--viejo`:** `varias/varias.e2e.mjs` 90 OK, `recetas/importar.e2e.mjs` 44 OK y
  `recetas/navegador.e2e.mjs` 152 OK. Ésta necesita `netlify dev`: con el `netlify-cli@27.16.3` instalado aparte se
  pasa en `NETLIFY_CLI`. Tenía una revisión vieja: buscaba «Dijo: «…»» en el texto, pero desde el 12 dic es un campo
  y ahora se mira su valor.
- **Píxeles:** con los datos de ejemplo en «Usar sólo en este equipo», Calendario, Tareas, Familia y Compras de la
  pared son iguales a la versión publicada (1280 × 800 y 800 × 1280, de día y de noche). Menú (el emoji de cada
  alimento) y Recetas (las sub-pestañas) cambian a propósito, revisados en las capturas. Una captura sacada con la
  máquina ocupada en otros recorridos salió distinta en 17 píxeles del botón de pantalla completa (pared vertical,
  Tareas); repetida dos veces sin carga, salió igual.

Lo que queda (no bloquea):
- Una receta que pide un alimento en un envase **sin** «trae» («Galletas 1 paquete», si la familia le quitó el
  «Cada paquete trae») sigue en una línea aparte: no hay cómo pasar paquetes a galletas.
- Un texto que es sólo un emoji no se puede convertir desde el aviso; si es un alimento, se crea con «＋ Alimento».
- Dos toques sobre lo mismo en menos de 600 ms cuentan como uno. Para ponerlo en dos espacios se toca otra vez un
  momento después.
- Lo pendiente de cada parte está en sus secciones de arriba. **Falta:** que la familia lo pruebe en el celular y en
  la pared (publicado el 13 dic 2026, servidor y página juntos).

### Fase 5 · Fotos en la pared
- Álbum en Supabase Storage; se suben desde el iPhone (app web en la pantalla de inicio). Opcional: leer un álbum
  compartido de iCloud con "sitio web público" (no oficial, puede romperse).
- Protector de pantalla en la pared tras N minutos sin tocar, con hora, clima y próximos eventos encima; no se
  activa con una ventana abierta. De noche, apagado o atenuado.

### Publicado el 12 dic 2026 · Vista del celular más amigable (pedido de la familia, 12 nov 2026)
En el celular «todo se ve muy gigante y no se ve bien»: los tamaños estaban pensados para la tablet de la pared.
Rediseñado sólo para el celular, sin cambiar la pared (ver README → Celular y pared):
- Variante `cel:` (la negación exacta de `md`) y, en el celular, la escala de letra de una app de teléfono por
  variables CSS (`app/globals.css`); botones de 44 px, entradas de 44 px con letra de 17 (sin zoom en el iPhone),
  ventanas con encabezado de una línea y la zona segura de abajo también sin pie (`components/ui.tsx`).
- Barra de arriba de una línea (fecha, cuenta regresiva y clima: 188 → 51 px), barra de pestañas de 52 px con
  píldora en la activa, y una o dos filas de herramientas por pestaña.
- Listas compactas: el evento en una fila (hora, título, personas), el menú con una fila por comida (2 días por
  pantalla), compras y quehaceres de 48–54 px, recetas en 3:2, el formulario del evento más corto.
- Arreglado de paso: la vista Día con un solo desplazamiento y las celdas vacías del menú visibles en el celular.
- iPhone 390×844: el contenido pasa del 35–54 % al 68–81 % de la pantalla (7 eventos en vez de 3, 8 quehaceres en
  vez de 4). La pared: mismas capturas píxel a píxel y misma huella visual en todas las pantallas.
- Queda para después: permitir el zoom con los dedos en el celular (hoy `maximumScale: 1` en `app/layout.tsx`, que
  la pared necesita) y, si la familia quiere, pasar «Familia» a un ⚙ arriba para dejar 5 pestañas.

### Publicado el 12 dic 2026 · Arreglos del probador (12 dic 2026)
Lo que encontraron los probadores, reproducido en el navegador antes y después (ver README → Datos y Compras):
- **Bloqueaba:** con la familia en la nube, *Volver a los datos de ejemplo* borraba lo de todos los equipos sin vuelta
  atrás. Ahora no aparece con la nube (sin nube sigue, con *↩ Deshacer*), el texto de *Respaldo* dice que los datos
  están en la nube, y *Cargar respaldo* con la nube pide confirmar «para toda la familia», ofrece descargar antes una
  copia y después *↩ Deshacer* (trae lo último de la nube antes de preguntar, para que deshacer no pise lo de otros).
- **Primer uso:** la franja de la familia de ejemplo trae *Empezar mi familia* (nombre de la familia y nombres de
  quienes son; empieza vacía y no sube lo inventado), *Unirme con un código* y *Usar sólo en este equipo*. Si ya hay
  una familia en el sitio, lo dice y lleva a unirse; sin nube, *Empezarla sólo aquí*. El nombre de la familia que se
  ve al unirse es el de *Familia → Nombre* de hoy, no el que tenía al crearse.
- **Invitar:** un solo QR, con la invitación; escanearlo no gasta el código y en Safari del iPhone/iPad explica
  primero cómo dejarla como app, con el código a la vista (antes el QR de arriba unía Safari y no la app, y había
  un segundo QR sólo con la dirección).
- **Compras:** lo que se marca se queda en su lugar hasta 4 s sin tocar la lista (antes el de abajo subía bajo el
  dedo y dos toques marcaban dos cosas); lo mismo no se repite al agregar (se junta o avisa «ya está en la lista»,
  con *＋ Agregar igual*); quitar y *Sacar comprados* tienen *↩ Deshacer* 10 s.
- **Prueba `pruebas/google/rezagadas.test.ts`, caso 6:** fallaba por la fecha, no por el motor. El día que Google
  rechaza (19-nov-2026) quedó en el pasado y `prioridad()` lo deja al final, así que la primera sincronización ya no
  lo alcanzaba y un solo intento cubría los dos cambios (lo correcto). La prueba ahora fija el reloj
  (`pruebas/reloj.ts`) y comprueba que la primera sincronización sí intenta ese día.
- Al juntarlo con las partes de cantidades, *Varias recetas* y Recetas: *Generar lista* (Menú) avisa en la línea
  de un ingrediente que ya está anotado a mano y por comprar («✍️ ya está en la lista (a mano, 1,5 kg)»,
  `anotadoAMano` en `lib/comprasAgregar.ts`); no lo junta, porque al volver a generar se reemplaza lo del menú y
  la suma se perdería: la familia lo desmarca si no hace falta. Compras usa el lector común de cantidades
  (`interpretarCompra`, `lib/cantidades.ts`) y muestra los avisos con coma («1,5 kg»).
- Queda: *Empezar mi familia* no guarda las recetas de ejemplo; la barra de pestañas del celular usa letra de
  12 px desde antes (6 pestañas en 320 px).

### Publicado el 12 dic 2026 · Arreglos de las verificadoras (12 dic 2026)
Las tres verificadoras (Familia, Datos, Código) revisaron cantidades, *Varias recetas*, Recetas y Compras. Se
juntaron los repetidos, se reprodujo cada uno (antes/después en `pruebas/`) y se corrigieron todos (ver README →
Varias recetas, Datos y la fila de Menú/Recetas):
- **Varias recetas:** la charla de WhatsApp («Hola mami», «Gracias ❤️», «jajaja») ya no se lee como receta, y un
  nombre solo que la app no conoce queda sin marcar («No parece un plato…»); recetas dentro de otra, «Tomate: 3»,
  líneas en blanco, «kilo y medio», «¾ de taza», «2x», «1 trozo de zapallo», planillas con celdas de varias líneas y
  nombres con «:», « - » u hora se leen bien. Al cambiar las porciones se recalculan las cantidades que propuso la
  app (medibles: 8 papas, no 7 ½); *Deshacer* devuelve lo revisado a la ventana y mira lo último de la nube antes de
  quitar una receta que otro equipo ya puso en el menú; una fila vacía no rompe *Proponer cantidades*; leyenda de
  «SUGERIDO» y «≈»; tope de 80 pedidos a Gemini por familia y día.
- **Generar lista y Compras:** un ingrediente sin cantidad en una receta y con cantidad en otra sale una vez; lo que
  no dice cuánto parte marcado; borrar una receta saca de Compras lo que estaba sólo por ella y no se ha comprado.
  En Compras a mano, «1.500 kg» es 1,5 kg, una cantidad imposible queda como nombre y «2 tarros de leche» se lee.
- **Datos:** *Deshacer* un respaldo pregunta si algo cambió después (y ofrece «Deshacer lo demás»); un equipo viejo
  que renombra el agua ya no la saca de «No se compra»; *reemplazar todo* manda el esquema y el servidor le repone
  a un equipo viejo «No se compra» y los alimentos del menú; un respaldo de antes deja el agua de la llave en «No se
  compra»; «demasiado grande» (413, ahora contado en bytes) se dice así y no «sin conexión»; ids repetidos y
  números o textos absurdos se arreglan al leer.
- **Pantalla:** en el teléfono los botones ¼ ⅓ ½ ⅔ ¾ van justo bajo la cantidad (el teclado ya no los tapa) y se
  corren a la vista si hace falta; una receta nueva parte con las porciones de la familia; «Sí» y los demás
  segmentos tienen 44 px de ancho en el teléfono; buscar «tres» ya no encuentra «trigo».

### Publicado el 12 dic 2026 · Segunda vuelta de las verificadoras (12 dic 2026)
La segunda revisión encontró 13 cosas (3 medianas, 10 menores); se reprodujo cada una y se corrigieron todas (ver
README → Varias recetas, la fila de Compras y Respaldo):
- **Varias recetas** (antes de tocar el lector se armó `pruebas/varias/corpus.test.ts`, 82 textos como llegan de
  verdad, que pasa entero): la charla de WhatsApp («Gracias abuelita», «Jajaja bacán», «Ok», «De nada mijita, un
  beso») ya no se lee como receta ni como ingrediente; después de una línea en blanco, un plato suelto vuelve a ser
  receta (no ingrediente de la anterior); un nombre vacío o sólo con emojis dice «Ponle nombre…» y no tumba la
  tanda de *✨ Completar*. En el teléfono la revisión es más corta: lo sugerido va en una fila y las tarjetas sin
  nada que revisar vienen plegadas en una línea que se abre al tocarla.
- **Cantidades:** lo que propone la app se redondea como en la cocina (de a 25 g, de a 50 sobre 200; papas enteras,
  zapallo de a medio); el mínimo ya no dice «1 cdta..»; «2 pack cerveza», «six-pack» y «caja» son paquetes.
- **Compras:** al juntar una línea con cantidad y otra sin, la receta que no dijo cuánto queda «(sin cantidad)».
- **Datos:** *↩ Deshacer* del respaldo dura 2 minutos; un respaldo de antes devuelve el menú a sus alimentos por
  el nombre; las porciones de una comida tienen tope 100 y eventos, tareas y premios con id repetido reciben uno
  nuevo y estable.
- **Pantalla:** con el teclado abierto, ¼ ⅓ ½ ⅔ ¾ quedan sobre el pie de la ventana (antes, en 320×568 y en el
  iPhone, «Guardar» los tapaba).
- El tope de `/api/varias` es 80 tandas por familia y día de Chile (una prueba de la verificadora suponía uno menor;
  la del repositorio lo deja escrito).
- Probado: `bash pruebas/correr.sh` entero, `varias.e2e.mjs`, recorrido en teléfono (390×844 desde el ícono, 360×800
  y 320×568 de noche) y pared (1280×800 y 800×1280); Calendario, Tareas, Familia, Compras y Menú de la pared
  idénticos píxel a píxel a la versión publicada.

### Publicado el 12 dic 2026 · Tercera vuelta de las verificadoras (12 dic 2026)
La familia pidió acortar a una sola revisión más, así que ésta fue la última corrección antes de mostrarle el panel.
La tercera revisión encontró 16 cosas (1 grave, 10 medianas, 5 menores); se reprodujo y corrigió cada una, y cada
caso quedó en las pruebas (ver README → Varias recetas):
- **Varias recetas** (el corpus `pruebas/varias/corpus.test.ts` pasó de 82 a 154 textos): el nombre con sus
  ingredientes separados por comas en la línea de abajo vuelve a ser una receta (con 5 o más daba una receta por
  ingrediente); se entiende el WhatsApp copiado de Android o WhatsApp Web («[20:15, 12/12/2026] Mamá: …»); el nombre,
  una línea en blanco y los ingredientes debajo; «Tomate: 3» bajo cualquier nombre; un plato después de otro abre
  receta nueva; «▪️ 500 g de carne», «kilo y medio de papas»; los encabezados «Almuerzos:» o «Para la once:»; las
  planillas con una columna por ingrediente, con el día en la primera columna o con «;»; las líneas de sistema de
  WhatsApp («audio omitido», «<adjunto: …>», «Llamada perdida») y las despedidas («Saludos a la Rosita», «Feliz
  domingo») ya no son recetas; «Besitos de coco» y «Besos de negra» sí lo son; «Ya, aquí va la cazuela:» deja
  «Cazuela»; «*Pastel de choclo* 🌽» queda sin asteriscos y un nombre largo sigue siendo nombre.
- **La revisión:** una tarjeta con un plato sin cantidad entre los ingredientes viene abierta (puede ser otra receta
  que se juntó); una tarjeta sin nombre queda sin marcar, no muestra el aviso viejo ni *Reintentar* y al tocar su
  casilla se abre el nombre.
- **Compras en el teléfono:** la línea con las recetas usa dos renglones, para que «(sin cantidad)» no quede cortado.
- La prueba en el navegador de *📥 Importar* (`pruebas/recetas/importar.e2e.mjs`) revisa «Decía:» y «Dijo:» en el
  campo editable y sirve una copia de `out/`.
- Quedó anotado, sin tocar por ahora: «una pizca de comino» se lee como 1 pizca (una prueba ya lo pide así para la
  sal); después de un bloque, un párrafo suelto que es una sola palabra («Albahaca», «Zapallo») puede ser ingrediente
  o receta y se deja como receta para revisar; «Té con canela» justo debajo de «Té de hojas de naranjo» queda como
  ingrediente; «Manteca» y otros nombres sueltos caen en «Otros» en Compras.
- Probado: `bash pruebas/correr.sh` entero, el corpus de las verificadoras (100 de 101; la que falta es la pizca),
  `varias.e2e.mjs`, `importar.e2e.mjs`, las sondas de las verificadoras, un recorrido de Varias en el teléfono
  (390×844 desde el ícono, 360×800 y 320×568 de noche) y la pared (1280×800 y 800×1280): Calendario, Tareas, Familia,
  Compras y Menú idénticos píxel a píxel a la versión publicada.

### Publicado el 13 dic 2026 · Regalones (12–13 dic 2026)
Listo en tres partes (la tercera, los arreglos de la verificación final), probado y documentado (README → 🐾 Regalones). **Publicado el 13 dic 2026**; falta que la familia lo pruebe con los niños (y que cada equipo recargue una vez).
Mientras nadie adopte uno, la app es igual a la publicada (sólo Familia suma la sección, apagada).

Parte 1: **datos y lógica**.
- Modelo: dos colecciones opcionales, como `alimentos` y `glosario`: `regalones` (uno por persona: animal, nombre,
  desde) y `energia` (un movimiento por tarea hecha, con la misma `ref` que las estrellas; lo de hace más de 90 días
  o pasado el tope de 3000 se junta en un resumen por persona). La energía se calcula con esa lista y la hora
  (`lib/regalones.ts`), igual en todos los equipos. Una lista de movimientos se junta bien cuando dos equipos guardan
  a la vez (409 → se vuelve a aplicar encima); va aparte de `tareas` y `estrellas` para que la versión publicada no la
  toque (no la conoce, nunca la guarda y su «reemplazar todo» la deja). Sin subir el esquema.
- Dos equipos que tocan la misma tarea a la vez (uno marca, otro desmarca): marcar deja una energía por tarea con id
  nuevo (reemplaza la que hubiera), desmarcar quita sólo las que ese equipo veía y la energía se guarda después de la
  tarea. Con eso, en cualquier orden en que la nube reciba los cambios, tarea hecha ⇒ su energía; desmarcada ⇒ no
  vale (`energiaVigente`). Lo encontró la prueba de 60 toques al azar de `datos.test.ts` (con la regla anterior, una
  tarea podía quedar hecha sin su energía); `logica.test.ts` lo prueba en 7712 órdenes.
- `lib/regalones.ts` (lógica pura: animales, nombres, energía por día de Santiago, niveles, sueño de noche,
  crecimiento, textos, cambios a las colecciones y compactar), `lib/regalonesHooks.ts` (hooks para las pantallas) y
  `lib/tareas.ts` (las reglas de marcar y editar que estaban dentro de `VistaTareas`, ahora con la energía).
- En Tareas: con algún regalón, «Quien pueda» pregunta quién la hizo también sin estrellas (sin «⭐ 0»); el aviso
  suma «⚡ +energía para …»; desmarcar la quita; cambiar una tarea de una vez a repetida (o al revés) mueve su
  energía. Sin regalones, marcar y editar dan exactamente lo mismo que antes (700 casos al azar contra la versión
  publicada). Borrar a una persona en Familia borra su regalón y su energía.
- `normalizar`, respaldo (uno de antes no los borra; uno nuevo los trae), *Empezar mi familia* y *Volver a los datos
  de ejemplo* (los dejan vacíos; el ejemplo no trae regalones).
- Probado: `pruebas/regalones/logica.test.ts` (136: energía, baja, tope, deshacer, una vez ↔ repetida, medianoche de
  Santiago y cambios de hora de 2026, «Quien pueda» con y sin regalones, toques cruzados), `pruebas/regalones/datos.test.ts` (52:
  normalizar, respaldo, familia nueva, `api-datos.mts` de verdad con dos equipos guardando a la vez y el cliente
  viejo), `pruebas/regalones/navegador.e2e.mjs` (64, manual: pared y celular marcando a la vez las tareas de dos
  niños con la nube local, energía igual en los dos y en la nube; familia sin regalones como antes; la versión
  publicada de verdad marca, desmarca y carga un respaldo y los regalones y su energía siguen; la pared desmarca
  mientras el celular, sin haberlo visto, marca la misma tarea). `correr.sh`
  entero (46 suites, 5162 OK). Calendario, Tareas, Familia, Compras, Menú y Recetas de la pared (1280×800 y 800×1280, de día y de noche,
  «Usar sólo en este equipo») idénticos píxel a píxel a la versión publicada (28 de 28; ojo: la publicada misma
  varía en 1 de luz unos 20 píxeles de la esquina del botón de pantalla completa en Tareas a 800×1280, de una
  captura a otra).

Parte 2 (13 dic 2026): **dibujos y pantallas**.
- Dibujos SVG propios de los 5 animales (`components/RegalonDibujo.tsx`), cada uno en su lugar (bosque, cordillera,
  playa): cría, joven y adulto; bufanda, gorro de lana chilote y flor de copihue; con toda la energía (salta con
  brillitos), con energía, poca (lento, con sueño, bosteza), le falta (descansa en una camita de musgo) y durmiendo
  de noche (gorro de dormir, luna y estrellas: distinto de «le falta»). Qué se dibuja lo decide `planDibujo`
  (`lib/regalonesDibujo.ts`). Animaciones sólo con `prefers-reduced-motion: no-preference`.
- Tareas (`components/RegalonTareas.tsx`): en la pared, una tarjeta baja dentro de la columna de su dueño; en el
  celular, tarjetas chicas de a dos en «Todos» y la grande (frase y lo que le falta para lo siguiente) al elegir a la
  persona. Texto además del color (número «⚡75» y ánimo corto). Al marcar: salto con rayitos, «+⚡» en la esquina
  del dibujo y el aviso de abajo. Tocarlo = cariño (corazones y un mensaje; no guarda nada, sin PIN).
- Decisión del aviso en el celular: «+2 ⭐ para Tomás · ⚡ +energía para Darwin» se muestra en dos líneas centradas
  (una por cosa), más angosto que la pantalla y sin tapar la lista; en la pared queda en una línea, igual que antes.
- Familia (`components/RegalonesFamilia.tsx`): sección «🐾 Regalones» con un interruptor por persona; adoptar
  (animal por su dibujo, dato del animal, nombre sugerido y «🎲 Otra idea»), cambiar nombre o animal, quitar con
  confirmación que avisa que se pierde la energía y lo crecido. PIN en la pared como el resto de Familia.
- Arreglos vistos en las capturas: ojos con sueño con el párpado curvo (el recto se veía aburrido o enojado), el
  «+⚡» ya no tapa el nombre, ánimo corto en las tarjetas chicas (cabe en una línea; sólo en un celular de 320 px «Con energía» pasa a dos
  líneas, sin cortarse), en un celular angosto la fila de Familia muestra «Bellotita · ✏️ Cambiar» sin el animal, «sonríe en sueños» (sin
  género), pingüino con su banda blanca que nace en el pico, copihue con forma de campana, cuernitos del pudú
  detrás del gorro.
- Probado: `pruebas/regalones/dibujo.test.ts` (31: los 675 dibujos posibles, nunca tristes, noche ≠ le falta, sin
  `id`, todas las animaciones dentro de `prefers-reduced-motion`); `navegador.e2e.mjs` de la parte 1 otra vez (64 OK,
  con la versión publicada de verdad); un recorrido en Chromium con la nube local (112 OK: activar, adoptar con
  «Otra idea», PIN de la pared y que vuelve a pedirlo pasados 5 minutos, marcar y desmarcar con la energía 60 → 75 →
  90 → 75, cariño sin PIN y sin guardar, «¿Quién la hizo?», noche, cambiar, quitar, dos equipos marcando a la vez
  con la misma energía que la nube, cinco regalones en todos los estados, «reducir movimiento»; iPhone 390×844 desde
  el ícono, Android 360×800, 320×568 de día y de noche, pared 1280×800 y 800×1280; sin desborde, toques ≥ 44 px, letra
  ≥ 13 px y sin errores en la consola). Todo apagado: Calendario, Tareas, Compras, Menú y Recetas de la pared
  (1280×800 y 800×1280, de día y de noche, «Usar sólo en este equipo») idénticos píxel a píxel a la publicada
  (20 de 20); Familia cambia sólo desde la sección nueva hacia abajo.
Parte 3 (13 dic 2026): **arreglos de la verificación final** (15 hallazgos: 1 grave, 2 medios, 12 menores; todos
arreglados, con su caso en las pruebas).
- Datos: un toque doble y después borrar la tarea ya no le da energía al regalón (la energía se decide al guardar la
  tarea, con lo que se ve en ese momento: `energiaAlGuardar`; y borrar una pendiente quita la que no valía:
  `sinEnergiaQueNoVale`). Adoptar sin red ya no deja un regalón «fantasma» (el store deshace también una colección
  opcional que todavía no existía en la nube). La adopción cuenta desde la hora, con 5 minutos de margen
  (`inicioRegalon`): quitar y volver a adoptar el mismo día no repite las tareas, y un reloj adelantado no adelanta
  la fecha. Una vez ↔ repetida, en cadena y de ida y vuelta, no pierde ni duplica energía (`energiaAlEditar`, refs
  sin repetir y los días hechos quedan en `hechas`). Sin red no se festeja: con regalón, el aviso sale entero cuando
  se guardó. Un respaldo de 150 000 movimientos no revienta la pila. Un nombre de puros caracteres invisibles pasa a
  ser el del animal.
- Pantalla: el pingüino ya no se ve enojado (banda blanca redonda sobre los ojos); la luna (creciente) y las estrellas
  quedan dentro del cielo y las «z» no la tocan; el cariño cabe en la burbuja (sin el nombre si es largo, hasta 3
  líneas); la fila de Familia en 320 deja ver «✏️»; adoptar en un celular de 320 × 568 muestra el campo del nombre
  sin deslizar; el lector dice de quién es el regalón; «Monito · Monito» ya no se repite; en un celular chico con 3
  o más regalones, «Todos» los muestra en una fila que se desliza y se ven las tareas.
- Probado: `pruebas/regalones/correcciones.test.ts` (nueva, 58), `dibujo.test.ts` (45), `logica.test.ts` (136),
  `datos.test.ts` (52); `navegador.e2e.mjs` con la versión publicada de verdad (81 OK; además, doble toque y
  borrar, sin red no guarda ni festeja, adoptar sin red); las sondas de las verificadoras contra esta compilación
  (datos: nube 38 OK, adoptar sin red 6 OK, lógica 45 OK y pila hasta 150 000 movimientos; pantalla: celular 77, pared 26, burbuja 26, adoptar en 320 × 568 18 y una nueva con lo que faltaba comprobar —«Todos» en 320 con 5 regalones, ✏️ en la fila, lector, «Monito»— 21; todas sin MAL); `correr.sh` entero (48 suites, 5265 OK, 0 MAL). Con todo apagado,
  Calendario, Tareas, Compras, Menú y Recetas de la pared (1280×800 y 800×1280, de día y de noche) idénticos píxel
  a píxel a la versión publicada (24 de 24).
- Queda (menor, de antes): un doble toque muy rápido puede dejar la tarea hecha o no según el orden en que la nube
  recibe los dos guardados, y sus estrellas descuadradas (pasa igual en la versión publicada: 4 de 8 en la sonda de
  la verificadora); la energía ya acompaña siempre a la tarea. Ver el pendiente de las estrellas aquí abajo.
- **Falta:** que la familia lo pruebe con los niños (publicado el 13 dic 2026). Ideas para después, si las quieren: un gráfico de la semana con
  `energiaPorDia`. Los límites de la parte 1 siguen (README → Límites).
- **Pendiente de antes (no es de los regalones):** dos toques muy seguidos en el mismo equipo, si uno de sus guardados
  choca (409), pueden sumar dos veces las estrellas de una tarea: el store vuelve a aplicar el cambio sobre lo
  último, que ya trae el otro toque con la estrella anterior, y agregar el movimiento no revisa su `ref` (la
  energía sí: `conEnergia`). Arreglo posible: no agregar un movimiento de estrellas si ya hay uno con la misma `ref`
  y persona.

### Pendiente · Cambiar sólo un día de un evento que se repite (pedido de la familia, 10 nov 2026)
Ejemplo: las niñas van al colegio de 8:30 a 15:00 todos los días, pero hoy salen más temprano; o hay un feriado
interno del colegio y la clase de ese día no va.
- Hoy ya se puede **borrar sólo un día** (abrir el evento → 🗑 Borrar → «Sólo el …»), y eso sirve para el feriado.
  Pero está escondido detrás de «Borrar»: hay que hacerlo más visible.
- Lo que falta es **editar sólo un día**: al guardar un cambio en un evento que se repite, preguntar
  «¿Sólo este día o todas las repeticiones?» (y quizás «este y los siguientes»).
- Idea técnica: el día cambiado se guarda como un evento aparte ligado a la serie (una excepción en la serie más un
  evento con `externo.recurrencia` = la fecha original, como ya se hace con los días que se cambian desde el iPhone),
  y se sincroniza como un día cambiado de la serie (RECURRENCE-ID en iCloud; instancia en Google Calendar), no como un
  evento suelto. Que mover o borrar la serie entera arrastre también sus días cambiados.
- Los probadores lo volvieron a pedir (12 dic 2026): sigue pendiente, tal como está descrito aquí.

### Después
- Avisos en el teléfono: los eventos ya avisan por el Calendario de iOS (fase 2); para quehaceres, Web Push en la app
  instalada en la pantalla de inicio (iOS 16.4+).
- Atajos de Siri ("Oye Siri, agrega leche a la lista") con la app Atajos llamando a una Edge Function.
