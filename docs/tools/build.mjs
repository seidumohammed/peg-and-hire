// Draws the diagrams and turns SYSTEM_DESIGN.md into one HTML page.
// Run from any folder: node docs/tools/build.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { C, Diagram, sequence } from './draw.mjs';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(docs, 'diagrams');
mkdirSync(out, { recursive: true });
const all = [];
const make = (file, d) => all.push([file, d]);

// 1. System context (C4 level 1)
{
  const d = new Diagram('ctx', 1130, 550, 'System context: three kinds of shop staff and customers use Peg & Hire, which sends email through an outside service');
  d.box(40, 50, 230, 110, { t: 'Shop owner', tag: '[Person]', d: 'Sets prices, staff and rules. Reads reports', k: 'person', round: 26 });
  d.box(40, 220, 230, 110, { t: 'Counter staff', tag: '[Person]', d: 'Serves customers in the shop', k: 'person', round: 26 });
  d.box(40, 390, 230, 110, { t: 'Workshop staff', tag: '[Person]', d: 'Repairs and inspects items', k: 'person', round: 26 });
  d.box(450, 200, 260, 150, { t: 'Peg & Hire', tag: '[Software system]', d: 'Knows what is free, booked, out, late or in repair, and what is owed' });
  d.box(860, 50, 230, 110, { t: 'Customer', tag: '[Person]', d: 'Hires equipment. Has no account', k: 'person', round: 26 });
  d.box(860, 390, 230, 110, { t: 'Email service', tag: '[External system]', d: 'Delivers messages, for example Brevo', k: 'ext' });
  d.arrow([[270, 105], [525, 105], [525, 200]], 'manages the shop', { at: [395, 105] });
  d.arrow([[270, 275], [450, 275]], ['books, hands over,', 'takes back'], { at: [357, 275] });
  d.arrow([[270, 445], [525, 445], [525, 350]], 'records repairs', { at: [395, 445] });
  d.arrow([[860, 105], [635, 105], [635, 200]], ['sees free dates,', 'asks for a booking'], { at: [750, 105] });
  d.arrow([[635, 350], [635, 445], [860, 445]], 'sends messages', { at: [748, 445] });
  d.arrow([[975, 390], [975, 160]], 'delivers email', { at: [975, 275] });
  make('01-context', d);
}

// 2. Containers (C4 level 2)
{
  const d = new Diagram('con', 1210, 740, 'Containers: two React front ends call one Spring Boot application, which uses one PostgreSQL database');
  d.box(170, 30, 240, 76, { t: 'Shop staff', tag: '[Person]', k: 'person', round: 26 });
  d.box(620, 30, 240, 76, { t: 'Customer', tag: '[Person]', k: 'person', round: 26 });
  d.boundary(40, 170, 930, 540, 'Peg & Hire');
  d.box(170, 215, 240, 112, { t: 'Staff app', tag: '[React, TypeScript, in the browser]', d: 'The board, bookings, counter and workshop screens' });
  d.box(620, 215, 240, 112, { t: 'Customer page', tag: '[React, TypeScript, in the browser]', d: 'Free dates and booking requests for one shop' });
  d.box(330, 415, 370, 116, { t: 'Application', tag: '[Java 25, Spring Boot 4.2, one Docker container]', d: 'All business rules, the API, sign-in and background jobs. Also serves both front ends' });
  d.box(330, 605, 370, 84, { t: 'Database', tag: '[PostgreSQL on Neon]', d: 'Shop data, calendar, sessions, photos, email queue', k: 'data', round: 20 });
  d.box(1000, 417, 190, 112, { t: 'Email service', tag: '[External system]', d: 'Accepts messages over HTTPS', k: 'ext' });
  d.arrow([[290, 106], [290, 215]], 'uses', { at: [290, 140] });
  d.arrow([[740, 106], [740, 215]], 'uses', { at: [740, 140] });
  d.arrow([[370, 327], [370, 415]], ['JSON over HTTPS,', 'session cookie'], { at: [370, 370] });
  d.arrow([[660, 327], [660, 415]], ['JSON over HTTPS,', 'no sign-in, limited'], { at: [660, 370] });
  d.arrow([[515, 531], [515, 605]], 'SQL over TLS', { at: [515, 567] });
  d.arrow([[700, 473], [1000, 473]], 'sends waiting emails', { at: [835, 473] });
  make('02-containers', d);
}

