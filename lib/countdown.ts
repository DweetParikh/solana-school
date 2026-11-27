/** Time left until `target`, or null once it has passed (or is not a valid date). */
export function timeLeft(target: number, now: number) {
  const seconds = Math.floor((target - now) / 1000);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return {
    days: Math.floor(seconds / 86_400),
    hours: Math.floor((seconds % 86_400) / 3_600),
    minutes: Math.floor((seconds % 3_600) / 60),
    seconds: seconds % 60,
  };
}
