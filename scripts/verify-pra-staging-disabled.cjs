/** Smoke test for the same isolated local app without PRA feature flags. */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { encode } = require('next-auth/jwt');
const { chromium } = require('playwright');
const url = process.env.PRA_TEST_DATABASE_URL;
if (!url) throw Error('PRA_TEST_DATABASE_URL is required.');
const parsed = new URL(url);
if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.port !== '55432' || parsed.pathname !== '/pra_regression') throw Error('Refusing non-isolated test database.');
process.env.DATABASE_URL = url;
const prisma = new PrismaClient();
const origin = 'http://127.0.0.1:3388';
const email = `pra-flag-off-${randomUUID()}@example.test`;
(async () => {
  let browser;
  try {
    const user = await prisma.user.create({ data: { email, name: 'Synthetic User' } });
    browser = await chromium.launch({ executablePath: process.env.PRA_TEST_CHROMIUM || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext();
    const token = await encode({ secret: 'local-synthetic-test-secret-not-production', token: { email, name: 'Synthetic User', sub: user.id } });
    await context.addCookies([{ name: 'next-auth.session-token', value: token, url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}/tax/sales-tax/pra`, { waitUntil: 'networkidle' });
    await page.getByLabel('Business / registered person name').fill('Flags-off Synthetic Business');
    await page.getByLabel('PRA registration number').fill('TEST-123');
    await page.getByLabel('Working-period start').fill('2026-11-01');
    await page.getByLabel('Working-period end').fill('2026-11-30');
    await page.getByRole('button', { name: 'Save draft & continue' }).click();
    await page.getByRole('heading', { name: 'Invoices, annexures and evidence' }).waitFor();
    assert.equal(await page.locator('section[aria-labelledby="pra-workpapers-heading"]').count(), 1, 'workpapers must be present without a feature flag');
    const csv = Buffer.from('Date,Description,Debit,Credit\n2026-11-15,Flags off receipt,,100.00\n');
    await page.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles({ name: 'flags-off.csv', mimeType: 'text/csv', buffer: csv });
    await page.getByText('Flags off receipt', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Review preparation' }).click();
    assert.equal(await page.locator('section[aria-labelledby="pra-scenario-heading"]').count(), 1, 'scenario panel must be present without a feature flag');
    await page.getByRole('heading', { name: 'PRA research: review before filing' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Mark local checklist reviewed' }).isDisabled(), true);
    await page.getByText('Local checklist marking is temporarily unavailable', { exact: false }).waitFor();
    assert.equal((await prisma.praPreparationDraft.findFirstOrThrow({where:{userId:user.id}})).reviewedAt,null);
    console.log('PRA browser smoke passed: draft, CSV, research and disabled legacy review; panels available without feature flags.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