// 3. Components (C4 level 3)
{
  const d = new Diagram('cmp', 1200, 760, 'Components: modules inside the application and the only links allowed between them');
  d.boundary(30, 20, 1140, 720, 'Application (Spring Boot)');
  d.box(60, 60, 1080, 62, { t: 'Web layer', tag: 'REST controllers, sign-in, input checks, role checks, error format', k: 'ext' });
  d.box(60, 215, 230, 96, { t: 'messages', d: 'Writes emails to the queue and sends them' });
  d.box(390, 215, 340, 96, { t: 'bookings', d: 'Customers, bookings, handovers and returns. Coordinates each change of state' });
  d.box(900, 215, 240, 96, { t: 'workshop', d: 'Repairs, inspections and damage' });
  d.box(60, 400, 230, 96, { t: 'money', d: 'Charges, payments and deposits' });
  d.box(350, 400, 190, 96, { t: 'pricing', d: 'Pure calculation, no database' });
  d.box(640, 400, 260, 96, { t: 'availability', d: 'The only module that writes to the unit calendar', k: 'data' });
  d.box(60, 595, 190, 96, { t: 'reports', d: 'Read-only SQL, changes nothing' });
  d.box(310, 595, 200, 96, { t: 'accounts', d: 'Shops, staff, roles, sessions' });
  d.box(640, 595, 260, 96, { t: 'catalogue', d: 'Models, units, rates and photos' });
  d.arrow([[560, 122], [560, 215]], 'calls', { at: [560, 165] });
  d.arrow([[1020, 122], [1020, 215]], 'calls', { at: [1020, 165] });
  d.arrow([[390, 263], [290, 263]], 'events', { dash: true, at: [343, 263] });
  d.arrow([[430, 311], [430, 355], [175, 355], [175, 400]], 'adds charges', { at: [300, 355] });
  d.arrow([[485, 311], [485, 400]], 'asks price', { at: [485, 372] });
  d.arrow([[700, 311], [700, 400]], 'takes a unit', { at: [700, 355] });
  d.arrow([[590, 311], [590, 630], [640, 630]], 'reads models', { at: [590, 545] });
  d.arrow([[950, 311], [950, 448], [900, 448]], 'blocks a unit', { at: [950, 355] });
  d.arrow([[1060, 311], [1060, 643], [900, 643]], 'reads units', { at: [1060, 545] });
  d.arrow([[770, 496], [770, 595]], 'reads units', { at: [770, 545] });
  d.arrow([[640, 665], [510, 665]], 'current shop', { at: [574, 665] });
  make('03-components', d);
}

