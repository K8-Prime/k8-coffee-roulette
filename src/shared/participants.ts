export const PARTICIPANTS = [
  'Mr. Kim', 'Mr. Thanh', 'Mr. Quang', 'Mr. Giang', 'Mr. Nam', 'Mr. Hieu',
  'Mr. Thinh', 'Ms. Cuc', 'Ms. Nhung', 'Ms. Kieu Linh', 'Ms. My Linh',
] as const;

export const KIM = 'Mr. Kim';
/** Mini-game pool: everyone except Mr. Kim. */
export const POOL = PARTICIPANTS.filter((p) => p !== KIM);
