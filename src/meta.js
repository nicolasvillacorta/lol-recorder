// Convierte los datos de la Live Client API en la ficha de la partida
// (campeón, KDA, resultado y eventos con su segundo dentro del video).

// Cada evento guarda su clave de texto (i18n) para mostrarse en el idioma elegido, y además
// la etiqueta en español (label) para versiones viejas de la app.
const { eventLabel } = require('./i18n');

function variants(p) {
  const out = new Set();
  for (const v of [p && p.summonerName, p && p.riotId, p && p.riotIdGameName]) {
    if (v) {
      out.add(String(v));
      out.add(String(v).split('#')[0]);
    }
  }
  return out;
}

const baseName = (n) => String(n || '').split('#')[0];

// Turret_T1_..., Barracks_T2_...: T1 = ORDER (azul), T2 = CHAOS (rojo)
function structureTeam(name) {
  if (/_T1_/.test(name || '')) return 'ORDER';
  if (/_T2_/.test(name || '')) return 'CHAOS';
  return null;
}

function buildMeta(sess, durationSec) {
  const meta = {
    id: sess.id,
    createdAt: new Date(sess.startWall || Date.now()).toISOString(),
    duration: Math.round(durationSec),
    manual: !!sess.manual,
    events: [],
  };
  const d = sess.lastData;
  if (!d) return { ...meta, champion: 'Grabación manual' }; // la ventana lo muestra traducido

  const me = variants(d.activePlayer);
  const players = d.allPlayers || [];
  const meP = players.find((p) => [...variants(p)].some((v) => me.has(v))) || {};
  const myTeam = meP.team;
  const teamOf = new Map();
  for (const p of players) for (const v of variants(p)) teamOf.set(v, p.team);

  const isMe = (n) => !!n && (me.has(n) || me.has(baseName(n)));
  const allyOf = (n) => {
    const t = teamOf.get(n) ?? teamOf.get(baseName(n));
    return t ? t === myTeam : null;
  };
  const side = (a) => (a === true ? 'ally' : a === false ? 'enemy' : undefined);

  const off = Number.isFinite(sess.offset) ? sess.offset : 0;
  const events = [];
  let result = null;
  const push = (e, type, i18n, extra = {}) =>
    events.push({ t: Math.max(0, +(e.EventTime + off).toFixed(2)), gameTime: e.EventTime, type, label: eventLabel('es', { i18n }), i18n, ...extra });

  for (const e of (d.events && d.events.Events) || []) {
    switch (e.EventName) {
      case 'ChampionKill':
        if (isMe(e.KillerName)) push(e, 'kill', { k: 'ev.kill', p: { name: baseName(e.VictimName) } });
        else if (isMe(e.VictimName)) push(e, 'death', { k: 'ev.death', p: { name: baseName(e.KillerName) } });
        else if ((e.Assisters || []).some(isMe))
          push(e, 'assist', { k: 'ev.assist', p: { killer: baseName(e.KillerName), victim: baseName(e.VictimName) } });
        break;
      case 'Multikill':
        if (isMe(e.KillerName)) push(e, 'highlight', e.KillStreak >= 2 && e.KillStreak <= 5 ? { k: 'ev.multi' + e.KillStreak } : { k: 'ev.multiN', p: { n: e.KillStreak } });
        break;
      case 'FirstBlood':
        if (isMe(e.Recipient)) push(e, 'highlight', { k: 'ev.firstBlood' });
        break;
      case 'Ace':
        push(e, 'highlight', { k: e.AcingTeam === myTeam ? 'ev.aceAlly' : 'ev.aceEnemy' }, { ally: e.AcingTeam === myTeam });
        break;
      case 'DragonKill':
      case 'HeraldKill':
      case 'BaronKill':
      case 'HordeKill':
      case 'AtakhanKill': {
        const keys = { DragonKill: 'ev.dragon', HeraldKill: 'ev.herald', BaronKill: 'ev.baron', HordeKill: 'ev.horde', AtakhanKill: 'ev.atakhan' };
        const a = allyOf(e.KillerName);
        const i18n = { k: keys[e.EventName], side: side(a), mine: isMe(e.KillerName) || undefined };
        if (e.EventName === 'DragonKill' && e.DragonType) i18n.p = { dragon: e.DragonType };
        push(e, 'objective', i18n, { ally: a });
        break;
      }
      case 'TurretKilled':
      case 'InhibKilled': {
        const what = e.EventName === 'TurretKilled' ? 'turret' : 'inhib';
        const st = structureTeam(e.TurretKilled || e.InhibKilled);
        const a = st && myTeam ? st !== myTeam : null;
        push(e, 'structure', { k: `ev.${what}${a === false ? 'Lost' : 'Down'}`, mine: isMe(e.KillerName) || undefined }, { ally: a });
        break;
      }
      case 'GameEnd':
        result = e.Result; // "Win" | "Lose"
        break;
    }
  }

  const raw = String(meP.rawChampionName || '');
  const scores = meP.scores || {};
  return {
    ...meta,
    champion: meP.championName || 'Desconocido',
    championKey: raw.startsWith('game_character_displayname_') ? raw.slice('game_character_displayname_'.length) : null,
    summoner: d.activePlayer.riotId || d.activePlayer.summonerName || '',
    gameMode: d.gameData.gameMode || '',
    result,
    kills: scores.kills ?? 0,
    deaths: scores.deaths ?? 0,
    assists: scores.assists ?? 0,
    cs: scores.creepScore ?? 0,
    level: meP.level ?? null,
    team: myTeam || null,
    gameDuration: Math.round(d.gameData.gameTime || 0),
    videoOffset: off,
    events,
  };
}

module.exports = { buildMeta };
