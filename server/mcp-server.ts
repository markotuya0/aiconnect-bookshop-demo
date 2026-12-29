/**
 * The same four catalogue tools over MCP (stdio), for customers who prefer
 * a server endpoint over the client-side ToolSource. Run locally with:
 *
 *   npm run mcp
 *
 * In production this would sit behind the customer's API (for example
 * /api/mcp on their own domain) and read live stock from Shopify,
 * WooCommerce or their custom backend. The static GitHub Pages demo uses
 * the client-side ToolSource instead, so it needs no backend.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { callCatalogueTool } from '../src/tools';

const server = new McpServer({
  name: 'lekki-bookshop-catalogue',
  version: '0.1.0',
});

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });

server.registerTool(
  'search_catalogue',
  {
    title: 'Search the catalogue',
    description:
      'Search books and lessons by keyword, kind, level and maximum price in naira.',
    inputSchema: {
      query: z.string().optional(),
      kind: z.enum(['book', 'lesson']).optional(),
      level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
      maxPriceNgn: z.number().optional(),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => text(callCatalogueTool('search_catalogue', args)),
);

server.registerTool(
  'check_stock_and_price',
  {
    title: 'Check stock and price',
    description: 'Check stock or seats left and price for one item by SKU or title.',
    inputSchema: { skuOrTitle: z.string() },
    annotations: { readOnlyHint: true },
  },
  async (args) => text(callCatalogueTool('check_stock_and_price', args)),
);

server.registerTool(
  'opening_hours',
  {
    title: 'Opening hours and location',
    description: 'Shop address, phone number and opening hours.',
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  async () => text(callCatalogueTool('opening_hours', {})),
);

server.registerTool(
  'check_lesson_availability',
  {
    title: 'Check lesson availability',
    description:
      'Check seats and total price for a lesson. Read-only, never books or charges.',
    inputSchema: {
      sku: z.string(),
      seats: z.number().optional(),
      preferredDay: z.string().optional(),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => text(callCatalogueTool('check_lesson_availability', args)),
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('lekki-bookshop-catalogue MCP server running on stdio');
