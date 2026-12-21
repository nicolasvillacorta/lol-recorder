// Convierte los datos de la Live Client API en la ficha de la partida
// (campeón, KDA, resultado y eventos con su segundo dentro del video).

const MULTI = { 2: 'Doble asesinato', 3: 'Triple asesinato', 4: 'Cuádruple asesinato', 5: '¡Pentakill!' };
const DRAGON = {
  Fire: 'Infernal', Water: 'Oceánico', Earth: 'de Montaña', Air: 'de Nubes',
  Hextech: 'Hextech', Chemtech: 'Quimtech', Elder: 'Ancestral',
};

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
  if (!d) return { ...meta, champion: 'Grabación manual' };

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
  const tag = (a) => (a === true ? ' (aliado)' : a === false ? ' (enemigo)' : '');

  const off = Number.isFinite(sess.offset) ? sess.offset : 0;
  const events = [];
  let result = null;
  const push = (e, type, label, extra = {}) =>
    events.push({ t: Math.max(0, +(e.EventTime + off).toFixed(2)), gameTime: e.EventTime, type, label, ...extra });

  for (const e of (d.events && d.events.Events) || []) {
    switch (e.EventName) {
      case 'ChampionKill':
        if (isMe(e.KillerName)) push(e, 'kill', `Mataste a ${baseName(e.VictimName)}`);
        else if (isMe(e.VictimName)) push(e, 'death', `Te mató ${baseName(e.KillerName)}`);
        else if ((e.Assisters || []).some(isMe))
          push(e, 'assist', `Asistencia: ${baseName(e.KillerName)} → ${baseName(e.VictimName)}`);
        break;
      case 'Multikill':
        if (isMe(e.KillerName)) push(e, 'highlight', MULTI[e.KillStreak] || `Multikill x${e.KillStreak}`);
        break;
      case 'FirstBlood':
        if (isMe(e.Recipient)) push(e, 'highlight', '¡Primera sangre!');
        break;
      case 'Ace':
        push(e, 'highlight', e.AcingTeam === myTeam ? '¡Ace de tu equipo!' : 'Ace del enemigo', { ally: e.AcingTeam === myTeam });
        break;
      case 'DragonKill':
      case 'HeraldKill':
      case 'BaronKill':
      case 'HordeKill':
      case 'AtakhanKill': {
        const names = {
          DragonKill: `Dragón ${DRAGON[e.DragonType] || e.DragonType || ''}`.trim(),
          HeraldKill: 'Heraldo de la Grieta',
          BaronKill: 'Barón Nashor',
          HordeKill: 'Larvas del Vacío',
          AtakhanKill: 'Atakhan',
        };
        const a = allyOf(e.KillerName);
        const mine = isMe(e.KillerName) ? ' — ¡vos!' : '';
        push(e, 'objective', names[e.EventName] + tag(a) + mine, { ally: a });
        break;
      }
      case 'TurretKilled':
      case 'InhibKilled': {
        const what = e.EventName === 'TurretKilled' ? 'Torre' : 'Inhibidor';
        const st = structureTeam(e.TurretKilled || e.InhibKilled);
        const a = st && myTeam ? st !== myTeam : null;
        const label = a === true ? `${what} destruida` : a === false ? `${what} perdida` : `${what} destruida`;
        push(e, 'structure', label + (isMe(e.KillerName) ? ' — ¡vos!' : ''), { ally: a });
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
