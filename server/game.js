import { randomInt } from 'node:crypto';
import { MIN_PLAYERS, MAX_PLAYERS, POINTS } from '../shared/rules.js';

// One role per chit: index = chit number.
export function dealRoles(count) {
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new Error('5-10 players needed');
  }
  const roles = ['chur', 'police', 'daroga', 'dakait'];
  while (roles.length < count) roles.push('citizen');
  for (let i = roles.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  return roles;
}

export function pointsFor(role, correct) {
  if (role === 'police') return correct ? POINTS.police : 0;
  if (role === 'chur') return correct ? 0 : POINTS.police;
  return POINTS[role];
}
