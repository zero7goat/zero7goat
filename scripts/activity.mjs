// Draws the "On GitHub" picture from your real contribution numbers. No packages needed.
//   GH_TOKEN=... node scripts/activity.mjs <username> <output folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [login, out] = process.argv.slice(2);
if (!login || !out) throw new Error('Usage: node scripts/activity.mjs <username> <output folder>');
const fonts = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url), 'utf8'));

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${process.env.GH_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-activity' },
  body: JSON.stringify({
    query: `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
      totalContributions weeks{contributionDays{date contributionCount}}}}}}`,
    variables: { login },
  }),
});
const json = await res.json();
const calendar = json.data?.user?.contributionsCollection.contributionCalendar;
if (!calendar) throw new Error(`GitHub did not return any numbers: ${JSON.stringify(json).slice(0, 300)}`);

const days = calendar.weeks.flatMap((w) => w.contributionDays);
const weeks = calendar.weeks.map((w) => ({ date: w.contributionDays[0].date, n: w.contributionDays.reduce((a, d) => a + d.contributionCount, 0) }));
const active = days.filter((d) => d.contributionCount > 0).length;
let streak = 0;
let run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  streak = Math.max(streak, run);
}

// Letters are drawn as shapes, so the picture looks the same on every device
function text(font, string, x, y, size, fill) {
  const { upm, g } = fonts[font];
  let width = 0;
  let shapes = '';
  for (const ch of String(string)) {
    const [advance, d] = g[ch];
    if (d) shapes += `<path transform="translate(${width} 0)" d="${d}"/>`;
    width += advance;
  }
  return `<g fill="${fill}" transform="translate(${x.toFixed(2)} ${y}) scale(${(size / upm).toFixed(5)})">${shapes}</g>`;
}

const THEMES = {
  dark: { ink: '#efebe4', mute: '#a8a297', line: '#3d3a36', peak: '#e8483c' },
  light: { ink: '#0c0b0a', mute: '#5d5850', line: '#d3cec5', peak: '#d93a2f' },
};
const W = 840;
const H = 300;
const BASE = 262;
const TALL = 120;
const plural = (n, word) => (n === 1 ? word : `${word}s`);
const numbers = [
  [calendar.totalContributions, `${plural(calendar.totalContributions, 'contribution')} in a year`],
  [active, `active ${plural(active, 'day')}`],
  [streak, `${plural(streak, 'day')} in a row, at best`],
];
const max = Math.max(1, ...weeks.map((w) => w.n));
const step = W / weeks.length;
const month = (date) => new Date(date).toLocaleString('en', { month: 'short', timeZone: 'UTC' });

mkdirSync(out, { recursive: true });
for (const [name, c] of Object.entries(THEMES)) {
  let body = '';
  numbers.forEach(([n, label], i) => {
    body += text('big', n.toLocaleString('en'), i * 280, 56, 64, c.ink) + text('body', label, i * 280, 86, 20, c.mute);
  });
  weeks.forEach((w, i) => {
    const h = w.n ? Math.max(5, (w.n / max) * TALL) : 2;
    body += `<rect x="${(i * step).toFixed(1)}" y="${(BASE - h).toFixed(1)}" width="${(step - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${w.n === max ? c.peak : w.n ? c.ink : c.line}"/>`;
  });
  let last = -9;
  weeks.forEach((w, i) => {
    if (i && month(w.date) !== month(weeks[i - 1].date) && i - last > 7 && i < weeks.length - 2) {
      body += text('body', month(w.date), i * step, BASE + 28, 18, c.mute);
      last = i;
    }
  });
  const label = numbers.map(([n, l]) => `${n} ${l}`).join(', ');
  writeFileSync(`${out}/activity-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${body}</svg>\n`);
}
console.log(numbers.map(([n, l]) => `${n} ${l}`).join(' | '));
