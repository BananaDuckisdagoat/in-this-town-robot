// Decides whether this run should make a video, so that late or dropped GitHub schedules are caught up
// and a slot is never filled twice. Prints go=true|false and slot=<id> for $GITHUB_OUTPUT.
// KIND=daily: slots at 13:00 UTC always, plus 18:00 and 00:00 UTC until BOOST_UNTIL.
// KIND=weekly: one slot per week, Sunday 20:00 UTC.  A slot is caught up for CATCHUP_HOURS (default 10).
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const kind = process.env.KIND || 'daily', now = new Date(process.env.NOW || Date.now());
const boostUntil = process.env.BOOST_UNTIL || '2027-01-02', catchup = +(process.env.CATCHUP_HOURS || 10) * 36e5;
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return []; } };
const out = (go, slot, why) => { console.log(`go=${go}\nslot=${slot}`); console.error(why); process.exit(0); };
if (process.env.MANUAL === 'true') out(true, `manual-${now.toISOString().slice(0, 16)}`, 'Manual run');

const slots = [];
for (let d = -1; d <= 0; d++) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + d));
  const ymd = day.toISOString().slice(0, 10);
  if (kind === 'weekly') { if (day.getUTCDay() === 0) slots.push(new Date(`${ymd}T20:00:00Z`)); continue; }
  for (const h of [0, 13, 18]) {
    const t = new Date(`${ymd}T${String(h).padStart(2, '0')}:00:00Z`);
    if (h !== 13 && ymd > boostUntil) continue;
    slots.push(t);
  }
}
const due = slots.filter(t => t <= now && now - t < catchup).sort((a, b) => b - a)[0];
if (!due) out(false, '', 'No slot due right now');
const slot = `${kind}-${due.toISOString().slice(0, 13)}`;
const done = read(kind === 'weekly' ? 'episodes/weekly.json' : 'episodes/published.json').some(p => p.slot === slot);
out(!done, slot, done ? `Slot ${slot} already filled` : `Slot ${slot} is due: making it now`);