// 4. Data model
{
  const d = new Diagram('erd', 1130, 900, 'Data model: the main tables and how they are linked');
  d.table(40, 40, 'shop', ['id|PK', 'name', 'slug|UNIQUE', 'time_zone', 'currency'], 'own');
  d.table(40, 250, 'staff_member', ['id|PK', 'shop_id|FK', 'email|UNIQUE', 'role', 'password_hash'], 'own');
  d.table(40, 480, 'customer', ['id|PK', 'shop_id|FK', 'name', 'phone', 'email']);
  d.table(320, 40, 'equipment_model', ['id|PK', 'shop_id|FK', 'name', 'prep_minutes', 'deposit_minor']);
  d.table(320, 250, 'rate', ['id|PK', 'model_id|FK', 'kind', 'price_minor']);
  d.table(320, 480, 'booking', ['id|PK', 'customer_id|FK', 'starts_at', 'ends_at', 'state', 'expires_at']);
  d.table(600, 40, 'unit', ['id|PK', 'model_id|FK', 'code|UNIQUE', 'serial_number', 'service_state']);
  d.table(600, 250, 'repair', ['id|PK', 'unit_id|FK', 'reason', 'opened_at', 'closed_at']);
  d.table(600, 480, 'booking_line', ['id|PK', 'booking_id|FK', 'model_id|FK', 'name_copy', 'price_copy']);
  d.table(880, 40, 'unit_calendar', ['id|PK', 'unit_id|FK', 'period|NO OVERLAP', 'kind', 'repair_id|FK', 'booking_line_id|FK'], 'warn');
  d.table(880, 480, 'handover', ['id|PK', 'unit_id|FK', 'booking_line_id|FK', 'out_at', 'back_at', 'condition']);
  d.table(40, 740, 'charge', ['id|PK', 'booking_id|FK', 'amount_minor', 'reason'], 'person');
  d.table(320, 740, 'payment', ['id|PK', 'booking_id|FK', 'amount_minor', 'method'], 'person');
  d.table(600, 740, 'deposit_entry', ['id|PK', 'booking_id|FK', 'kind', 'amount_minor'], 'person');
  d.table(880, 285, 'activity', ['id|PK', 'staff_id|FK', 'action', 'happened_at'], 'ext');
  d.table(880, 740, 'outbox', ['id|PK', 'message', 'next_try_at', 'sent_at'], 'ext');
  d.link([[145, 180], [145, 250]]);
  d.link([[40, 110], [18, 110], [18, 550], [40, 550]]);
  d.link([[250, 110], [320, 110]]);
  d.link([[425, 180], [425, 250]]);
  d.link([[530, 110], [600, 110]]);
  d.link([[530, 150], [565, 150], [565, 530], [600, 530]]);
  d.link([[705, 180], [705, 250]]);
  d.link([[810, 90], [880, 90]]);
  d.link([[810, 320], [835, 320], [835, 166], [880, 166]]);
  d.link([[810, 520], [857, 520], [857, 190], [880, 190]]);
  d.link([[250, 555], [320, 555]]);
  d.link([[530, 580], [600, 580]]);
  d.link([[810, 575], [880, 575]]);
  d.link([[360, 642], [360, 695], [145, 695], [145, 740]]);
  d.link([[425, 642], [425, 740]]);
  d.link([[490, 642], [490, 695], [705, 695], [705, 740]]);
  make('04-data-model', d);
}

// 5. Two people book the last item
make('05-booking-race', sequence('race', 'Sequence: two staff members book the last free drill at the same moment and only one succeeds', [
  ['Staff A', 'person'], ['Staff B', 'person'], ['Application', 'own'], ['PostgreSQL', 'data'],
], [
  [0, 2, 'Book a hammer drill, 4 to 6 May'],
  [1, 2, 'Same model, same days'],
  ['group', 'Transaction A'],
  [2, 3, 'Lock the model row'],
  [2, 3, 'Remove expired holds'],
  [2, 3, 'Find a free unit: DRL-015'],
  [2, 3, 'Save calendar row, commit'],
  [2, 0, 'Booked: DRL-015', 'reply'],
  ['group', 'Transaction B waited for the lock and now continues'],
  [2, 3, 'Find a free unit'],
  [3, 2, 'None left', 'reply'],
  [2, 1, 'Just taken. Try other dates', 'bad'],
  ['note', 'If code ever skips the lock, the exclusion constraint still refuses the second row.'],
], 290));

// 6. Request, confirmation and email
make('06-request-email', sequence('mail', 'Sequence: a customer request is confirmed by staff and the email is sent safely afterwards', [
  ['Customer', 'person'], ['Staff', 'person'], ['Application', 'own'], ['PostgreSQL', 'data'], ['Job runner', 'own', 'inside the application'], ['Email service', 'ext'],
], [
  [0, 2, 'Ask for a floor sander, 8 to 10 May'],
  [2, 3, 'Save as REQUESTED'],
  [2, 0, 'Received, not booked yet', 'reply'],
  [1, 2, 'Confirm the request'],
  ['group', 'One transaction: all saved, or nothing'],
  [2, 3, 'Take a unit'],
  [2, 3, 'Set CONFIRMED'],
  [2, 3, 'Add email to the outbox'],
  [2, 1, 'Confirmed', 'reply'],
  ['group', 'After the transaction'],
  [2, 4, 'Wake up, there is work', 'reply'],
  [4, 3, 'Claim waiting emails'],
  [4, 5, 'Send'],
  [5, 4, 'Accepted', 'reply'],
  [4, 3, 'Mark as sent'],
  ['note', 'If sending fails, the email stays in the outbox and is tried again with longer gaps. The booking is not affected.'],
], 220));

