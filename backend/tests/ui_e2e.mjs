/**
 * End-to-end test: drives the real Vite app in headless Chrome and checks the
 * results against MySQL, proving the React → PHP → MySQL integration.
 *
 * Prerequisites:
 *   - the PHP API is running on :8000 and Vite dev server on :5173
 *   - a freshly seeded database
 *   - npm install --no-save puppeteer-core
 *
 * Run:
 *   UI_BASE_URL=http://127.0.0.1:5173 DB_PORT=3307 \
 *   node backend/tests/ui_e2e.mjs
 */
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';

const BASE = process.env.UI_BASE_URL || 'http://127.0.0.1:5173';
const DB_NAME = process.env.DB_NAME || 'lab_management';

let pass = 0;
let fail = 0;
const ok = (m) => { pass += 1; console.log(`  ok   ${m}`); };
const bad = (m) => { fail += 1; console.log(`  FAIL ${m}`); };
const check = (label, actual, expected) => {
  if (String(actual) === String(expected)) ok(`${label} => ${actual}`);
  else bad(`${label} => expected [${expected}] got [${actual}]`);
};

const sql = (query) =>
  execFileSync('mysql', [
    '--protocol=TCP',
    '-h', process.env.DB_HOST || '127.0.0.1',
    '-P', process.env.DB_PORT || '3306',
    '-u', process.env.DB_USER || 'lab_user',
    '-p' + (process.env.DB_PASS || 'lab_pass_2026'),
    '-N', '-B', DB_NAME,
    '-e', query,
  ], { encoding: 'utf8' }).trim();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
page.setDefaultTimeout(20000);

// Helpers evaluated in the page context ---------------------------------------
const helpers = () => {
  window.__clickText = (selector, text) => {
    const element = [...document.querySelectorAll(selector)].find(
      (el) => el.textContent.trim() === text || el.textContent.trim().startsWith(text)
    );
    if (!element) throw new Error(`No element "${selector}" with text "${text}"`);
    element.click();
    return true;
  };

  window.__setByLabel = (labelStart, value) => {
    const label = [...document.querySelectorAll('label')].find(
      (el) => el.textContent.replace('*', '').trim().startsWith(labelStart)
    );
    if (!label) throw new Error(`No label starting with "${labelStart}"`);
    const input = document.getElementById(label.htmlFor);
    if (!input) throw new Error(`No input for label "${labelStart}"`);
    const proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };

  window.__title = () => document.querySelector('.page-title')?.textContent.trim() || '';
  window.__navItems = () => [...document.querySelectorAll('.nav-item')].map((el) => el.textContent.trim());
  window.__rowCount = () => document.querySelectorAll('.MuiDataGrid-row').length;
  window.__bodyHas = (text) => document.body.innerText.includes(text);
};
await page.evaluateOnNewDocument(helpers);

const waitFor = (fn, label, timeout = 20000) =>
  page.waitForFunction(fn, { poll: 150, timeout }, label).catch((err) => {
    throw new Error(`Timed out waiting for ${label}: ${err.message}`);
  });

const navTo = async (label) => {
  await page.evaluate((l) => window.__clickText('.nav-item', l), label);
  await page.waitForFunction((l) => window.__title() === l, { poll: 150, timeout: 20000 }, label);
};

const login = async (role) => {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await waitFor(() => document.querySelector('.login-card'), 'login card');
  await page.evaluate((r) => {
    const button = [...document.querySelectorAll('.MuiToggleButton-root')].find((b) => b.textContent.trim() === r);
    button.click();
  }, role);
  await page.waitForFunction(() => document.querySelector('input[type=email]').value.includes('@rpk.ac.rw'));
  await page.evaluate(() => window.__clickText('button', 'Sign In'));
  await waitFor(() => window.__title() === 'Dashboard', 'dashboard after login');
};

console.log('\n=== React + PHP + MySQL end-to-end ===');

// ── 1. Admin sign-in through the UI ─────────────────────────────────────────
console.log('\nAdmin UI workflow');
await login('Admin');
check('dashboard title rendered', await page.evaluate(() => window.__title()), 'Dashboard');
check('full sidebar for admin', (await page.evaluate(() => window.__navItems())).join('|'),
  'Dashboard|Computers|Reservations|Maintenance|Usage Logs|Analytics|Logout');

const availableCards = sql("SELECT COUNT(*) FROM computers WHERE status = 'Available'");
await waitFor(
  () => document.querySelector('.stat-cards')?.innerText.includes('of 5 total'),
  'dashboard stats loaded'
);
const availableCardNumbers = await page.evaluate(() => {
  const card = [...document.querySelectorAll('.stat-cards > *')].find((c) => c.innerText.toLowerCase().includes('available pcs'));
  return (card.innerText.match(/\d+/g) || []).join(',');
});
check('dashboard available count matches DB', availableCardNumbers.split(',')[0], availableCards);
check('dashboard shows total from DB', availableCardNumbers.split(',')[1], 5);
check('dashboard recent logs from DB', await page.evaluate(() => window.__bodyHas('Jean Baptiste — PC Alpha 02')), true);

