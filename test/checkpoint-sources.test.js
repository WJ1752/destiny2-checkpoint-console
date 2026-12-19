'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { CHANNELS, buildQueueCommand, normalizeBungieId } = require('../desktop/checkpoint-sources.js');

test('uses a channel and encounter rule only when the published operands match', () => {
  assert.deepEqual(CHANNELS, ['d2checkpoints', 'soloraidsbot', 'luckbot9', 'destinycheckpoints', 'travelerschosenteam', 'd2chests', 'destiny2checkpoints']);
  const report = { login: 'd2checkpoints', activityId: 'kingsFall', activityCode: 'KF', encounterCode: 'Warpriest', difficultyCode: 'M' };
  assert.equal(buildQueueCommand(report, '测试 守护者#1234'), '!queue kf 2 m 测试 守护者#1234');
  assert.equal(buildQueueCommand({ ...report, login: 'soloraidsbot', queueCommand: '!queue arbitrary', slot: '2' }, 'Example#1234'), null);
  const epic = { login: 'soloraidsbot', activityId: 'desertPerpetual', activityCode: 'DesertPerpetual', encounterCode: 'KoregosEAI', difficultyCode: 'N' };
  assert.equal(buildQueueCommand({ ...epic, login: 'd2checkpoints' }, 'Example#1234'), null);
  assert.equal(buildQueueCommand({ ...epic, difficultyCode: 'M' }, 'Example#1234'), null);
  assert.equal(buildQueueCommand({ ...report, activityId: 'vaultGlass' }, 'Example#1234'), null);
  assert.equal(buildQueueCommand({ ...report, login: 'd2chests' }, 'Example#1234'), null);
  assert.equal(buildQueueCommand({ ...report, login: 'd2chests', encounterCode: 'Maze' }, 'Example#1234'), '!queue kf maze m Example#1234');
  assert.equal(buildQueueCommand({ ...report, encounterCode: 'constructor' }, 'Example#1234'), null);
});

test('formats verified application commands for all seven default channels', () => {
  const cases = [
    ['d2checkpoints', 'kingsFall', 'KF', 'Golgoroth', 'M', 'kf 3 m'],
    ['d2checkpoints', 'duality', 'Duality', 'Boss', 'M', 'd boss m'],
    ['luckbot9', 'pitHeresy', 'PoH', 'Boss', 'N', 'poh boss n'],
    ['destinycheckpoints', 'shatteredThrone', 'ST', 'Boss', 'N', 'st boss n'],
    ['soloraidsbot', 'kingsFall', 'KF', 'Golgoroth', 'N', 'kf 3 n'],
    ['soloraidsbot', 'kingsFall', 'KF', 'Maze', 'M', 'kf maze m'],
    ['soloraidsbot', 'vaultGlass', 'VoG', 'Atheon', 'N', 'vog 5 n'],
    ['soloraidsbot', 'vowDisciple', 'VotD', 'Caretaker', 'N', 'votd 2 n'],
    ['luckbot9', 'lastWish', 'LW', 'ShuroChi', 'N', 'lw shuro normal'],
    ['destinycheckpoints', 'rootNightmares', 'RoN', 'Nezarec', 'N', 'ron 4 n'],
    ['travelerschosenteam', 'salvationsEdge', 'SE', 'Verity', 'M', 'se 4 m'],
    ['travelerschosenteam', 'vespersHost', 'VH', 'Raneiks', 'M', 'vh 2 m'],
    ['d2chests', 'ghostsDeep', 'GotD', 'Boss', 'M', 'gotd boss m'],
    ['destiny2checkpoints', 'pInsurrection', 'P-Insurrection', 'InsurrectionPrime', 'N', 'p-insurrection insurrectionprime n'],
    ['destiny2checkpoints', 'salvationsEdge', 'SE', 'Verity', 'M', 'se verity m'],
    ['soloraidsbot', 'lastWish', 'LW', 'PostShuroChi', 'N', 'lw 0 n'],
    ['soloraidsbot', 'lastWish', 'LW', 'ShuroChi', 'N', 'lw 2 n'],
    ['soloraidsbot', 'desertPerpetual', 'DesertPerpetual', 'KoregosEAI', 'N', 'edp 1 n'],
    ['soloraidsbot', 'desertPerpetual', 'DesertPerpetual', 'KoregosAEI', 'N', 'edp 2 n'],
    ['d2chests', 'kingsFall', 'KF', 'Ships', 'M', 'kf ships m'],
    ['d2chests', 'crotasEnd', 'CE', 'Hallway', 'M', 'ce hallway m'],
    ['d2chests', 'vaultGlass', 'VoG', 'Gatekeeper', 'M', 'vog gatekeeper m'],
    ['d2chests', 'sunderedDoctrine', 'SD', 'Chest1', 'M', 'sd chest1 m'],
    ['d2chests', 'sunderedDoctrine', 'SD', 'Chest2', 'M', 'sd chest2 m'],
    ['d2chests', 'equilibrium', 'Equilibrium', 'Chest2', 'N', 'e chest2 n']
  ];
  for (const [login, activityId, activityCode, encounterCode, difficultyCode, command] of cases) {
    const report = { login, activityId, activityCode, encounterCode, difficultyCode };
    assert.equal(buildQueueCommand(report, 'Guardian#1234'), `!queue ${command} Guardian#1234`, `${login}/${encounterCode}`);
    assert.equal(buildQueueCommand({ ...report, login: 'unlisted-channel' }, 'Guardian#1234'), null);
  }
});

