// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportTarget } from './download';

describe('report target (U47)', () => {
  const html = '<!doctype html><html><head><title>R</title></head><body><h1>Report body</h1></body></html>';
  const setCoarse = (coarse: boolean) => {
    window.matchMedia = ((q: string) => ({ matches: coarse && q === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  };
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelector('iframe[data-testid="report-frame"]')?.remove();
  });

  it('on a touch device the report opens in a tab with a print button', () => {
    setCoarse(true);
    const tab = document.implementation.createHTMLDocument('');
    const fake = { document: tab, print: vi.fn(), focus: vi.fn(), close: vi.fn(), closed: false } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(fake);
    const target = reportTarget('Print / Save as PDF', 'Preparing');
    expect(open).toHaveBeenCalledWith('', '_blank');
    target.show(html);
    expect(tab.body.innerHTML).toContain('Report body');
    const button = tab.querySelector('button[data-testid="report-print"]');
    expect(button?.textContent).toBe('Print / Save as PDF');
    expect(document.querySelector('iframe[data-testid="report-frame"]')).toBeNull();
  });

  it('a blocked tab falls back to the frame', () => {
    setCoarse(true);
    vi.spyOn(window, 'open').mockReturnValue(null);
    reportTarget('Print', 'Preparing').show(html);
    expect(document.querySelector('iframe[data-testid="report-frame"]')).not.toBeNull();
  });

  it('with a mouse the frame is used', () => {
    setCoarse(false);
    const open = vi.spyOn(window, 'open');
    reportTarget('Print', 'Preparing').show(html);
    expect(open).not.toHaveBeenCalled();
    expect(document.querySelector('iframe[data-testid="report-frame"]')).not.toBeNull();
  });

  it('the tab says the report is being prepared until it is written', () => {
    setCoarse(true);
    const tab = document.implementation.createHTMLDocument('');
    vi.spyOn(window, 'open').mockReturnValue({ document: tab, print: vi.fn(), focus: vi.fn(), close: vi.fn(), closed: false } as unknown as Window);
    reportTarget('Print', 'Preparing the report…');
    expect(tab.body.textContent).toContain('Preparing the report…');
  });

  it('a failed report closes its tab', () => {
    setCoarse(true);
    const close = vi.fn();
    vi.spyOn(window, 'open').mockReturnValue({ document: document.implementation.createHTMLDocument(''), print: vi.fn(), focus: vi.fn(), close, closed: false } as unknown as Window);
    reportTarget('Print', 'Preparing').fail();
    expect(close).toHaveBeenCalled();
  });

  it('a tab the user closed meanwhile: the report prints from the frame', () => {
    setCoarse(true);
    vi.spyOn(window, 'open').mockReturnValue({ document: document.implementation.createHTMLDocument(''), print: vi.fn(), focus: vi.fn(), close: vi.fn(), closed: true } as unknown as Window);
    reportTarget('Print', 'Preparing').show(html);
    expect(document.querySelector('iframe[data-testid="report-frame"]')).not.toBeNull();
  });
});
