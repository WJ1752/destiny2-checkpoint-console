'use strict';

const { activities: checkpointActivities } = require('./vision-data.json');

const CHANNELS = Object.freeze([
  'd2checkpoints', 'soloraidsbot', 'luckbot9', 'destinycheckpoints',
  'travelerschosenteam', 'd2chests', 'destiny2checkpoints'
]);

const creatorGuide = 'https://www.youtube.com/watch?v=og3tooPLjOU';
const teamGuide = 'https://www.youtube.com/watch?v=aQU3L8Iy4lQ';
const queueHelper = 'https://github.com/TravelersChosen/CheckpointQueueHelper/blob/main/queuehelper.html#L328';
const expandedQueueHelper = 'https://github.com/TravelersChosen/CheckpointQueueHelper/blob/main/index.html#L508';
const currentQueueHelper = 'https://www.travelerschosen.org/#/queuehelper';
const queueSheets = 'https://docs.google.com/spreadsheets/d/1JmV-28EMiC9q8hnSbtpTprtVjDcrPKPgE_UDuJQIQ8c/edit?gid=';
const vespersReplay = 'https://www.twitch.tv/videos/2931315720?t=18h49m22s';

const CHANNEL_SOURCES = Object.freeze({
  d2checkpoints: Object.freeze([`${queueSheets}2090837855`, creatorGuide, teamGuide, queueHelper, vespersReplay]),
  soloraidsbot: Object.freeze([`${queueSheets}353487289`, currentQueueHelper, 'https://www.twitch.tv/soloraidsbot']),
  luckbot9: Object.freeze([`${queueSheets}876293126`, creatorGuide, teamGuide, queueHelper]),
  destinycheckpoints: Object.freeze([`${queueSheets}976579848`, teamGuide, queueHelper]),
  travelerschosenteam: Object.freeze([`${queueSheets}1584931659`, creatorGuide, teamGuide, queueHelper]),
  d2chests: Object.freeze([currentQueueHelper, `${queueSheets}1882844670`, 'https://www.twitch.tv/d2chests']),
  destiny2checkpoints: Object.freeze([currentQueueHelper, `${queueSheets}1939180325`, 'https://www.twitch.tv/destiny2checkpoints'])
});

const ACTIVITIES = {
  kingsFall: { code: 'kf', master: true, encounters: { totems: '1', basilica: '1', warpriest: '2', golgoroth: '3', daughters: '4', oryx: '5', maze: 'maze', wall: 'wall' } },
  rootNightmares: { code: 'ron', master: true, encounters: { cataclysm: '1', scission: '2', macrocosm: '3', explicator: '3', nezarec: '4', chest1: 'chest1', chest2: 'chest2' } },
  vowDisciple: { code: 'votd', master: true, encounters: { acquisition: '1', caretaker: '2', exhibition: '3', rhulk: '4', chest1: 'chest1', chest2: 'chest2' } },
  salvationsEdge: { code: 'se', master: true, encounters: { substratum: '1', dissipation: '2', herald: '2', repository: '3', verity: '4', witness: '5', chest1: 'chest1', chest2: 'chest2' } },
  spireWatcher: { code: 'sotw', master: true, encounters: { boss: 'boss', ascent: '1', akacys: '2', akelous: '2', persys: 'boss', '1': '1', '2': '2', chest1: 'chest1', chest2: 'chest2' } },
  duality: { code: 'd', master: true, encounters: { boss: 'boss', gahlran: '1', vault: '2', caiatl: 'boss', '1': '1', '2': '2', chest1: 'chest1', chest2: 'chest2' } },
  ghostsDeep: { code: 'gotd', master: true, encounters: { boss: 'boss', ritual: '1', ecthar: '2', simmumah: 'boss', chest1: 'chest1' } },
  crotasEnd: { code: 'ce', master: true, encounters: { hallway: 'hallway', abyss: '1', bridge: '2', deathsinger: '3', crota: '4', chest2: 'chest2' } },
  graspAvarice: { code: 'goa', master: true, encounters: { boss: 'boss', ogre: '1', shield: '2', avarokk: 'boss', '1': '1', '2': '2', chest1: 'chest1', chest2: 'chest2' } },
  vaultGlass: { code: 'vog', master: true, encounters: { confluxes: '1', oracles: '2', templar: '3', gatekeeper: '4', atheon: '5', posttemplar: 'post-templar' } },
  lastWish: { code: 'lw', encounters: { queenswalk: 'queenswalk', kalli: '1', shurochi: '2', morgeth: '3', vault: '4', riven: '5', chest2: 'chest2', '2': '2', '5': '5' } },
  deepStoneCrypt: { code: 'dsc', encounters: { cryptsecurity: '1', atraks: '2', descent: '3', taniks: '4', chest2: 'chest2' } },
  desertPerpetual: { code: 'edp', encounters: {} },
  warlordsRuin: { code: 'wr', master: true, encounters: { boss: 'boss', rathil: '1', hefnd: 'boss', vengeance: 'boss', '2': '2', chest: 'chest' } },
  gardenSalvation: { code: 'gos', encounters: { embrace: '1', undergrowth: '2', consecratedmind: '3', sanctifiedmind: 'sanctified', chest1: 'chest1', chest2: 'chest2' } },
  vespersHost: { code: 'vh', master: true, encounters: { boss: 'boss', '1': '1', '2': '2', '3': '3', raneiks: '2', chest1: 'chest1', chest2: 'chest2' } },
  sunderedDoctrine: { code: 'sd', master: true, encounters: { boss: 'boss', '1': '1', '2': '2', '3': '3', chest1: 'chest1', chest2: 'chest2' } },
  pitHeresy: { code: 'poh', encounters: { boss: 'boss' } },
  shatteredThrone: { code: 'st', encounters: { boss: 'boss' } },
  equilibrium: { code: 'e', encounters: { chest2: 'chest2' } },
  pInsurrection: { code: 'p-insurrection', encounters: { consecratedmind: 'consecratedmind', insurrectionprime: 'insurrectionprime', calus: 'calus', morgeth: 'morgeth' } },
  pCalus: { code: 'p-calus', encounters: { calus: 'calus' } },
  pMorgeth: { code: 'p-morgeth', encounters: { morgeth: 'morgeth' } }
};