test('uses each channel’s own command for the same Shuro Chi checkpoint', () => {
  const report = { activityId: 'lastWish', activityCode: 'LW', encounterCode: 'ShuroChi', difficultyCode: 'N' };
  for (const [login, command] of [
    ['luckbot9', 'lw shuro normal'],
    ['d2chests', 'lw shuro-chi n'],
    ['soloraidsbot', 'lw 2 n']
  ]) {
    assert.equal(buildQueueCommand({ ...report, login }, 'Guardian#1234'), `!queue ${command} Guardian#1234`, login);
  }
});

test('rejects channel-exclusive checkpoints and activities on every other default channel', () => {
  const cases = [
    ['soloraidsbot', 'lastWish', 'LW', 'PostShuroChi', 'lw 0 n'],
    ['soloraidsbot', 'desertPerpetual', 'DesertPerpetual', 'KoregosEAI', 'edp 1 n'],
    ['d2chests', 'equilibrium', 'Equilibrium', 'Chest2', 'e chest2 n']
  ];
  for (const [channel, activityId, activityCode, encounterCode, command] of cases) {
    for (const login of CHANNELS) {
      const report = { login, activityId, activityCode, encounterCode, difficultyCode: 'N' };
      const expected = login === channel ? `!queue ${command} Guardian#1234` : null;
      assert.equal(buildQueueCommand(report, 'Guardian#1234'), expected, `${login}/${activityId}/${encounterCode}`);
    }
  }
});

test('checks difficulty and encounter against the selected channel before formatting', () => {
  const command = (login, activityId, activityCode, encounterCode, difficultyCode) =>
    buildQueueCommand({ login, activityId, activityCode, encounterCode, difficultyCode }, 'Guardian#1234');
  assert.equal(command('luckbot9', 'vowDisciple', 'VotD', 'Caretaker', 'N'), null);
  assert.equal(command('luckbot9', 'vowDisciple', 'VotD', 'Caretaker', 'M'), '!queue votd 2 m Guardian#1234');
  assert.equal(command('destinycheckpoints', 'vowDisciple', 'VotD', 'Caretaker', 'M'), null);
  assert.equal(command('travelerschosenteam', 'kingsFall', 'KF', 'Warpriest', 'N'), null);
  assert.equal(command('d2checkpoints', 'vespersHost', 'VH', 'Boss', 'N'), '!queue vh boss n Guardian#1234');
  assert.equal(command('d2checkpoints', 'vespersHost', 'VH', 'Boss', 'M'), null);
  assert.equal(command('d2chests', 'kingsFall', 'KF', 'Ships', 'N'), null);
  assert.equal(command('destiny2checkpoints', 'rootNightmares', 'RoN', 'Nezarec', 'M'), '!queue ron nezarec m Guardian#1234');
  assert.equal(command('soloraidsbot', 'rootNightmares', 'RoN', 'Nezarec', 'M'), '!queue ron 4 m Guardian#1234');
});

test('accepts a Bungie name and four digits without admitting extra chat lines', () => {
  assert.equal(normalizeBungieId('  守护者#1234  '), '守护者#1234');
  for (const invalid of ['Example#123', 'Example#１２３４', 'Example#1234\n!queue Another#9999', '#1234', ' #1234', 'Example\u2028#1234', 'p'.repeat(27) + '#1234']) {
    assert.equal(normalizeBungieId(invalid), '', invalid);
  }
});
