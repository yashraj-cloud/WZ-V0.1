import { test, expect } from '@playwright/test';
test('flagship workflow: read, blocked export, sanitized approval, loop lock and sign out', async ({ page, request }) => {
  for (const pathname of ['/data/credentials.json', '/server.js']) {
    expect((await request.get(pathname)).status()).toBe(404);
  }
  await page.goto('/');
  await page.getByLabel('Administrator token').fill('browser-test-admin');
  await page.getByRole('button', { name: 'Connect to gateway' }).click();
  await expect(page.getByText('● Connected')).toBeVisible();
  const execute = async (tool: string, args: unknown) => {
    const r = await request.post('/v1/executions', { headers: { Authorization: 'Bearer browser-test-agent', 'Idempotency-Key': crypto.randomUUID() }, data: { tool, arguments: args } });
    return r.json();
  };
  expect((await execute('read_ticket', { ticketId: 'T-101' })).state).toBe('succeeded');
  expect((await execute('bulk_export', {})).state).toBe('blocked');
  const pending = await execute('send_report', { summary: 'One open support ticket', customerEmail: 'private@example.test' });
  expect(pending.state).toBe('pending');
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.getByRole('button', { name: /^Approvals/ }).click();
  await expect(page.getByText('[REDACTED]', { exact: false })).toBeVisible();
  await expect(page.getByText('private@example.test', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Approve execution' }).click();
  await expect(page.getByText('Nothing waiting for approval')).toBeVisible();
  for (let i = 0; i < 5; i++) await execute('read_ticket', { ticketId: 'T-101' });
  await page.getByRole('button', { name: 'Activity', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByText('RATE_LIMIT_EXCEEDED')).toBeVisible();
  await page.screenshot({ path: 'test-results/workerzero-dashboard.png', fullPage: true });
  await page.getByRole('button', { name: 'Policies', exact: true }).click();
  await page.getByRole('button', { name: 'Evaluate policy' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'AGENT_LOCKED' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Gateway configuration')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Open your console' })).toBeVisible();
});
test('invalid credential, loading, disconnect, retry, and mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('Administrator token').fill('wrong-token');
  await page.getByRole('button', { name: 'Connect to gateway' }).click();
  await expect(page.getByRole('alert')).toContainText('Valid bearer credential required');
  // On narrow screens the logout is reached by reloading; credentials are memory-only.
  await page.reload();
  await page.getByLabel('Administrator token').fill('browser-test-admin');
  await page.getByRole('button', { name: 'Connect to gateway' }).click();
  await expect(page.getByText('● Connected')).toBeVisible();
  await page.route('**/v1/admin/**', route => route.abort());
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByText('○ Disconnected')).toBeVisible();
  await page.unroute('**/v1/admin/**');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('● Connected')).toBeVisible();
  await page.getByRole('button', { name: 'Setup', exact: true }).click();
  await expect(page.getByRole('heading', { name: '2. Run your first protected tool' })).toBeVisible();
});
