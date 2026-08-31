function getVNTime(date = new Date()) {
  const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
  return new Date(utc + (3600000 * 7));
}

function getWeekNumber(d) {
  const target = new Date(d.valueOf());
  const dayNr = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}

const now = new Date('2026-08-23T23:00:00Z'); // 6 AM Monday VN time
const vnNow = getVNTime(now);

console.log("UTC Date:", now.toISOString());
console.log("UTC Week:", getWeekNumber(now));
console.log("VN Date:", vnNow.toISOString());
console.log("VN Week:", getWeekNumber(vnNow));

