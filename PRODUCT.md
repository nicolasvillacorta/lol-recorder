# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Jugadores de League of Legends en PC con Windows, de cualquier nivel, que quieren volver a ver sus partidas para mejorar, revisar una pelea o guardar una jugada, sin acordarse de darle a grabar. Público abierto: cualquier jugador de LoL que descubra el sitio.

## Product Purpose
LoL Recorder es una app de escritorio para Windows que detecta cuándo empieza una partida de League of Legends, la graba sola (video y audio) y la guarda al terminar. La biblioteca muestra cada partida con campeón, resultado, KDA y modo, y el reproductor marca en la línea de tiempo asesinatos, muertes, asistencias, multikills, objetivos (dragones, Barón, Heraldo, Larvas, Atakhan) y estructuras. Éxito: el jugador instala, se olvida, y después encuentra cualquier jugada en segundos.

## Positioning
Grabación automática hecha solo para LoL: usa la API local oficial del cliente del juego (Live Client Data API, 127.0.0.1:2999) para saber cuándo grabar y qué pasó en cada segundo, sin leer memoria ni modificar el juego. Captura y codifica por GPU (NVENC / AMF / Quick Sync) para no afectar el rendimiento.

## Operating Context
Corre en segundo plano en Windows mientras el jugador usa el cliente de LoL. Graba con ffmpeg (captura Desktop Duplication por GPU), audio del sistema por loopback y micrófono opcional. Las grabaciones quedan en local (Videos\LoL Recorder por defecto) como MP4 + ficha JSON.

## Capabilities and Constraints
- Solo Windows. Graba partidas jugadas (no espectador ni replays del cliente).
- Gratis, descarga gratis, sin cuenta (confirmado). Código abierto bajo GPL-2.0 o posterior (repo público, como Warcraft Recorder); se puede tomar código de Warcraft Recorder (GPL-2.0). La monetización futura va por extras (plan Pro), no por cerrar el código.
- Monetización futura: indefinida. No mostrar planes ni precios hasta que existan.
- Descarga: el botón descarga el instalador `.exe` de LoL Recorder. Apunta al instalador de la última release de GitHub (releases/latest/download/LoLRecorder-Setup.exe).
- Recupera grabaciones si la app o la PC se cierran de golpe (MP4 fragmentado).
- Grabación manual disponible ("Grabar ahora").

## Brand Commitments
- Nombre: LoL Recorder (logotipo "LoLRecorder", bajada "Game video recorder").
- Logo: marca "LoL" de trazo continuo donde la "o" es un anillo de video con play y la luz REC (`assets/logo.svg`, `assets/logo-mark.svg`, `assets/icon.svg`).
- Paleta confirmada: Acid Lime #CCFF00, Cyber Mint #00FFCC, Deep Teal #004D40, Record Red #FF3B30, Clean White #F0F4F8.
- Referencia de arquitectura de información (no de estilo): warcraftrecorder.com. El diseño debe ser propio y no parecer copia.
- No usar marcas, logos, arte ni personajes de Riot Games. Producto no oficial: el sitio debe aclarar que no está respaldado por Riot Games.

## Evidence on Hand
- Capturas reales de la app: se pueden sacar de la app en `src/renderer` (biblioteca, reproductor con marcadores).
- No hay testimonios, cifras de usuarios, prensa ni benchmarks: no inventarlos.

## Product Principles
1. Cero fricción: instalar y olvidarse; graba sola.
2. Encontrar la jugada rápido: eventos marcados en la línea de tiempo.
3. No molestar al juego: GPU, sin tocar el cliente, sin cuenta.
4. Honestidad: no prometer funciones, cifras ni planes que no existen.

## Accessibility & Inclusion
Sitio en español. Contraste AA como mínimo; respetar prefers-reduced-motion.
