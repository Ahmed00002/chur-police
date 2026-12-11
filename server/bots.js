import { randomInt } from 'node:crypto';

// Male names only for now, because the one character model is a man.
const NAMES = [
  'Rakib', 'Sajid', 'Tanvir', 'Arif', 'Shakil', 'Mehedi', 'Rifat', 'Sabbir', 'Nayeem', 'Fahim',
  'Imran', 'Sohan', 'Asif', 'Riyad', 'Jubayer', 'Shuvo', 'Hasib', 'Mahin', 'Rasel', 'Sumon',
  'Tamim', 'Ashik', 'Nahid', 'Parvez', 'Rubel', 'Siam', 'Adnan', 'Zihad', 'Emon', 'Anik',
  'Rakib Hasan', 'Arif Mahmud', 'Sajib Ahmed', 'Tanvir Islam', 'Fahim Khan', 'Mehedi 07',
  'Shakil_BD', 'Rifat99', 'Nayeem Vai', 'Sohan Khan', 'Imran Hossain', 'Joy', 'Akash', 'Sagor',
];

export function botName(players) {
  const used = new Set(players.map((p) => p.name));
  const free = NAMES.filter((n) => !used.has(n));
  return free[randomInt(free.length)];
}