// Published channel sheets plus previously supported checkpoints from live boards.
// Only explicitly listed command tokens are eligible for each difficulty.
const CHANNEL_RULES = {
  d2checkpoints: {
    kingsFall: { n: ['2', '5'], m: ['2', '3', 'wall', '5'] },
    rootNightmares: { n: ['4'], m: ['2', '3', '4'] },
    vowDisciple: { n: ['4'], m: ['2', 'chest2', '4'] },
    salvationsEdge: { n: ['chest1', 'chest2', '5'], m: ['chest1', 'chest2', '5'] },
    spireWatcher: { n: ['boss'], m: ['1', '2', 'boss'] },
    duality: { n: ['boss'], m: ['1', '2', 'boss'] },
    ghostsDeep: { n: ['boss'], m: ['chest1', '2', 'boss'] },
    crotasEnd: { n: ['4'], m: ['1', 'hallway', '4'] },
    graspAvarice: { m: ['1', 'boss'] },
    vaultGlass: { n: ['5'], m: ['1', 'post-templar', '5'] },
    lastWish: { n: ['2', '3', 'queenswalk'] },
    deepStoneCrypt: { n: ['chest2'] },
    warlordsRuin: { n: ['boss'], m: ['2', 'boss'] },
    gardenSalvation: { n: ['chest1', 'sanctified'] },
    vespersHost: { n: ['boss'] },
    sunderedDoctrine: { n: ['boss'], m: ['boss'] },
    pitHeresy: { n: ['boss'] },
    shatteredThrone: { n: ['boss'] },
    pInsurrection: { n: ['calus', 'insurrectionprime'] },
    pCalus: { n: ['calus'] },
    pMorgeth: { n: ['morgeth'] }
  },
  soloraidsbot: {
    kingsFall: { n: ['3'], m: ['maze', '3', '5'] },
    rootNightmares: { n: ['3', '4'], m: ['2', '3', '4'] },
    vowDisciple: { n: ['2'], m: ['1', '2'] },
    salvationsEdge: { n: ['2', '3', '5'], m: ['2', '5'] },
    vaultGlass: { n: ['3', '4', '5'], m: ['3', '4', '5'] },
    crotasEnd: { n: ['3', '4'], m: ['3', '4'] },
    lastWish: { n: ['0', '2', '5'] },
    deepStoneCrypt: { n: ['1', '2', '3'] },
    desertPerpetual: { n: ['1', '2'] }
  },
  luckbot9: {
    kingsFall: { n: ['2', '5'], m: ['2', '4', '5'] },
    rootNightmares: { n: ['4'], m: ['chest1', '2', '4'] },
    vowDisciple: { n: ['4'], m: ['2', 'chest2', '4'] },
    salvationsEdge: { n: ['chest1', 'chest2', '5'] },
    spireWatcher: { n: ['boss'], m: ['1', '2', 'boss'] },
    duality: { n: ['boss'], m: ['1', '2', 'boss'] },
    ghostsDeep: { n: ['boss'], m: ['chest1', '2', 'boss'] },
    crotasEnd: { n: ['4'], m: ['4'] },
    graspAvarice: { m: ['1', '2', 'boss'] },
    vaultGlass: { n: ['5'], m: ['1', '5'] },
    lastWish: { n: ['shuro', 'queenswalk'] },
    deepStoneCrypt: { n: ['chest2'] },
    warlordsRuin: { n: ['boss'], m: ['2', 'chest', 'boss'] },
    gardenSalvation: { n: ['chest1', 'sanctified'] },
    vespersHost: { n: ['boss'] },
    sunderedDoctrine: { n: ['boss'], m: ['boss'] },
    pitHeresy: { n: ['boss'] },
    shatteredThrone: { n: ['boss'] },
    pInsurrection: { n: ['consecratedmind'] }
  },
  destinycheckpoints: {
    kingsFall: { n: ['5'], m: ['1', 'maze', 'wall'] },
    rootNightmares: { n: ['4'], m: ['1', 'chest1'] },
    vowDisciple: { n: ['4'], m: ['chest1', 'chest2', '4'] },
    salvationsEdge: { n: ['chest1', 'chest2'], m: ['chest1', 'chest2'] },
    spireWatcher: { n: ['boss'], m: ['chest1', 'chest2', 'boss'] },
    duality: { n: ['boss'] },
    ghostsDeep: { n: ['boss'], m: ['chest1', '2', 'boss'] },
    crotasEnd: { n: ['4'], m: ['4'] },
    graspAvarice: { m: ['chest1', 'chest2', 'boss'] },
    vaultGlass: { m: ['1', 'post-templar'] },
    lastWish: { n: ['2', 'queenswalk'] },
    deepStoneCrypt: { n: ['chest2'] },
    warlordsRuin: { n: ['boss'], m: ['2', 'chest', 'boss'] },
    gardenSalvation: { n: ['chest1', 'sanctified'] },
    vespersHost: { n: ['boss'] },
    sunderedDoctrine: { n: ['boss'], m: ['boss'] },
    pitHeresy: { n: ['boss'] },
    shatteredThrone: { n: ['boss'] },
    pInsurrection: { n: ['morgeth'] }
  },
  travelerschosenteam: {
    kingsFall: { n: ['5'], m: ['maze', 'wall', '5'] },
    rootNightmares: { n: ['4'], m: ['chest1', 'chest2', '4'] },
    vowDisciple: { n: ['4'], m: ['chest1', 'chest2', '4'] },
    salvationsEdge: { n: ['chest1', 'chest2', '5'], m: ['chest1', 'chest2', '4'] },
    spireWatcher: { n: ['boss'], m: ['chest1', 'chest2', 'boss'] },
    duality: { n: ['boss'], m: ['boss'] },
    ghostsDeep: { n: ['boss'], m: ['chest1', '2', 'boss'] },
    crotasEnd: { n: ['4'], m: ['hallway', '4'] },
    graspAvarice: { m: ['chest1', 'chest2', 'boss'] },
    vaultGlass: { n: ['5'], m: ['1', 'post-templar', '5'] },
    lastWish: { n: ['2', 'queenswalk'] },
    deepStoneCrypt: { n: ['chest2'] },
    warlordsRuin: { n: ['boss'], m: ['2', 'chest', 'boss'] },
    gardenSalvation: { n: ['chest1', 'sanctified'] },
    vespersHost: { n: ['boss'], m: ['2'] },
    sunderedDoctrine: { n: ['boss'], m: ['boss'] },
    pitHeresy: { n: ['boss'] },
    shatteredThrone: { n: ['boss'] }
  },
  d2chests: {
    kingsFall: { m: ['ships', 'maze', 'wall'] },
    rootNightmares: { m: ['chest1', 'chest2'] },
    vowDisciple: { m: ['chest1', 'chest2'] },
    salvationsEdge: { n: ['chest1', 'chest2'], m: ['chest1', 'chest2'] },
    spireWatcher: { m: ['chest1', 'chest2'] },
    duality: { m: ['chest1', 'chest2'] },
    ghostsDeep: { m: ['chest1', 'boss'] },
    crotasEnd: { n: ['4'], m: ['abyss', 'hallway'] },
    graspAvarice: { m: ['chest1', 'chest2'] },
    vaultGlass: { m: ['confluxes', 'post-templar', 'gatekeeper'] },
    lastWish: { n: ['shuro-chi'] },
    deepStoneCrypt: { n: ['chest2'] },
    warlordsRuin: { m: ['chest'] },
    gardenSalvation: { n: ['chest1', 'sanctified'] },
    vespersHost: { m: ['chest1', 'chest2'] },
    sunderedDoctrine: { m: ['chest1', 'chest2'] },
    equilibrium: { n: ['chest2'] }
  },
  destiny2checkpoints: {
    kingsFall: { m: ['maze', 'wall'] },
    rootNightmares: { m: ['nezarec'] },
    vowDisciple: { m: ['rhulk'] },
    salvationsEdge: { n: ['verity'], m: ['verity'] },
    vaultGlass: { m: ['post-templar'] },
    vespersHost: { m: ['2'] },
    pInsurrection: { n: ['insurrectionprime'] },
    pCalus: { n: ['calus'] },
    pMorgeth: { n: ['morgeth'] }
  }
};

