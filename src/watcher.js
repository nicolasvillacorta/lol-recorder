// Detecta partidas usando la Live Client Data API que el juego expone en
// https://127.0.0.1:2999 mientras hay una partida en curso.
const https = require('https');
const EventEmitter = require('events');

// El juego usa un certificado autofirmado de Riot. Este agente solo se usa
// para hablar con 127.0.0.1:2999, nunca con otros hosts.
const localAgent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

function getAllGameData() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      { host: '127.0.0.1', port: 2999, path: '/liveclientdata/allgamedata', agent: localAgent, timeout: 1500 },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

// Solo partidas jugadas (no espectador ni replays del cliente): requiere activePlayer.
function isPlayableGame(d) {
  return (
    d &&
    d.gameData &&
    typeof d.gameData.gameTime === 'number' &&
    d.activePlayer &&
    !d.activePlayer.error &&
    (d.activePlayer.summonerName || d.activePlayer.riotId)
  );
}

class GameWatcher extends EventEmitter {
  constructor(intervalMs = 2000, missesToEnd = 3) {
    super();
    this.intervalMs = intervalMs;
    this.missesToEnd = missesToEnd;
    this.inGame = false;
    this.misses = 0;
    this.timer = null;
  }

  start() {
    const loop = async () => {
      await this.tick();
      this.timer = setTimeout(loop, this.intervalMs);
    };
    loop();
  }

  stop() {
    clearTimeout(this.timer);
  }

  async tick() {
    let data = null;
    try {
      data = await getAllGameData();
    } catch {
      /* no hay partida */
    }
    const now = Date.now();
    if (isPlayableGame(data)) {
      this.misses = 0;
      if (!this.inGame) {
        this.inGame = true;
        this.emit('gameStart', data, now);
      }
      this.emit('update', data, now);
    } else if (this.inGame && ++this.misses >= this.missesToEnd) {
      this.inGame = false;
      this.misses = 0;
      this.emit('gameEnd');
    }
  }
}

module.exports = { GameWatcher };
