import type { ToolDefinition, ToolSource } from '@tensorpass/aiconnect';
import { CATALOGUE, SHOP, formatNgn, type Item } from './catalogue';

/**
 * The site tools the visitor's model can call. Pure functions over the
 * catalogue, so they are unit-testable and reusable from the MCP server in
 * server/mcp-server.ts. All tools are read-only: a lesson request checks
 * availability and never books or charges anything.
 */

export interface SearchArgs {
  query?: string;
  kind?: 'book' | 'lesson';
  level?: string;
  maxPriceNgn?: number;
}

export function searchCatalogue(args: SearchArgs): Item[] {
  const q = (args.query ?? '').trim().toLowerCase();
  return CATALOGUE.filter((item) => {
    if (args.kind && item.kind !== args.kind) return false;
    if (args.level && item.level !== args.level && item.level !== 'all') return false;
    if (args.maxPriceNgn !== undefined && item.priceNgn > args.maxPriceNgn) return false;
    if (!q) return true;
    const haystack = [item.title, item.author ?? '', item.blurb, ...item.tags]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
}

export function findItem(skuOrTitle: string): Item | undefined {
  const needle = skuOrTitle.trim().toLowerCase();
  return (
    CATALOGUE.find((item) => item.sku.toLowerCase() === needle) ??
    CATALOGUE.find((item) => item.title.toLowerCase() === needle) ??
    CATALOGUE.find((item) => item.title.toLowerCase().includes(needle))
  );
}

export function describeItem(item: Item): string {
  const stock =
    item.kind === 'lesson'
      ? `${item.stock} seats left`
      : item.stock > 0
        ? `${item.stock} in stock`
        : 'out of stock';
  return `${item.title} (${item.sku}, ${item.kind}, ${item.level}) - ${formatNgn(item.priceNgn)}, ${stock}. ${item.blurb}`;
}

export function openingHours(): string {
  const lines = SHOP.hours.map((h) => `${h.days}: ${h.open} to ${h.close}`);
  return `${SHOP.name}, ${SHOP.address}. Phone ${SHOP.phone}.\n${lines.join('\n')}`;
}

export interface LessonRequestArgs {
  sku: string;
  seats?: number;
  preferredDay?: string;
}

export function checkLessonAvailability(args: LessonRequestArgs): string {
  const item = findItem(args.sku);
  if (!item) return `No catalogue item matches "${args.sku}". Ask the visitor to pick a lesson from search_catalogue first.`;
  if (item.kind !== 'lesson') return `${item.title} is a book, not a lesson. It costs ${formatNgn(item.priceNgn)} and ${item.stock > 0 ? `${item.stock} are in stock` : 'it is out of stock'}.`;
  const seats = Math.max(1, Math.min(10, Math.floor(args.seats ?? 1)));
  if (item.stock < seats) {
    return `${item.title} has only ${item.stock} seats left, so ${seats} seats cannot be held. Suggest fewer seats or another lesson.`;
  }
  const day = args.preferredDay ? ` Preferred day noted: ${args.preferredDay}.` : '';
  return `${item.title} has ${item.stock} seats left at ${formatNgn(item.priceNgn)} per seat, so ${seats} seat(s) would be ${formatNgn(item.priceNgn * seats)}.${day} This tool only checks availability. Nothing is booked or charged. Tell the visitor the shop confirms by phone on ${SHOP.phone} before any payment.`;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'search_catalogue',
    title: 'Search the catalogue',
    description:
      'Search books and lessons by keyword, kind, level and maximum price in naira. Use before recommending anything, and only recommend items this returns.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords, for example "ngx beginner" or "value investing"' },
        kind: { type: 'string', enum: ['book', 'lesson'] },
        level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
        maxPriceNgn: { type: 'number', description: 'Maximum price in Nigerian naira' },
      },
    },
  },
  {
    name: 'check_stock_and_price',
    title: 'Check stock and price',
    description: 'Check live stock (or seats left for a lesson) and price for one item by SKU or title.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        skuOrTitle: { type: 'string', description: 'SKU such as BK-003 or part of the title' },
      },
      required: ['skuOrTitle'],
    },
  },
  {
    name: 'opening_hours',
    title: 'Opening hours and location',
    description: 'Shop address, phone number and opening hours.',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'check_lesson_availability',
    title: 'Check lesson availability',
    description:
      'Check seats and total price for a lesson. Read-only: it never books or charges. The shop confirms by phone.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        sku: { type: 'string', description: 'Lesson SKU, for example LS-101' },
        seats: { type: 'number', description: 'Number of seats, 1 to 10' },
        preferredDay: { type: 'string', description: 'Preferred day, free text' },
      },
      required: ['sku'],
    },
  },
];

export function callCatalogueTool(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case 'search_catalogue': {
      const results = searchCatalogue({
        query: typeof args.query === 'string' ? args.query : undefined,
        kind: args.kind === 'book' || args.kind === 'lesson' ? args.kind : undefined,
        level: typeof args.level === 'string' ? args.level : undefined,
        maxPriceNgn: typeof args.maxPriceNgn === 'number' ? args.maxPriceNgn : undefined,
      });
      if (results.length === 0) {
        return 'No books or lessons match. Suggest broadening the search or a beginner title, and do not invent items.';
      }
      return results.map(describeItem).join('\n');
    }
    case 'check_stock_and_price': {
      const item = findItem(String(args.skuOrTitle ?? ''));
      return item
        ? describeItem(item)
        : `No catalogue item matches "${String(args.skuOrTitle ?? '')}". Do not guess a price or stock level.`;
    }
    case 'opening_hours':
      return openingHours();
    case 'check_lesson_availability':
      return checkLessonAvailability({
        sku: String(args.sku ?? ''),
        seats: typeof args.seats === 'number' ? args.seats : undefined,
        preferredDay: typeof args.preferredDay === 'string' ? args.preferredDay : undefined,
      });
    default:
      return `Unknown tool "${name}". Available tools: ${TOOL_DEFINITIONS.map((t) => t.name).join(', ')}.`;
  }
}

/**
 * Client-side ToolSource for the AI Connect React modules. The visitor's
 * model calls these in the browser; no backend is needed for read-only
 * catalogue tools. server/mcp-server.ts exposes the same tools over MCP
 * for customers who prefer a server endpoint.
 */
export const catalogueToolSource: ToolSource = {
  async listTools() {
    return TOOL_DEFINITIONS;
  },
  async callTool(name, args) {
    return callCatalogueTool(name, args);
  },
};

export const SYSTEM_PROMPT = [
  `You are the assistant for ${SHOP.name}, a Lagos bookshop that runs beginner investing lessons.`,
  'Answer only from the tools: search the catalogue before recommending, and check stock and price before quoting either.',
  'Never invent a book, lesson, price, stock level or opening time. If a tool returns nothing, say so plainly.',
  'Prices are in Nigerian naira. Lessons are education only, never personal investment advice or a buy or sell recommendation.',
  'A lesson availability check books nothing and charges nothing. The shop confirms by phone before any payment.',
  'Keep answers short and concrete, with title, price and stock or seats for each recommendation.',
].join(' ');
