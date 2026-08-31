import fs from 'fs';
let code = fs.readFileSync('server/db.ts', 'utf8');
code = code.replace('export function getWeekNumber(d: Date): number {', 'function getWeekNumber(d: Date): number {');
code = code.replace('export function getVNDate(date: Date = new Date()): Date {', 'function getVNDate(date: Date = new Date()): Date {');
code = code.replace('export { getWeekNumber };', 'export { getWeekNumber, getVNDate };');
fs.writeFileSync('server/db.ts', code);