const CHANNEL_ENCOUNTERS = {
  luckbot9: { lastWish: { shurochi: 'shuro', '2': 'shuro' } },
  soloraidsbot: {
    lastWish: { postshurochi: '0' },
    desertPerpetual: { koregoseai: '1', koregosaei: '2' }
  },
  d2chests: {
    kingsFall: { ships: 'ships' },
    lastWish: { shurochi: 'shuro-chi', '2': 'shuro-chi' },
    vaultGlass: { confluxes: 'confluxes', gatekeeper: 'gatekeeper' },
    crotasEnd: { abyss: 'abyss' }
  },
  destiny2checkpoints: {
    rootNightmares: { nezarec: 'nezarec' },
    vowDisciple: { rhulk: 'rhulk' },
    salvationsEdge: { verity: 'verity' }
  }
};

const ACTIVITY_ID_ALIASES = { crotaEnd: 'crotasEnd', deepStoneLegacy: 'deepStoneCrypt' };

function normalizeBungieId(value) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) return '';
  const id = value.trim();
  const match = /^([^#]+)#[0-9]{4}$/u.exec(id);
  if (!match || match[1].trim() !== match[1] || [...match[1]].length > 26) return '';
  return id;
}

function buildQueueCommand(report, bungieId) {
  const player = normalizeBungieId(bungieId);
  if (!player || !report || !CHANNELS.includes(report.login)) return null;

  const difficulty = typeof report.difficultyCode === 'string' ? report.difficultyCode.toLowerCase() : '';
  if (difficulty !== 'n' && difficulty !== 'm') return null;
  if (typeof report.activityId !== 'string' || typeof report.activityCode !== 'string' || typeof report.encounterCode !== 'string') return null;
  const activityId = Object.hasOwn(ACTIVITY_ID_ALIASES, report.activityId) ? ACTIVITY_ID_ALIASES[report.activityId] : report.activityId;
  if (!Object.hasOwn(checkpointActivities, activityId) || checkpointActivities[activityId].activityCode.toLowerCase() !== report.activityCode.toLowerCase()) return null;
  const activity = ACTIVITIES[activityId];
  if (!activity || (difficulty === 'm' && !activity.master)) return null;

  // Normalize the internal OCR label solely for lookup. Only the fixed token
  // from the operator's table can become part of a message.
  const label = report.encounterCode.toLowerCase().replace(/[ -]/g, '');
  const allowed = CHANNEL_RULES[report.login]?.[activityId]?.[difficulty];
  if (!allowed) return null;
  const overrides = CHANNEL_ENCOUNTERS[report.login]?.[activityId];
  const encounters = overrides && Object.hasOwn(overrides, label) ? overrides : activity.encounters;
  if (!Object.hasOwn(encounters, label)) return null;
  const encounter = encounters[label];
  if (!allowed.includes(encounter)) return null;
  const mode = report.login === 'luckbot9' && encounter === 'shuro' ? 'normal' : difficulty;
  return `!queue ${activity.code} ${encounter} ${mode} ${player}`;
}

module.exports = { CHANNELS, CHANNEL_SOURCES, normalizeBungieId, buildQueueCommand };