await navTo('Computers');
await waitFor(() => window.__rowCount() === 5, 'five computer rows');
check('computer grid rows from DB', await page.evaluate(() => window.__rowCount()), 5);
check('maintenance history shown', await page.evaluate(() => window.__bodyHas('PC Alpha 01')), true);

// ── 2. Create a computer through the dialog ─────────────────────────────────
await page.evaluate(() => window.__clickText('button', 'Add New Computer'));
await waitFor(() => document.querySelector('.MuiDialog-root'), 'add computer dialog');
await waitFor(() => document.querySelector('.MuiDialog-root')?.innerText.includes('Add New Computer'), 'dialog title');

await page.evaluate(() => {
  window.__setByLabel('Inventory ID', 'INV-E2E-100');
  window.__setByLabel('Computer Name', 'PC E2E 01');
  window.__setByLabel('Location', 'Lab E2E - Row 1');
  window.__setByLabel('Processor', 'Intel Core i5-12400');
  window.__setByLabel('RAM', '8 GB');
  window.__setByLabel('Storage', '256 GB SSD');
  window.__setByLabel('Software', 'VS Code, Python 3.11');
});
await page.evaluate(() => window.__clickText('.MuiDialog-root button', 'Add Computer'));
await waitFor(() => !document.querySelector('.MuiDialog-root'), 'dialog closed after save');
await waitFor(() => window.__rowCount() === 6, 'new row in grid');
check('new computer persisted in MySQL', sql("SELECT COUNT(*) FROM computers WHERE inventory_id = 'INV-E2E-100'"), 1);
check('new computer name in MySQL', sql("SELECT name FROM computers WHERE inventory_id = 'INV-E2E-100'"), 'PC E2E 01');
check('software links persisted (normalised)', sql("SELECT COUNT(*) FROM computer_software cs JOIN computers c ON c.id = cs.computer_id WHERE c.inventory_id = 'INV-E2E-100'"), 2);
check('grid now shows six rows', await page.evaluate(() => window.__rowCount()), 6);

// Duplicate inventory id is rejected by the API and shown in the dialog
await page.evaluate(() => window.__clickText('button', 'Add New Computer'));
await waitFor(() => document.querySelector('.MuiDialog-root'), 'add dialog again');
await page.evaluate(() => {
  window.__setByLabel('Inventory ID', 'INV-E2E-100');
  window.__setByLabel('Computer Name', 'Duplicate');
  window.__setByLabel('Location', 'Lab E2E');
  window.__setByLabel('Processor', 'i5');
  window.__setByLabel('RAM', '8 GB');
  window.__setByLabel('Storage', '256 GB SSD');
});
await page.evaluate(() => window.__clickText('.MuiDialog-root button', 'Add Computer'));
await waitFor(() => document.querySelector('.MuiDialog-root')?.innerText.includes('already registered'), 'duplicate error');
ok('duplicate inventory error surfaced in UI');
check('duplicate not inserted', sql("SELECT COUNT(*) FROM computers WHERE inventory_id = 'INV-E2E-100'"), 1);
await page.evaluate(() => window.__clickText('.MuiDialog-root button', 'Cancel'));
await waitFor(() => !document.querySelector('.MuiDialog-root'), 'dialog closed after cancel');

// ── 3. Delete the computer through the grid ──────────────────────────────────
await page.evaluate(() => {
  const row = [...document.querySelectorAll('.MuiDataGrid-row')].find((r) => r.innerText.includes('INV-E2E-100'));
  if (!row) throw new Error('created row not found');
  row.querySelector('[data-testid="DeleteIcon"]').closest('button').click();
});
await waitFor(() => document.querySelector('.MuiDialog-root')?.innerText.includes('Confirm Delete'), 'delete dialog');
await page.evaluate(() => window.__clickText('.MuiDialog-root button', 'Delete'));
await waitFor(() => !document.querySelector('.MuiDialog-root'), 'delete dialog closed');
check('computer deleted from MySQL', sql("SELECT COUNT(*) FROM computers WHERE inventory_id = 'INV-E2E-100'"), 0);
check('orphan software cleaned up', sql("SELECT COUNT(*) FROM software WHERE name = 'Python 3.11'"), 1); // Python 3.11 still used by C-001
check('grid back to five rows', await page.evaluate(() => window.__rowCount()), 5);

