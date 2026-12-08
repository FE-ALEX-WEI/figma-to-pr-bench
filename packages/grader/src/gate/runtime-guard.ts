import type { Page } from 'playwright-core';

export interface RuntimeGuardHandle {
  blockedExternalRequests: string[];
  runtimeErrors: string[];
  detach: () => Promise<void>;
}

const FREEZE_ANIMATIONS_CSS = `
*, *::before, *::after {
  animation: none !important;
  transition: none !important;
  caret-color: transparent !important;
}
`;

export async function attachRuntimeGuard(page: Page): Promise<RuntimeGuardHandle> {
  await page.addInitScript('globalThis.__name = globalThis.__name || function(t) { return t; };');
  const blockedExternalRequests: string[] = [];
  const runtimeErrors: string[] = [];

  const onPageError = (err: Error) => {
    runtimeErrors.push(`pageerror: ${err.message}`);
  };
  const onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === 'error') {
      runtimeErrors.push(`console.error: ${msg.text()}`);
    }
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);

  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (
      url.startsWith('http://127.0.0.1') ||
      url.startsWith('http://localhost') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return route.continue();
    }
    blockedExternalRequests.push(url);
    return route.abort();
  });

  return {
    blockedExternalRequests,
    runtimeErrors,
    detach: async () => {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
      await page.unroute('**/*').catch(() => {});
    },
  };
}

export async function freezeAnimations(page: Page): Promise<void> {
  await page.addStyleTag({ content: FREEZE_ANIMATIONS_CSS });
}

export async function waitForSettled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        if (img.complete) {
          try {
            await img.decode();
          } catch {
            // Broken image is reported via console/network or D2/D3 diff rather than hanging.
          }
        }
      }),
    );
  });
}

export async function checkEmptyMount(
  page: Page,
  rootSelector = '#root, #app',
): Promise<{ ok: boolean; reason?: string }> {
  return page.evaluate((selector) => {
    const root = document.querySelector(selector);
    if (!root) {
      return { ok: false, reason: `Mount selector "${selector}" not found in DOM` };
    }
    const text = (root as HTMLElement).innerText?.trim() ?? '';
    if (text.length > 0) {
      return { ok: true };
    }
    const mediaEls = Array.from(root.querySelectorAll('svg, img, canvas, video'));
    const hasVisibleMedia = mediaEls.some((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (hasVisibleMedia) {
      return { ok: true };
    }
    return { ok: false, reason: `Root "${selector}" mounted empty (no visible text or media)` };
  }, rootSelector);
}
