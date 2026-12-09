import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { MaintenanceRequest } from '../src/features/requests/types';

if (!process.env.FF15_STATE)
  throw new Error(
    'Use npm run e2e: the isolated launcher supplies FF15_STATE.',
  );
export const state = JSON.parse(
  readFileSync(process.env.FF15_STATE, 'utf8'),
) as {
  web: string;
  api: string;
  inbox: string;
  adminEmail: string;
  password: string;
  control: string;
  controlToken: string;
};
export const photo = resolve('e2e/fixtures/repair.png');
export const screenshots = resolve('../docs/screenshots');
export const domain = '@demo.fixflow.invalid';
export const description =
  'Water is leaking from the bathroom sink pipe beneath the basin.';

export async function http(
  token: string,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  return fetch(state.api + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
export async function json<T>(
  token: string,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await http(token, path, method, body);
  expect(
    response.ok,
    `${method} ${path}: HTTP ${response.status}`,
  ).toBeTruthy();
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
export const record = (token: string, id: number) =>
  json<MaintenanceRequest>(token, `/api/maintenance-requests/${id}`);
export async function otp(email: string) {
  let code = '';
  await expect
    .poll(async () => {
      const result = await fetch(
        `${state.inbox}/api/v1/search?query=${encodeURIComponent('to:' + email)}`,
      );
      const data = (await result.json()) as { messages: { ID: string }[] };
      if (!data.messages?.length) return false;
      const message = (await (
        await fetch(`${state.inbox}/api/v1/message/${data.messages[0].ID}`)
      ).json()) as { Text: string };
      code = message.Text.match(/\b\d{6}\b/)?.[0] ?? '';
      return !!code;
    })
    .toBe(true);
  return code;
}
export async function verify(page: Page, email: string) {
  await page.goto(state.web + '/verify-email');
  await page.getByLabel('University or account email').fill(email);
  await page
    .getByLabel('Verification code', { exact: true })
    .fill(await otp(email));
  await page.getByRole('button', { name: /Verify email/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}
export async function login(page: Page, email: string, role: string) {
  await page.goto(state.web + '/login');
  await page.getByLabel('University or account email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(state.password);
  const response = page.waitForResponse(
    (r) =>
      r.url() === state.api + '/api/auth/login' &&
      r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  const data = (await (await response).json()) as { accessToken: string };
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
  return data.accessToken;
}
export async function register(
  page: Page,
  email: string,
  name = 'Demo Reporter',
) {
  await page.goto(state.web + '/register');
  await page.getByLabel('Full name', { exact: true }).fill(name);
  await page.getByLabel('University email address').fill(email);
  await page.getByLabel('Student / staff ID').fill(email.split('@')[0]);
  await page
    .getByLabel('Department', { exact: true })
    .fill('Campus Facilities');
  await page.getByLabel('Password', { exact: true }).fill(state.password);
  await page
    .getByLabel('Confirm password', { exact: true })
    .fill(state.password);
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/auth/register') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create Reporter Account' }).click();
  expect((await response).status()).toBe(202);
  await expect(page).toHaveURL(/\/verify-email$/);
}
export async function operation(
  page: Page,
  label: string,
  fields: Record<string, string> = {},
) {
  await page.getByRole('button', { name: label, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (const [name, value] of Object.entries(fields)) {
    const input = dialog.getByLabel(name, { exact: true });
    if ((await input.evaluate((el) => el.tagName)) === 'SELECT')
      await input.selectOption(value);
    else await input.fill(value);
  }
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await expect(dialog).toBeHidden();
}
export async function openRequest(
  page: Page,
  role: string,
  title: string,
  queue = 'assigned',
) {
  const listPath = role === 'technician' ? queue : 'requests';
  await page.locator(`a[href="/${role}/${listPath}"]`).first().click();
  await page.getByLabel('Search title or description').fill(title);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  if (role === 'reporter')
    await page.getByRole('link', { name: title, exact: true }).first().click();
  else
    await page
      .getByRole('row')
      .filter({ hasText: title })
      .getByRole('link', {
        name: role === 'admin' ? 'Review request' : 'Open task',
        exact: true,
      })
      .click();
  await expect(
    page.getByRole('heading', { name: title, exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Refresh details', exact: true })
    .click();
}
export async function screenshot(page: Page, name: string) {
  await page.waitForLoadState('networkidle');
  if (name === 'analytics')
    await page
      .getByRole('heading', { name: 'Activity by UTC date', exact: true })
      .scrollIntoViewIfNeeded();
  else {
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  }
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(screenshots, { recursive: true });
  // Only call on safe screens: no OTP/password fields or private work logs.
  await page.screenshot({
    path: resolve(screenshots, name + '.png'),
    fullPage: false,
  });
}

export async function assertFits(page: Page) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width + 1) return [];
    return [...document.querySelectorAll('main *')]
      .filter((e) => e.getBoundingClientRect().right > width + 1)
      .map((e) => ({
        element: e.tagName,
        id: e.id,
        className: String(e.className),
        right: Math.round(e.getBoundingClientRect().right),
        width,
      }))
      .slice(-12);
  });
  expect(overflow).toEqual([]);
}
