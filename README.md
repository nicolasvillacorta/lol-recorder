<p align="center"><img src="assets/logo.svg" width="460" alt="LoL Recorder"></p>

# LoL Recorder

App de escritorio (Windows) que graba solas tus partidas de League of Legends y te deja verlas con marcadores de asesinatos, muertes, asistencias, objetivos y estructuras.

## Uso

```powershell
npm install
npm start
```

Dejá la app abierta y jugá. Cuando termina la pantalla de carga empieza a grabar, y cuando cerrás la partida guarda el video. Las grabaciones quedan en `Videos\LoL Recorder` (se puede cambiar en Ajustes): cada partida es un `.mp4` más un `.json` con la ficha y los eventos.

Requisito: **ffmpeg** en el PATH (`winget install Gyan.FFmpeg`) o su ruta configurada en Ajustes.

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
