import { describe, expect, it } from 'vitest';
import {
  callCatalogueTool,
  catalogueToolSource,
  checkLessonAvailability,
  findItem,
  searchCatalogue,
} from './tools';

describe('searchCatalogue', () => {
  it('finds beginner NGX lessons by keyword', () => {
    const results = searchCatalogue({ query: 'ngx beginner', kind: 'lesson' });
    expect(results.map((r) => r.sku)).toContain('LS-101');
    expect(results.every((r) => r.kind === 'lesson')).toBe(true);
  });

  it('respects a price ceiling', () => {
    const results = searchCatalogue({ maxPriceNgn: 10000 });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.priceNgn <= 10000)).toBe(true);
  });

  it('returns nothing for nonsense instead of inventing items', () => {
    expect(searchCatalogue({ query: 'cryptocurrency mining rigs' })).toEqual([]);
    expect(callCatalogueTool('search_catalogue', { query: 'zzzz' })).toMatch(/do not invent/i);
  });
});

describe('stock and price', () => {
  it('finds items by SKU and by partial title', () => {
    expect(findItem('BK-003')?.title).toBe('The Psychology of Money');
    expect(findItem('psychology')?.sku).toBe('BK-003');
  });

  it('reports out of stock honestly', () => {
    expect(callCatalogueTool('check_stock_and_price', { skuOrTitle: 'BK-004' })).toMatch(/out of stock/i);
  });

  it('refuses to guess for unknown items', () => {
    expect(callCatalogueTool('check_stock_and_price', { skuOrTitle: 'nope' })).toMatch(/do not guess/i);
  });
});

describe('lesson availability', () => {
  it('quotes seats and total without booking', () => {
    const text = checkLessonAvailability({ sku: 'LS-101', seats: 2, preferredDay: 'Saturday' });
    expect(text).toMatch(/NGN 20,000/);
    expect(text).toMatch(/nothing is booked or charged/i);
  });

  it('blocks requests beyond seats left', () => {
    expect(checkLessonAvailability({ sku: 'LS-201', seats: 9 })).toMatch(/only 4 seats/i);
  });

  it('redirects book SKUs to stock instead of seats', () => {
    expect(checkLessonAvailability({ sku: 'BK-001' })).toMatch(/is a book, not a lesson/i);
  });
});

describe('tool source', () => {
  it('lists four read-only tools and dispatches calls', async () => {
    const tools = await catalogueToolSource.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      'search_catalogue',
      'check_stock_and_price',
      'opening_hours',
      'check_lesson_availability',
    ]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    const hours = await catalogueToolSource.callTool('opening_hours', {});
    expect(String(hours)).toMatch(/Lekki/);
  });

  it('answers unknown tools with the available list', () => {
    expect(callCatalogueTool('refund_order', {})).toMatch(/unknown tool/i);
  });
});
