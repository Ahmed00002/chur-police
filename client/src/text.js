// All role names and UI text live here, so the language can be changed in one place.
export const ROLE = { daroga: 'দারোগা', citizen: 'সিটিজেন', police: 'পুলিশ', dakait: 'ডাকাত', chur: 'চোর' };

export const ERRORS = {
  NO_ROOM: 'এই কোডের কোনো রুম নেই',
  ROOM_FULL: 'রুমে ১০ জন হয়ে গেছে',
  IN_ROUND: 'রাউন্ড চলছে, শেষ হলে আবার চেষ্টা করুন',
  NAME_REQUIRED: 'আপনার নাম লিখুন',
  NEED_PLAYERS: 'কমপক্ষে ৫ জন লাগবে',
  WAIT_RECONNECT: 'একজনের নেট ফেরার অপেক্ষা করুন',
  CHIT_TAKEN: 'এই চিট আরেকজন নিয়ে ফেলেছে',
  SEAT_GONE: 'আগের রুমে আপনার জায়গা আর নেই',
  OFFLINE: 'সার্ভারের সাথে যোগাযোগ হচ্ছে না',
  SLOW_DOWN: 'একটু ধীরে চাপুন',
  BUSY: 'সার্ভার ব্যস্ত, পরে চেষ্টা করুন',
  WAIT: 'একটু দাঁড়াও, আগে মন্টু ভাই বলুক',
};

export const num = (n) => Number(n).toLocaleString('bn-BD', { useGrouping: false });

// Montu Bhai, the mohalla narrator. Every line is short, one or two seconds.
export const SAY = {
  open: 'আয় রে আয়! সন্ধ্যা নামসে, উঠানে চোর-পুলিশ হইবো!',
  // the recording says "another one has come"; the subtitle names who
  comes: (name) => `ওই যে, ${name} আইসা পড়সে!`,
  allHere: 'পুরা মহল্লা হাজির! এইবার চিটের পালা!',
  allHereHost: 'সবাই আইসা গেসে! হোস্ট, আর দেরি ক্যান?',
  pick: 'চিট তোলো… খবরদার, কাউরে দেখাইবা না!',
  pickHurry: 'আরে তাড়াতাড়ি! মা ডাক দিলো বইলা!',
  revealDaroga: 'এইবার পরিচয় পর্ব! দারোগা সাহেব, দয়া কইরা উঠেন!',
  darogaUp: 'এই তো, দারোগা সাহেব হাজির!',
  revealPolice: 'এইবার… পুলিশ মামা! চোর ধরার টাইম হইসে!',
  guess: 'পুলিশ সাহেব, চোখ খোলেন! একজন চোর, একজন ডাকাত… কোনটা?',
  guessHurry: 'টাইম শেষ! তাড়াতাড়ি ধরেন!',
  run: 'পুলিশ মামা দৌড় দিসে! দেখা যাক চোর ধরতে পারে কিনা!',
  noTime: 'হায় হায়, টাইম শেষ!',
  caught: 'চোর ধরা খাইসে!',
  caughtEnd: 'চোরের দশ দিন, পুলিশের এক দিন!',
  wrongEnd: 'আগেই বলসিলাম, ভুল ধরলে মাইর ফ্রি!',
  score: (top, zero) => `এই রাউন্ডে ${top} ৫০০ পাইলো, ${zero} শূন্য!`,
  champion: (name) => `মহল্লার চোর-পুলিশ চ্যাম্পিয়ন: ${name}!`,
  oneMore: 'আর এক রাউন্ড হবে নাকি, ভাই?',
  ma: 'দূর থেকে মা: “ভাত রান্না হয়েছে, আয়!”',
  dark: 'লোডশেডিং!',
  murgi: 'মুরগি পালাল, মুরগি!',
};

// What the players say in their bubbles outside the result scene.
export const BUBBLE = {
  daroga: 'আমি দারোগা! হুকুম আমার! 🫡',
  citizen: 'আমি নির্দোষ! 🙋',
  police: 'চোর ধরতে আসছি! 👮',
  whisper: 'ফিসফিস… 🤫',
  oooh: 'ওওওহ! 😮',
  lastPlace: 'পরের বার দেখে নেবো! 😂',
  goenda: 'আমি আগেই জানতাম! 🕵️⭐',
};

export const LOADING_TIP = 'মা ডাকলেই ভাত খেতে যেতে হবে, তাই চোর-পুলিশ ফাস্টে খেলি!';
