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
};

export const num = (n) => Number(n).toLocaleString('bn-BD', { useGrouping: false });
