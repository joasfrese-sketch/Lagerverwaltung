import { test, expect } from '@playwright/test';
import { installFake, makeData } from './fakeBackend.js';

const open = async (page, hash) => { await page.goto('/#/' + hash); await expect(page.locator('#page')).toBeVisible(); };

test.describe('Suche', () => {
  test('im Katalog tippfehler-tolerant und über Zubehör', async ({ page, context }) => {
    await installFake(context);
    await open(page, 'katalog');
    await page.click('[data-room="ALL"]');
    await page.fill('#q', 'bormaschine'); // Tippfehler
    await expect(page.locator('[data-card]')).toHaveCount(1);
    await expect(page.locator('[data-card="T-DRILL"]')).toBeVisible();
    await page.fill('#q', 'akku'); // steht nur im Zubehör der Kamera
    await expect(page.locator('[data-card="T-CAM"]')).toBeVisible();
    await page.fill('#q', 'kuche'); // ohne Umlaut
    await expect(page.locator('[data-card="K-TOPF"]')).toBeVisible();
  });
});

test.describe('Rückgängig', () => {
  const openDelete = async (page) => {
    await open(page, 'katalog');
    await page.click('[data-room="Küche"]');
    await page.click('[data-card="K-TOPF"] [data-act="more"]');
    await page.getByRole('button', { name: /Löschen/ }).click();
    await page.getByRole('button', { name: '🗑 Löschen' }).click();
  };
  test('Löschen lässt sich zurücknehmen – dann wird nichts gelöscht', async ({ page, context }) => {
    const { calls } = await installFake(context);
    await openDelete(page);
    await expect(page.locator('[data-card="K-TOPF"]')).toBeHidden();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.locator('[data-card="K-TOPF"]')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(calls.writes.filter((w) => w.method === 'DELETE')).toHaveLength(0);
  });
  test('ohne Rückgängig wird nach der Frist gelöscht', async ({ page, context }) => {
    test.setTimeout(30000);
    const { calls } = await installFake(context);
    await openDelete(page);
    await expect.poll(() => calls.writes.filter((w) => w.table === 'items' && w.method === 'DELETE').length, { timeout: 15000 }).toBe(1);
  });
  test('Statuswechsel ist sofort wirksam und rücknehmbar', async ({ page, context }) => {
    const { calls } = await installFake(context, { rpcHandlers: { set_item_status: () => null } });
    await open(page, 'katalog');
    await page.click('[data-room="Technik"]');
    await page.click('[data-card="T-DRILL"] [data-act="more"]');
    await page.getByRole('button', { name: /Als defekt markieren/ }).click();
    await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect.poll(() => calls.rpc.filter((c) => c.name === 'set_item_status').map((c) => c.args.p_status)).toEqual(['maintenance', 'active']);
  });
});

test.describe('Rückgabe mit Inhaltsprüfung', () => {
  test('fehlendes Zubehör wird in der Notiz vermerkt', async ({ page, context }) => {
    const { calls } = await installFake(context, { rpcHandlers: { return_rentals: () => 1 } });
    await open(page, 'ich');
    await page.click('[data-ret="r1"]');
    await page.getByLabel('Akku').uncheck();
    await expect(page.getByText(/Fehlt: Akku/)).toBeVisible();
    await page.getByLabel('Bemerkung').fill('Kratzer am Gehäuse');
    await page.getByRole('button', { name: 'Rückgabe bestätigen' }).click();
    await expect.poll(() => calls.rpc.find((c) => c.name === 'return_rentals')?.args.p_note).toBe('Kratzer am Gehäuse · Unvollständig – fehlt: Akku');
  });
  test('vollständig: keine Zusatzmeldung', async ({ page, context }) => {
    const { calls } = await installFake(context, { rpcHandlers: { return_rentals: () => 1 } });
    await open(page, 'ich');
    await page.click('[data-ret="r1"]');
    await page.getByRole('button', { name: 'Rückgabe bestätigen' }).click();
    await expect.poll(() => calls.rpc.find((c) => c.name === 'return_rentals')?.args.p_note).toBe('');
  });
});

test.describe('Scannen', () => {
  test('„Danach weiter scannen“ öffnet nach der Rückgabe die Kamera wieder', async ({ page, context }) => {
    const { calls } = await installFake(context, { rpcHandlers: { return_rentals: () => 1 } });
    await open(page, 'uebersicht');
    await page.click('#scanFab');
    await page.check('#serial');
    await page.fill('input[name="code"]', 'ITEM:T-CAM');
    await page.press('input[name="code"]', 'Enter');
    await page.getByRole('button', { name: 'Rückgabe bestätigen' }).click();
    await expect.poll(() => calls.rpc.some((c) => c.name === 'return_rentals')).toBe(true);
    await expect(page.getByRole('heading', { name: /Code scannen/ })).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Auswertung und Verlauf', () => {
  test('Auswertungsseite zeigt Kennzahlen und Rangliste', async ({ page, context }) => {
    const data = makeData();
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
    data.rentals = [
      { id: 'a', item_id: 'T-CAM', start_at: day(10), end_at: day(7), returned_at: day(7), status: 'returned', damage_report: 'Linse' },
      { id: 'b', item_id: 'T-DRILL', start_at: day(5), end_at: day(4), returned_at: day(4), status: 'returned', damage_report: null },
    ];
    await installFake(context, { data });
    await open(page, 'statistik');
    await expect(page.getByRole('heading', { name: 'Auswertung' })).toBeVisible();
    await expect(page.getByText('Meistgenutzt')).toBeVisible();
    await expect(page.getByText('Kamera').first()).toBeVisible();
    await expect(page.getByText('Oft defekt zurückgekommen')).toBeVisible();
  });
  test('Verlauf eines Artikels', async ({ page, context }) => {
    const data = makeData();
    data.activity_log = [{ id: 'l1', action: 'AUSLEIHE', item_id: 'T-DRILL', item_name: 'Bohrmaschine', details: { project: 'Sommerlager', borrower: 'Ada' }, created_at: new Date().toISOString() }];
    await installFake(context, { data });
    await open(page, 'katalog');
    await page.click('[data-room="Technik"]');
    await page.click('[data-card="T-DRILL"] [data-act="more"]');
    await page.getByRole('button', { name: /Verlauf/ }).click();
    await expect(page.getByRole('dialog')).toContainText('AUSLEIHE');
    await expect(page.getByRole('dialog')).toContainText('Projekt: Sommerlager');
  });
});

test('Hinweis auf neue App-Version', async ({ page, context }) => {
  await installFake(context);
  await context.route('**/version.json*', (route) => route.fulfill({ json: { version: 'neuer-stand' } }));
  await open(page, 'uebersicht');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Neue Version verfügbar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt laden' })).toBeVisible();
});
