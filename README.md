<p align="center"><img src="assets/logo.svg" width="460" alt="LoL Recorder"></p>

# LoL Recorder

App de escritorio (Windows) que graba solas tus partidas de League of Legends y te deja verlas con marcadores de asesinatos, muertes, asistencias, objetivos y estructuras.

## Descarga

Bajá el instalador de la [última versión](https://github.com/nicolasvillacorta/lol-recorder/releases/latest). La app se actualiza sola: cuando hay una versión nueva aparece **Actualizar** en la barra lateral.

Windows puede mostrar "Windows protegió su PC" porque el instalador todavía no está firmado: tocá **Más información** y **Ejecutar de todas formas**.

## Uso

Desde el código:

```powershell
npm install
npm start
```

Dejá la app abierta y jugá. Cuando termina la pantalla de carga empieza a grabar, y cuando cerrás la partida guarda el video. Las grabaciones quedan en `Videos\LoL Recorder` (se puede cambiar en Ajustes): cada partida es un `.mp4` más un `.json` con la ficha y los eventos.

Requisito para correrla desde el código: **ffmpeg** en el PATH (`winget install Gyan.FFmpeg`) o su ruta configurada en Ajustes. La app instalada ya trae ffmpeg.

## Cómo funciona

- **Detección:** consulta cada 2 s la [Live Client Data API](https://developer.riotgames.com/docs/lol#game-client-api) que el juego expone en `https://127.0.0.1:2999`. No lee la memoria del juego ni lo modifica. Graba solo partidas que jugás vos (no modo espectador ni replays).
- **Video:** ffmpeg con captura por GPU (`ddagrab`) y codificador por hardware (NVENC, AMF o Quick Sync; si no hay, usa x264). Graba en MP4 fragmentado, así que un corte de luz o un cierre forzado no arruinan el archivo; al abrir la app de nuevo se recupera.
- **Audio:** loopback del sistema (todo lo que suena en la PC, incluido Discord) y micrófono opcional, mezclados en una ventana oculta y unidos al video al final.
- **Eventos:** se alinean con el video usando el reloj del juego. Al hacer clic en un evento salta 6 s antes para ver la jugada completa.

## Consejos

- Usá el juego en **pantalla completa sin bordes** si la captura sale negra.
- Si la captura por GPU falla, la app pasa sola a GDI. También se puede forzar en Ajustes → Avanzado.

## Prueba sin jugar

```powershell
$env:LOLREC_SELFTEST='1'; $env:LOLREC_OUTDIR="$env:TEMP\lolrec-test"; npm start
```

Graba 6 s de pantalla en esa carpeta, guarda la grabación y se cierra.

## Publicar una versión

```powershell
npm run release
```

Con todo commiteado en `main`: sube la versión (`0.1.2` → `0.1.3`; `npm run release -- minor` para `0.2.0`), arma el instalador con ffmpeg adentro, lo publica en GitHub Releases y hace commit, tag y push. Las apps instaladas la encuentran en los próximos minutos. Necesita `gh` con sesión iniciada. Para armar el instalador sin publicar: `npm run dist`.

## Licencia

[GPL-2.0 o posterior](LICENSE). El instalador incluye [FFmpeg](https://ffmpeg.org) como programa aparte, con su propia licencia GPL.

LoL Recorder no está respaldado por Riot Games y no refleja los puntos de vista ni las opiniones de Riot Games ni de nadie oficialmente involucrado en la producción o gestión de las propiedades de Riot Games. Riot Games y todas las propiedades asociadas son marcas comerciales o marcas registradas de Riot Games, Inc.