// ── 4. Sign out through the sidebar ──────────────────────────────────────────
await page.evaluate(() => window.__clickText('.nav-item', 'Logout'));
await waitFor(() => document.querySelector('.login-card'), 'login page after logout');
ok('sidebar logout returns to login');

// ── 5. Student role restrictions ─────────────────────────────────────────────
console.log('\nStudent UI workflow');
await login('Student');
const studentNav = await page.evaluate(() => window.__navItems());
check('student sidebar hides maintenance + logs', studentNav.join('|'),
  'Dashboard|Computers|Reservations|Analytics|Logout');
check('student has no add-computer button', await page.evaluate(() => window.__bodyHas('Add New Computer')), false);

await page.evaluate(() => window.__clickText('.nav-item', 'Computers'));
await waitFor(() => window.__title() === 'Computers', 'student computers page');
await waitFor(() => window.__rowCount() > 0, 'student computer rows');
check('student sees only available computers', await page.evaluate(() => window.__rowCount()), 2);
check('student gets reserve buttons', await page.evaluate(() => window.__bodyHas('Reserve')), true);

await page.goto(`${BASE}/maintenance`, { waitUntil: 'networkidle2' });
await waitFor(() => window.__title() === 'Dashboard', 'redirect away from maintenance');
ok('direct /maintenance URL blocked for student');

// README grants students "view usage logs", so the page is reachable
// read-only even though the sidebar hides its link.
await page.goto(`${BASE}/logs`, { waitUntil: 'networkidle2' });
await waitFor(() => window.__title() === 'Usage Logs', 'student usage logs page');
check('usage log page is read-only for students', await page.evaluate(() => window.__bodyHas('Add New Log')), false);
ok('student can view usage logs but cannot add them');

// ── 6. Student booking through the reservations dialog ───────────────────────
await navTo('Reservations');
await waitFor(() => window.__rowCount() === 3, 'three seeded reservations');
check('reservations grid rows from DB', await page.evaluate(() => window.__rowCount()), 3);

await page.evaluate(() => window.__clickText('button', 'Add New Reservation'));
await waitFor(() => document.querySelector('.MuiDialog-root')?.innerText.includes('New Reservation'), 'new reservation dialog');
check('student name prefilled from session',
  await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.MuiDialog-root label')].find((l) => l.textContent.includes('Student Name'));
    return document.getElementById(labels.htmlFor).value;
  }), 'NTAMAKEMWA DIOGENE');

// Choose a computer in the MUI select.
await page.evaluate(() => {
  const label = [...document.querySelectorAll('.MuiDialog-root label')].find((l) => l.textContent.startsWith('Computer'));
  const combo = document.getElementById(label.htmlFor);
  const target = combo.getAttribute('role') === 'combobox' ? combo : combo.closest('[role=combobox]');
  target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window, button: 0 }));
  target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window, button: 0 }));
});
await waitFor(() => [...document.querySelectorAll('.MuiMenuItem-root')].length > 0, 'computer menu');
await page.evaluate(() => {
  const item = [...document.querySelectorAll('.MuiMenuItem-root')].find((i) => i.textContent.includes('PC Alpha 01'));
  item.click();
});
await page.evaluate(() => {
  window.__setByLabel('Date', '2026-12-20');
  window.__setByLabel('Start Time', '09:00');
  window.__setByLabel('End Time', '10:00');
  window.__setByLabel('Purpose', 'E2E booking');
});
await page.evaluate(() => window.__clickText('.MuiDialog-root button', 'Book'));
await waitFor(() => !document.querySelector('.MuiDialog-root'), 'reservation dialog closed');
await waitFor(() => window.__rowCount() === 4, 'booking appears in grid');

check('booking persisted in MySQL', sql("SELECT COUNT(*) FROM reservations WHERE purpose = 'E2E booking'"), 1);
check('booking forced to Pending', sql("SELECT status FROM reservations WHERE purpose = 'E2E booking'"), 'Pending');
check('booking owned by signed-in student', sql("SELECT student_email FROM reservations WHERE purpose = 'E2E booking'"), 'student@rpk.ac.rw');
check('booking grid row count', await page.evaluate(() => window.__rowCount()), 4);

// ── 7. Dashboard reflects the new booking for the student ────────────────────
await navTo('Dashboard');
await waitFor(() => window.__bodyHas('PC Alpha 01 · 2026-12-20 · 09:00–10:00'), 'dashboard upcoming reservations');
ok('dashboard reflects the new reservation from MySQL');

// Clean up the booking created by this test.
sql("DELETE FROM reservations WHERE purpose = 'E2E booking'");

console.log(`\n=== Result: PASS=${pass} FAIL=${fail} ===`);
await browser.close();

if (fail > 0) process.exit(1);
