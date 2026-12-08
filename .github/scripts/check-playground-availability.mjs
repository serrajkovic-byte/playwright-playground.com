import console from 'node:console';
import process from 'node:process';
import { URL } from 'node:url';

const baseUrl = process.env.BASE_URL || 'https://playwright-playground.com/';

try {
  const url = new URL('/api/shop/products', baseUrl);
  const response = await globalThis.fetch(url, {
    redirect: 'manual',
    signal: globalThis.AbortSignal.timeout(10_000),
  });
  await response.body?.cancel();

  if (response.status !== 200) {
    const retryAfter = response.headers.get('retry-after');
    const retryInfo = retryAfter ? ` Retry-After: ${retryAfter}.` : '';
    throw new Error(`Products availability check returned HTTP ${response.status}.${retryInfo}`);
  }

  console.log('Products availability check passed.');
} catch (error) {
  console.error('Products availability check failed:', error);
  process.exitCode = 1;
}