// 7. Booking states
{
  const d = new Diagram('sta', 1280, 430, 'State diagram: the life of a booking from request to closed');
  const s = (x, y, t, k = 'own') => d.box(x, y, 150, 54, { t, k, round: 27 });
  const dot = (x, y) => d.mid.push(`<circle cx="${x}" cy="${y}" r="8" fill="${C.ink}"/>`);
  s(80, 170, 'REQUESTED', 'warn'); s(340, 170, 'CONFIRMED', 'data'); s(600, 170, 'OUT', 'person');
  s(860, 170, 'RETURNED'); s(1100, 170, 'CLOSED', 'ext');
  s(80, 330, 'DECLINED', 'ext'); s(265, 330, 'CANCELLED', 'ext'); s(445, 330, 'NO_SHOW', 'ext');
  s(340, 40, 'HELD', 'warn'); dot(155, 60); dot(260, 67);
  d.arrow([[268, 67], [340, 67]], 'items kept', { at: [300, 50] });
  d.arrow([[490, 67], [600, 67]], '15 minutes pass', { at: [545, 50] });
  d.text(655, 72, 'items are free again', { size: 12, fill: C.quiet });
  d.arrow([[155, 68], [155, 170]], 'customer asks', { at: [155, 115] });
  d.arrow([[415, 94], [415, 170]], 'staff book', { at: [415, 132] });
  d.arrow([[230, 197], [340, 197]], 'staff confirm', { at: [284, 180] });
  d.arrow([[490, 197], [600, 197]], 'hand over', { at: [543, 180] });
  d.arrow([[750, 197], [860, 197]], 'last item back', { at: [804, 180] });
  d.arrow([[1010, 197], [1100, 197]], 'settled', { at: [1053, 180] });
  d.arrow([[155, 224], [155, 330]], 'staff decline', { at: [155, 275] });
  d.arrow([[375, 224], [375, 285], [340, 285], [340, 330]], 'called off', { at: [325, 262] });
  d.arrow([[455, 224], [455, 285], [520, 285], [520, 330]], 'not collected', { at: [530, 262] });
  d.arrow([[640, 170], [640, 115], [710, 115], [710, 170]], 'part returned', { at: [675, 100] });
  d.text(1175, 255, 'Bill paid and', { size: 12, fill: C.quiet });
  d.text(1175, 271, 'no deposit held', { size: 12, fill: C.quiet });
  make('07-booking-states', d);
}

// 8. Late return
{
  const d = new Diagram('late', 1130, 470, 'Late return: the item is still out when the next booking starts, so the booking moves to another free unit');
  const X = (day) => 170 + day * 180;
  const days = ['Mon 4', 'Tue 5', 'Wed 6', 'Thu 7', 'Fri 8'];
  const bar = (a, b, y, t, k, dash) => {
    const [st, fl] = C[k];
    d.mid.push(`<rect x="${X(a)}" y="${y}" width="${X(b) - X(a)}" height="38" rx="6" fill="${fl}" stroke="${st}" stroke-width="1.5"${dash ? ' stroke-dasharray="6 4"' : ''}/>`);
    d.text((X(a) + X(b)) / 2, y + 24, t, { size: 13, bold: true, fill: st });
  };
  const board = (top, title) => {
    d.text(40, top, title, { anchor: 'start', size: 15, bold: true });
    d.back.push(`<rect x="40" y="${top + 14}" width="1050" height="142" rx="8" fill="#FAF8F4" stroke="#A9ABA3"/>`);
    days.forEach((t, i) => {
      d.text(X(i) + 90, top + 33, t, { size: 12, fill: C.quiet });
      d.back.push(`<line x1="${X(i)}" y1="${top + 14}" x2="${X(i)}" y2="${top + 156}" stroke="#D5D2C9"/>`);
    });
    d.text(56, top + 69, 'DRL-014', { anchor: 'start', size: 13, mono: true });
    d.text(56, top + 121, 'DRL-015', { anchor: 'start', size: 13, mono: true });
  };
  board(40, '1. The system sees the problem on Wednesday evening');
  bar(0, 2.5, 85, 'Out: Boateng', 'person'); bar(2.5, 3, 85, 'Overdue', 'bad');
  bar(3, 5, 85, 'At risk: Osei', 'warn', true);
  bar(0, 2, 137, 'In repair', 'ext');
  d.text(X(3.5), 161, 'Free from Wednesday', { size: 13, fill: C.own[0] });
  board(270, '2. Staff accept the suggested change');
  bar(0, 2.5, 315, 'Out: Boateng', 'person'); bar(2.5, 4, 315, 'Overdue, late fee grows', 'bad');
  bar(0, 2, 367, 'In repair', 'ext'); bar(3, 5, 367, 'Booked: Osei', 'data');
  d.text(40, 454, 'The planned calendar never changes by itself. Staff decide, and the change is recorded.', { anchor: 'start', size: 12.5, fill: C.quiet });
  make('08-late-return', d);
}

