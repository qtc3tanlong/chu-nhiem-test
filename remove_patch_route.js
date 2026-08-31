import fs from 'fs';
let code = fs.readFileSync('server.ts', 'utf8');

const route = `
  app.get('/api/patch-activities', async (req, res) => {
    const raw = await db.getRawData();
    let changed = 0;
    raw.activities.forEach(a => {
      if (a.createdAt) {
        const actVNDate = getVNDate(new Date(a.createdAt));
        const newWeek = getWeekNumber(actVNDate);
        const newMonth = actVNDate.getMonth() + 1;
        const newYear = actVNDate.getFullYear();
        if (a.weekNumber !== newWeek || a.monthNumber !== newMonth || a.year !== newYear) {
          a.weekNumber = newWeek;
          a.monthNumber = newMonth;
          a.year = newYear;
          changed++;
        }
      }
    });
    if (changed > 0) {
      await db.commit();
    }
    res.json({ success: true, changed });
  });
`;

code = code.replace(route, "");
fs.writeFileSync('server.ts', code);
