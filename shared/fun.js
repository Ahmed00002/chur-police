// Things players can do while they wait: shout a reaction, and the police's interrogation (jera).
// Shared so the server only accepts these and the client shows the same words.

// Reactions anyone can shout (the thief too: bluffing is half the fun).
// `point` needs someone to point at.
export const REACTIONS = {
  notme: { text: 'আমি না! 🙅', arms: 'wave' },
  point: { text: (name) => `${name} চোর! 👉`, arms: 'point' },
  laugh: { text: 'হা হা হা 😂', bounce: true },
  whisper: { text: 'ফিসফিস… 🤫', arms: 'cover' },
  whistle: { text: '🎵 শিস… 😗', arms: null },
};
export const REACTION_KINDS = Object.keys(REACTIONS);
export const REACT_COOLDOWN_MS = 1200;

// The police may question each suspect once. The suspect picks one of three answers.
// None of the answers says anything true; it is all bluff.
export const JERA = [
  { q: 'কাল রাতে কই ছিলি?', a: ['চা খাইতেসিলাম ☕', 'মায়ের কাছে ঘুমাইসিলাম 😴', 'আপনার বাসার সামনে দিয়া হাঁটতেসিলাম 🚶'] },
  { q: 'তোর পকেটে কী?', a: ['চকলেট 🍫', 'কিছু না স্যার 😇', 'আপনার মানিব্যাগ… মানে না! 😳'] },
  { q: 'চোখে চোখ রাখ! তুই চোর?', a: ['কসম আমি না 🤞', 'আমারে দেইখা কি চোর মনে হয়? 😤', 'হ… মানে না না! 😅'] },
  { q: 'এত ঘামতেসিস ক্যান?', a: ['গরম লাগতেসে 🥵', 'আপনারে দেইখা ভয় লাগে 😨', 'দৌড়াইয়া আসছি তো 🏃'] },
  { q: 'হাত দেখা! হাতে কী লাগানো?', a: ['ভাতের দাগ 🍚', 'মেহেদি স্যার 💅', 'চোরাই… মানে চকের গুঁড়া! ✏️'] },
];
