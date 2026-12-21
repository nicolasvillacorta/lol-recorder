Dr. Unslopovich's diagnosis
Verdict: Las partidas solo se abren con el mouse, el botón de grabar parece activo cuando no lo está, y el tema es el modo oscuro de GitHub con el logo cambiado.
Stack: Electron 45, renderer en HTML/CSS/JS sin framework; escritorio Windows (ventana mínima 980×620).
Reviewed: Biblioteca + reproductor (elegir partida, saltar a eventos), barra de estado, Ajustes y estado vacío. Renderer servido en el navegador con una API simulada y datos de ejemplo, a 1400×860 y 980×620. Sin video real ni Electron.
Score: 14/24 Admitted  Task path 3 · Truth 3 · Native fit 2 · States 2 · Access 2 · Specificity 2
Performance: Not profiled. La lista renderiza todas las filas (renderList, app.js:69); con cientos de partidas conviene medir.

Critical
- app.js:73 Las tarjetas de partida son <div class="card"> con click: no se llega con Tab ni las anuncia un lector de pantalla. El probe las lista como clickableNonControls. -> <button> (o <a>) con el mismo contenido, y aria-current en la activa.

Noticeable
- styles.css:63 .btn no tiene estilo :disabled. Durante una partida "Grabar ahora" queda deshabilitado (app.js:259) pero se ve igual de azul y clickeable. -> :disabled con opacidad baja y cursor not-allowed; idealmente un title que diga por qué.
- app.js:207 El atajo de Espacio se dispara aunque el foco esté en un botón: Espacio sobre un chip o "Evento ▶" pausa el video en vez de pulsar el botón. -> Ignorar también button, a y [role] en el filtro de teclas.
- styles.css:141 Chip de filtro activo vs inactivo solo se distingue por un fondo apenas más claro y el color del texto; sin aria-pressed. Lo mismo en las velocidades (styles.css:134). -> aria-pressed, y el estado apagado con el punto vacío/tachado o el texto atenuado claramente.
- app.js:63 Si listRecordings falla, se queda el estado vacío "Todavía no hay nada para ver": un error mostrado como vacío. -> try/catch y un mensaje que diga que no se pudo leer la carpeta, con la ruta.
- styles.css:2-16 La paleta es el tema oscuro de GitHub (#0d1117, #3fb950, #58a6ff, #e3b341) con un acento celeste: nada en la UI dice "League" ni "grabador". -> Paleta propia desde el producto (ver Ask first).

Minor
- styles.css:55 El punto de "Grabando" pulsa sin fallback de prefers-reduced-motion. Es un estado en vivo real, así que el pulso se queda, con fallback.
- styles.css:44 .brand-dot es un punto decorativo sin estado.
- styles.css:127 Los marcadores crecen al hover (scaleX 1.8) sin transición; sus títulos solo se ven con mouse (la lista de eventos cubre el teclado).
- index.html:82 Atajos en una línea de texto unida con puntos medios -> <kbd> por tecla.
- app.js:47 Las grabaciones manuales/recuperadas muestran "Gr" como icono (iniciales de "Grabación"). -> Un glifo de pantalla/recuperación o nada.
- Formularios de Ajustes: checkbox y range con el azul por defecto de Chromium (sin accent-color).
- index.html Sin <h1>; el foco es el anillo por defecto del navegador, no uno de la paleta.

Ask first
- styles.css:1-17 Cambiar la paleta y el acento cambia la identidad visual. Propuesta: tonos del producto (oro/azul hextech oscuro de la estética LoL sin copiar assets de Riot), rojo de grabación como único color "vivo".

Worth keeping
- La línea de tiempo con marcadores por tipo + lista de eventos clicable que salta 6 s antes: es el corazón del producto y funciona.
- Atajos de teclado (N/P, J/L) pensados para revisar jugadas.
- Copy en español rioplatense claro y concreto ("Dejá la app abierta y jugá…"); el estado vacío explica qué hacer.
- Borrar manda a la Papelera con confirmación.
- Contraste: 0 fallas en el probe.

Not checked
- Performance (no perfilado).
- Electron real: reproducción de video, eventos sincronizados con video real, ventana de audio, micrófono (bloqueado en el navegador de prueba).
- Lector de pantalla real; zoom 200%; modo claro (la app es solo oscura).
- El detector no escaneó src/*.js fuera del renderer (copy de eventos en meta.js).

---

## Tratamiento (unslop, modo pulido) — mismo día

Caso leve: se arreglaron los hallazgos sin tocar paleta, tipografía ni layout. La paleta y el punto del logo quedan en Ask first.

- Biblioteca: tarjetas ahora son <button> con aria-current; el foco se conserva al redibujar la lista (app.js renderList).
- Manual/recuperada: icono de pantalla en lugar de "Gr".
- Estado de error: si listRecordings falla, se muestra "No se pudieron leer las grabaciones" con el motivo, en vez del estado vacío.
- Botones: estilo :disabled; "Grabar ahora" con title cuando ya se graba una partida.
- Teclado: Espacio sobre un botón lo pulsa en vez de pausar el video; anillo :focus-visible con el acento; accent-color en checkbox/range.
- Filtros y velocidades: aria-pressed; chip apagado con punto hueco y texto tachado.
- Movimiento: fallback prefers-reduced-motion para el pulso de "Grabando"; marcador sin scaleX al hover.
- Atajos: lista con <kbd> en vez de una línea unida con puntos medios.
- La marca es <h1> (antes no había h1).

Score estimado: 18/24 Outpatient  Task path 3 -> 4 · Truth 3 -> 4 · Native fit 2 -> 3 · States 2 -> 3 · Access 2 -> 3 · Specificity 2 -> 2 (sin cambio de identidad)

Rewritten
- app.js loadLibrary (nuevo) "No se pudieron leer las grabaciones" / "Revisá la carpeta en Ajustes o tocá Abrir carpeta." (failed load shown as empty)
- app.js renderStatus (nuevo) title "Ya se está grabando una partida" (disabled sin explicación)
- index.html:82 "Atajos: Espacio pausa · ←/→ 5 s · …" -> lista de <kbd> con el mismo texto (template-punctuation)

Verificado en navegador con API simulada a 1400×860: Tab+Enter abre partidas, foco visible, chip apagado, botón deshabilitado, estado de error. Cableado: record.js --check sin pérdidas. No verificado en Electron real.

---

## Dirección aplicada (aprobada por el usuario): cabina de repetición

- Producto: graba solas tus partidas de LoL para revisar las jugadas que importan.
- Carácter: analítica, nocturna, de cabina de repetición.
- Mundo: sala de análisis de VOD; cinta, contador, luz REC. Sin assets ni dorados de Riot.
- Momento: la línea de tiempo (44 px, marcas de minuto, escala en mono, cursor ámbar).
- Firma: luz REC en el logo (gris / ámbar al iniciar o guardar / roja grabando) + tiempos en Cascadia Mono.

Cambios: paleta grafito (#0f0f10 / #141415 / #19191b / #232325, bordes al 8%); acento ámbar #e8a33d (selección, progreso, foco, Destacados); botón principal blanco roto; rojo REC #ff453a separado del rojo de muertes/derrotas #e5484d; espaciado en múltiplos de 4; radios 8 / 12 / 16; transiciones con nombre y fallback global de reduced-motion. JS: renderScale() para marcas de minuto; body[data-rec] alimenta la luz REC. HTML: se quitó el punto del pill de estado (ahora role="status").

Score estimado: 21/24 Discharged  Task path 4 · Truth 4 · Native fit 3 · States 3 · Access 4 · Specificity 3

Waived
- status-dot (styles.css: .brand-dot, .chip .sw, .ev .sw): la luz REC es un estado real con texto al lado; los puntos de tipo son la leyenda de colores de la línea de tiempo y siempre van con su etiqueta.

Verificado en navegador (API simulada) a 1400×860 y 980×620: probe sin fallas de contraste, sin desborde, sin controles sin nombre. Cableado intacto. No verificado en Electron real ni con video.
