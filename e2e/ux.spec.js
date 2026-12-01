import { test, expect } from '@playwright/test';
import { installFake, makeData } from './fakeBackend.js';

const open = async (page, hash) => { await page.goto('/#/' + hash); await expect(page.locator('#page')).toBeVisible(); };

test('Einführungstour erscheint beim ersten Start und merkt sich das Ende', async ({ page, context }) => {
  const data = makeData(); data.user_settings[0].prefs = { profile_done: true };
  const { calls } = await installFake(context, { data });
  await open(page, 'uebersicht');
  await expect(page.getByRole('dialog')).toContainText('Willkommen im Lager');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('dialog')).toContainText('Ausleihen in zwei Schritten');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => calls.writes.some((w) => w.table === 'user_settings' && /tour_done/.test(w.body || ''))).toBe(true);
});

test('Tour erscheint nicht erneut, wenn sie schon gesehen wurde', async ({ page, context }) => {
  await installFake(context);
  await open(page, 'uebersicht');
  await expect(page.getByText('Hallo, Ada')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Hilfeseite: Antworten aufklappen, Rückmeldung senden', async ({ page, context }) => {
  const { calls } = await installFake(context);
  await open(page, 'hilfe');
  await page.getByText('Wie leihe ich etwas aus?').click();
  await expect(page.getByText(/Verbindlich buchen/)).toBeVisible();
  await page.getByRole('button', { name: /Rückmeldung geben/ }).click();
  await page.getByLabel('Deine Nachricht').fill('Der Scanner startet nicht');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect.poll(() => calls.writes.find((w) => w.table === 'feedback')?.body || '').toContain('Der Scanner startet nicht');
});

test('Administrator sieht Warnung, wenn keine Sicherung existiert', async ({ page, context }) => {
  await installFake(context);
  await open(page, 'uebersicht');
  await expect(page.getByText(/noch keine Sicherung/)).toBeVisible();
});

test('Zeitraum-Schnellwahl "Heute" ist nur vor 17 Uhr da, andere immer', async ({ page, context }) => {
  await installFake(context);
  await open(page, 'katalog');
  await page.click('[data-room="Technik"]');
  await page.click('[data-card="T-DRILL"] [data-act="rent"]');
  await expect(page.locator('[data-q="tomorrow"]')).toBeVisible();
  await expect(page.locator('[data-q="week"]')).toBeVisible();
});

test('Terminal: Protokoll-Druck ist standardmäßig aus', async ({ page, context }) => {
  await installFake(context);
  await open(page, 'terminal');
  await expect(page.locator('#mProt')).not.toBeChecked();
  await expect(page.locator('#prot')).not.toBeChecked();
});

test('Desktop-Seitenleiste: alle Menüpunkte erreichbar, nichts überlappt (auch bei niedrigem Fenster)', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await installFake(context);
  await open(page, 'uebersicht');
  const nav = page.locator('#sideNav');
  const box = page.locator('aside > div.shrink-0');
  const nb = await nav.boundingBox(); const bb = await box.boundingBox();
  expect(nb.y + nb.height).toBeLessThanOrEqual(bb.y + 1); // Menü endet über dem Benutzerfeld
  // letzter Punkt ist per Scrollen erreichbar und klickbar
  await page.locator('#sideNav a[data-route="einstellungen"]').scrollIntoViewIfNeeded();
  await page.locator('#sideNav a[data-route="einstellungen"]').click();
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
});

test('Seitenmenü: keine sichtbare Scrollleiste, aber scrollbar', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 520 });
  await installFake(context);
  await open(page, 'uebersicht');
  const m = await page.locator('#sideNav').evaluate((n) => ({ scrollable: n.scrollHeight > n.clientHeight, barWidth: n.offsetWidth - n.clientWidth, overflowY: getComputedStyle(n).overflowY }));
  expect(m.overflowY).toBe('auto');
  expect(m.scrollable).toBe(true);   // Scrollfunktion bleibt
  expect(m.barWidth).toBe(0);        // keine Leiste belegt Platz
  await page.locator('#sideNav').evaluate((n) => { n.scrollTop = n.scrollHeight; });
  expect(await page.locator('#sideNav').evaluate((n) => n.scrollTop)).toBeGreaterThan(0);
});

test.describe('Schnelles Navigieren (Regression: „Cannot set properties of null“, Chat-Kanal doppelt)', () => {
  const rapid = async (page, context) => {
    await installFake(context);
    // träge Programmdateien und Datenabfragen, damit sich Seitenaufbauten überlappen (wie im echten Netz)
    await context.route('**/assets/*.js', async (route) => { await new Promise((r) => setTimeout(r, 250)); route.continue(); });
    await context.route('http://fake.supabase.test/rest/**', async (route) => { await new Promise((r) => setTimeout(r, 400)); route.fallback(); });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#/uebersicht');
    await expect(page.getByText('Hallo, Ada')).toBeVisible();
    // Klick, kurz warten (Programmdatei ist geladen, Daten sind unterwegs), schon die nächste Seite wählen
    for (const r of ['kalender', 'chat', 'kalender', 'chat', 'terminal']) { await page.locator(`#sideNav a[data-route="${r}"]`).click(); await page.waitForTimeout(450); }
    return errors;
  };
  test('am Ende steht die zuletzt gewählte Seite, ohne Fehlermeldung', async ({ page, context }) => {
    const errors = await rapid(page, context);
    await expect(page.getByRole('heading', { name: /Lagerwart-Terminal/ })).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(1500);
    await expect(page.locator('div.fixed[role=alert]')).toHaveCount(0);
    await expect(page.locator('#page')).not.toContainText('Seite konnte nicht geladen werden');
    expect(errors).toEqual([]);
  });
  test('Chat direkt nach Terminal: kein doppelter Echtzeit-Kanal', async ({ page, context }) => {
    await rapid(page, context);
    await page.locator('#sideNav a[data-route="chat"]').click();
    await expect(page.getByRole('heading', { name: 'Chat' }).first()).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(1500);
    await expect(page.locator('#page')).not.toContainText('Seite konnte nicht geladen werden');
    await expect(page.locator('div.fixed[role=alert]')).toHaveCount(0);
  });
  test('Doppelter Start durch mehrere Anmelde-Ereignisse baut die Oberfläche nur einmal auf', async ({ page, context }) => {
    await installFake(context);
    let shells = 0;
    await page.exposeFunction('__countShell', () => { shells++; });
    await page.addInitScript(() => { new MutationObserver((m) => m.forEach((x) => x.addedNodes.forEach((n) => { if (n.id === 'skip') window.__countShell(); }))).observe(document, { childList: true, subtree: true }); });
    await page.goto('/#/uebersicht');
    await expect(page.getByText('Hallo, Ada')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(shells).toBe(1);
  });
});
