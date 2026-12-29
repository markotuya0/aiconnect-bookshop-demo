/**
 * Fictional customer data for the demo: "Lekki Bookshop and Market School",
 * a Lagos bookshop that also runs beginner investing lessons. Prices and
 * stock are invented for demonstration. In a real delivery this module is
 * replaced by the customer's catalogue API (Shopify, WooCommerce or custom)
 * and the tool layer below stays the same.
 */

export interface Item {
  sku: string;
  title: string;
  kind: 'book' | 'lesson';
  author?: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  priceNgn: number;
  stock: number;
  tags: string[];
  blurb: string;
}

export const SHOP = {
  name: 'Lekki Bookshop and Market School',
  address: '14 Admiralty Way, Lekki Phase 1, Lagos (fictional demo address)',
  phone: '+234 800 000 0000',
  hours: [
    { days: 'Monday to Friday', open: '09:00', close: '19:00' },
    { days: 'Saturday', open: '10:00', close: '18:00' },
    { days: 'Sunday', open: '12:00', close: '17:00' },
  ],
  lessonsNote:
    'Lessons run in the back room and on Zoom. A lesson request through the assistant only checks availability; the shop confirms by phone before any payment.',
} as const;

export const CATALOGUE: Item[] = [
  {
    sku: 'BK-001',
    title: 'The Intelligent Investor',
    kind: 'book',
    author: 'Benjamin Graham',
    level: 'intermediate',
    priceNgn: 18500,
    stock: 7,
    tags: ['value investing', 'stocks', 'classic'],
    blurb: 'The classic value investing text. Dense, best after a beginner title.',
  },
  {
    sku: 'BK-002',
    title: 'A Random Walk Down Wall Street',
    kind: 'book',
    author: 'Burton Malkiel',
    level: 'beginner',
    priceNgn: 16000,
    stock: 12,
    tags: ['index funds', 'stocks', 'beginner'],
    blurb: 'Friendly case for low-cost index investing over stock picking.',
  },
  {
    sku: 'BK-003',
    title: 'The Psychology of Money',
    kind: 'book',
    author: 'Morgan Housel',
    level: 'beginner',
    priceNgn: 12500,
    stock: 20,
    tags: ['behaviour', 'money', 'beginner'],
    blurb: 'Short stories on how behaviour drives financial outcomes.',
  },
  {
    sku: 'BK-004',
    title: 'One Up On Wall Street',
    kind: 'book',
    author: 'Peter Lynch',
    level: 'intermediate',
    priceNgn: 15000,
    stock: 0,
    tags: ['stock picking', 'stocks'],
    blurb: 'Using everyday knowledge to spot investment ideas. Currently out of stock.',
  },
  {
    sku: 'BK-005',
    title: 'Rich Dad Poor Dad',
    kind: 'book',
    author: 'Robert Kiyosaki',
    level: 'beginner',
    priceNgn: 9000,
    stock: 15,
    tags: ['money', 'beginner', 'real estate'],
    blurb: 'Popular starting point on assets versus liabilities.',
  },
  {
    sku: 'BK-006',
    title: 'Security Analysis',
    kind: 'book',
    author: 'Benjamin Graham and David Dodd',
    level: 'advanced',
    priceNgn: 42000,
    stock: 3,
    tags: ['value investing', 'analysis', 'advanced'],
    blurb: 'The heavyweight reference behind value investing.',
  },
  {
    sku: 'LS-101',
    title: 'NGX Basics: your first Nigerian stock',
    kind: 'lesson',
    level: 'beginner',
    priceNgn: 10000,
    stock: 8,
    tags: ['ngx', 'nigeria', 'stocks', 'beginner'],
    blurb: 'Two-hour Saturday class: CSCS account, brokers, reading a quote, first buy.',
  },
  {
    sku: 'LS-102',
    title: 'Reading a Nigerian annual report',
    kind: 'lesson',
    level: 'intermediate',
    priceNgn: 15000,
    stock: 6,
    tags: ['ngx', 'analysis', 'annual report'],
    blurb: 'Work through a real NGX annual report line by line with an instructor.',
  },
  {
    sku: 'LS-103',
    title: 'Treasury bills and money market funds',
    kind: 'lesson',
    level: 'beginner',
    priceNgn: 8000,
    stock: 10,
    tags: ['treasury bills', 'money market', 'beginner', 'nigeria'],
    blurb: 'How Nigerian T-bills and money market funds work, with current-rate examples.',
  },
  {
    sku: 'LS-201',
    title: 'Valuation workshop: DCF on NGX names',
    kind: 'lesson',
    level: 'advanced',
    priceNgn: 30000,
    stock: 4,
    tags: ['valuation', 'dcf', 'ngx', 'advanced'],
    blurb: 'Full-day workshop building a discounted cash flow model in a spreadsheet.',
  },
];

export function formatNgn(amount: number): string {
  return `NGN ${amount.toLocaleString('en-NG')}`;
}