// 9. Deployment
{
  const d = new Diagram('dep', 1200, 720, 'Deployment: tested images move from GitHub to one container on Render, which uses PostgreSQL on Neon');
  d.box(40, 75, 160, 100, { t: 'Developer', tag: '[Laptop]', d: 'Local tests', k: 'person' });
  d.boundary(270, 25, 890, 185, 'GitHub');
  d.box(300, 70, 190, 110, { t: 'Repository', d: 'Code, database changes and this document', k: 'ext' });
  d.box(590, 70, 220, 110, { t: 'Actions', d: 'Tests on real PostgreSQL, browser tests, builds the image', k: 'ext' });
  d.box(910, 70, 220, 110, { t: 'Image registry', d: 'Every version kept, so an old one can return', k: 'ext' });
  d.boundary(410, 335, 420, 220, 'Render');
  d.box(440, 380, 360, 145, { t: 'Application container', tag: '[Docker, Java 25]', d: 'Runs database changes, then starts. Health check must pass before it receives visitors' });
  d.boundary(920, 335, 250, 220, 'Neon');
  d.box(945, 380, 200, 145, { t: 'PostgreSQL', tag: '[Managed database]', d: 'Point-in-time restore, sleeps when unused', k: 'data', round: 20 });
  d.box(40, 395, 220, 115, { t: 'Browser', tag: '[Staff and customers]', d: 'Tablet, computer or phone', k: 'person' });
  d.box(440, 625, 360, 66, { t: 'Email service', tag: '[External system]', k: 'ext' });
  d.arrow([[200, 125], [300, 125]], 'git push', { at: [242, 125] });
  d.arrow([[490, 125], [590, 125]], 'every push', { at: [538, 125] });
  d.arrow([[810, 125], [910, 125]], 'if all pass', { at: [858, 125] });
  d.arrow([[1020, 180], [1020, 270], [620, 270], [620, 380]], 'deploy, started by a person', { at: [820, 270] });
  d.arrow([[260, 452], [440, 452]], 'HTTPS', { at: [335, 452] });
  d.arrow([[800, 452], [945, 452]], 'SQL, TLS', { at: [875, 452] });
  d.arrow([[620, 525], [620, 625]], 'HTTPS', { at: [620, 588] });
  make('09-deployment', d);
}

// 10. Layers of protection
{
  const d = new Diagram('sec', 1220, 380, 'Security: each request passes five checks, and each check refuses in its own way');
  const steps = [
    ['Rate limit', 'Too many tries from one address or shop', '429 Too many'],
    ['Session', 'Valid cookie and CSRF token', '401 Sign in'],
    ['Role', 'This person may do this action', '403 Not allowed'],
    ['Shop filter', 'The query asks only for this shop', '404 Not found'],
    ['Row security', 'PostgreSQL hides other shops, even if code is wrong', 'No rows'],
  ];
  d.boundary(205, 25, 755, 195, 'Application');
  d.boundary(975, 25, 220, 195, 'Database');
  d.box(20, 75, 110, 110, { t: 'Request', k: 'person', round: 26 });
  steps.forEach(([t, text, no], i) => {
    const x = i === 4 ? 1000 : 225 + i * 190;
    d.box(x, 75, 150, 110, { t, d: text, k: i === 4 ? 'data' : 'own' });
    d.arrow([[x + 75, 185], [x + 75, 300]], 'refused', { color: C.bad[0], at: [x + 75, 248] });
    d.box(x, 300, 150, 48, { t: no, k: 'bad' });
    const from = i === 0 ? 130 : i === 4 ? 945 : x - 40;
    d.arrow([[from, 130], [x, 130]], null);
  });
  make('10-security', d);
}

