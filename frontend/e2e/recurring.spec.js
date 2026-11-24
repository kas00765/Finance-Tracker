import { test, expect } from '@playwright/test';

async function setup(page, { stale = false } = {}) {
  let rules = [
    {
      id: 1,
      name: 'Rent',
      amount: '1200',
      currency: 'USD',
      type: 'expense',
      category_id: 1,
      category_name: 'Housing',
      note: 'Apartment',
      frequency: 'monthly',
      start_date: '2026-10-31',
      next_date: '2026-10-31',
      end_date: null,
      paused: false,
      version: 1,
    },
    {
      id: 2,
      name: 'Salary',
      amount: '4000',
      currency: 'USD',
      type: 'income',
      category_id: null,
      note: '',
      frequency: 'monthly',
      start_date: '2026-12-01',
      next_date: '2026-12-01',
      end_date: null,
      paused: false,
      version: 1,
    },
  ];
  const writes = [];
  await page.clock.install({ time: new Date('2026-11-23T08:00:00Z') });
  await page.addInitScript(() => {
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('theme', 'dark');
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname,
      method = request.method();
    const body = method === 'GET' ? null : request.postDataJSON();
    if (method !== 'GET') writes.push({ path, body, method });
    if (path === '/api/users/me')
      return route.fulfill({ json: { id: 1, email: 'test@example.com', home_currency: 'USD' } });
    if (path === '/api/categories') return route.fulfill({ json: [{ id: 1, name: 'Housing' }] });
    if (path === '/api/recurring' && method === 'GET') return route.fulfill({ json: rules });
    if (path === '/api/recurring' && method === 'POST') {
      rules.push({
        ...body,
        id: 3,
        category_id: body.categoryId,
        start_date: body.startDate,
        next_date: body.startDate,
        end_date: body.endDate,
        version: 1,
        paused: false,
      });
      return route.fulfill({ status: 201, json: { id: 3 } });
    }
    const id = Number(path.split('/')[3]),
      rule = rules.find((r) => r.id === id);
    if (stale) {
      stale = false;
      return route.fulfill({
        status: 409,
        json: { error: 'This schedule changed. Refresh and review it before trying again.' },
      });
    }
    if (method === 'DELETE') rules = rules.filter((r) => r.id !== id);
    else if (method === 'PUT') Object.assign(rule, body, { version: rule.version + 1 });
    else if (path.endsWith('/pause')) {
      rule.paused = body.paused;
      rule.version++;
    } else if (path.endsWith('/record') || path.endsWith('/skip')) {
      rule.next_date = '2026-11-30';
      rule.version++;
    }
    return route.fulfill({ json: { updated: true } });
  });
  await page.goto('/recurring');
  await expect(
    page.getByRole('heading', { name: 'Recurring transactions', exact: true }),
  ).toBeVisible();
  return writes;
}

test('recurring schedule creation and edits preserve explicit currency and cadence', async ({
  page,
}) => {
  const writes = await setup(page);
  await page.getByRole('button', { name: 'Add schedule', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Gym');
  await dialog.getByLabel('Amount', { exact: true }).fill('29.95');
  await dialog.getByRole('combobox', { name: 'Currency' }).selectOption('EUR');
  await dialog.getByRole('combobox', { name: 'Repeat' }).selectOption('weekly');
  await dialog.getByLabel('First date').fill('2026-11-23');
  await dialog.getByRole('button', { name: 'Save schedule' }).click();
  const gym = page.getByRole('article', { name: 'Gym', exact: true });
  await expect(gym).toContainText('EUR');
  expect(writes[0].body.frequency).toBe('weekly');
  expect(writes[0].body.startDate).toBe('2026-11-23');
  await gym.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog.getByRole('combobox', { name: 'Repeat' })).toHaveCount(0);
  await dialog.getByRole('spinbutton', { name: 'Amount' }).fill('30.50');
  await dialog.getByRole('button', { name: 'Save schedule' }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes[1].body).toMatchObject({ amount: '30.50', currency: 'EUR', version: 1 });
  expect(writes[1].body).not.toHaveProperty('startDate');
});

test('due records require confirmation, future dates are disabled, and pause/resume/delete work', async ({
  page,
}, testInfo) => {
  const writes = await setup(page);
  const rent = page.getByRole('article', { name: 'Rent', exact: true });
  await expect(
    page
      .getByRole('article', { name: 'Salary', exact: true })
      .getByRole('button', { name: 'Record occurrence' }),
  ).toBeDisabled();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('recurring.png'), fullPage: true });
  await rent.getByRole('button', { name: 'Record occurrence' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(writes).toHaveLength(0);
  await rent.getByRole('button', { name: 'Record occurrence' }).click();
  await page.getByRole('button', { name: 'Record transaction', exact: true }).click();
  await expect(
    page.getByText('Transaction recorded. Find it in Overview under its scheduled date.'),
  ).toBeVisible();
  expect(writes[0].body).toMatchObject({ version: 1, today: '2026-11-23' });
  await rent.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Pause schedule', exact: true }).click();
  await expect(rent.getByRole('button', { name: 'Record occurrence' })).toHaveCount(0);
  await rent.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: 'Resume schedule', exact: true }).click();
  await rent.getByRole('button', { name: 'Skip next', exact: true }).click();
  await page.getByRole('button', { name: 'Skip occurrence', exact: true }).click();
  await expect(page.getByText('Occurrence skipped. No transaction was created.')).toBeVisible();
  await rent.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Previously recorded transactions stay');
  await page.getByRole('button', { name: 'Delete schedule', exact: true }).click();
  await expect(rent).toHaveCount(0);
  expect(writes.filter((w) => w.path.endsWith('/record'))).toHaveLength(1);
});

test('stale actions refresh the schedule and show an actionable error', async ({ page }) => {
  const writes = await setup(page, { stale: true });
  await page
    .getByRole('article', { name: 'Rent', exact: true })
    .getByRole('button', { name: 'Record occurrence' })
    .click();
  await page.getByRole('button', { name: 'Record transaction', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('alert')).toContainText('This schedule changed');
  await expect(page.getByRole('button', { name: 'Refresh schedules' })).toBeEnabled();
  expect(writes).toHaveLength(1);
});