let problems = 0;
for (const [file, d] of all) {
  for (const w of d.check()) { problems += 1; console.log(`${file}: ${w}`); }
  writeFileSync(join(out, `${file}.svg`), d.svg());
}
console.log(`${all.length} diagrams, ${problems} layout warnings`);

// Markdown to HTML. Supports only what SYSTEM_DESIGN.md uses.
const src = join(docs, 'SYSTEM_DESIGN.md');
if (existsSync(src)) {
  const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s) => e(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const toc = [];
  const html = readFileSync(src, 'utf8').replace(/\r/g, '').split(/\n{2,}/).map((b) => {
    b = b.trim();
    let m;
    if (!b) return '';
    if ((m = b.match(/^(#{1,3}) (.+)$/))) {
      if (m[1].length === 2) toc.push(m[2]);
      return `<h${m[1].length} id="${slug(m[2])}">${inline(m[2])}</h${m[1].length}>`;
    }
    if ((m = b.match(/^!\[([^\]]*)\]\(diagrams\/([^)]+)\)$/))) return `<figure tabindex="0">${readFileSync(join(out, m[2]), 'utf8').trim()}</figure>`;
    if (b.startsWith('|')) {
      const rows = b.split('\n').map((r) => r.slice(1, -1).split('|').map((c) => inline(c.trim())));
      return `<div class="scroll"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (/^- /.test(b)) return `<ul>${b.split('\n').map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    if (/^\d+\. /.test(b)) return `<ol>${b.split('\n').map((l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
    return `<p>${inline(b.replace(/\n/g, ' '))}</p>`;
  }).join('\n');
  const css = `:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#F6F2EA;color:#1D1F1C;font:16px/1.6 'IBM Plex Sans','Segoe UI',Arial,sans-serif}
.layout{display:grid;grid-template-columns:260px minmax(0,1fr);max-width:1440px;margin:auto}nav{position:sticky;top:0;height:100vh;overflow:auto;padding:32px 20px;font-size:14px}
nav a{display:block;padding:5px 10px;color:#1D1F1C;text-decoration:none;border-radius:5px}nav a:hover,nav a:focus-visible{background:#E2F0E6;color:#1F5A3C}
main{background:#fff;padding:48px 56px 96px;min-height:100vh}h1{font-size:34px;line-height:1.2;margin:0 0 16px}h2{font-size:24px;margin:56px 0 12px;padding-top:20px;border-top:1px solid #D5D2C9}h3{font-size:18px;margin:32px 0 8px}
p,ul,ol{max-width:75ch}a{color:#1F5A3C}code{font:0.9em 'IBM Plex Mono',Consolas,monospace;background:#F1EEE7;padding:1px 5px;border-radius:4px}
figure{margin:24px 0;padding:12px;border:1px solid #D5D2C9;border-radius:8px;overflow-x:auto}figure svg{display:block;margin:auto;max-width:100%;height:auto;min-width:860px}
.scroll{overflow-x:auto;margin:16px 0}table{border-collapse:collapse;width:100%;font-size:14.5px}th,td{text-align:left;vertical-align:top;padding:9px 12px;border-bottom:1px solid #E3E0D8}th{background:#F6F2EA}
@media(max-width:900px){.layout{display:block}nav{position:static;height:auto}main{padding:24px 16px}}@media print{nav{display:none}.layout{display:block}figure svg{min-width:0}figure,tr{break-inside:avoid}}`;
  writeFileSync(join(docs, 'system-design.html'), `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Peg &amp; Hire system design</title><style>${css}</style></head><body><div class="layout"><nav aria-label="Contents">${toc.map((t) => `<a href="#${slug(t)}">${inline(t)}</a>`).join('')}</nav><main>${html}</main></div></body></html>\n`);
  console.log('system-design.html written');
}
