import { AiChatInline } from '@tensorpass/aiconnect-react';
import { SYSTEM_PROMPT, catalogueToolSource } from './tools';

const SUGGESTIONS = [
  'I am new to investing. What should I read first under NGN 15,000?',
  'Do you have a beginner lesson on Nigerian stocks?',
  'Is The Psychology of Money in stock, and how much is it?',
  'When are you open on Saturday?',
];

const TOOL_LABELS: Record<string, string> = {
  search_catalogue: 'Searching the catalogue',
  check_stock_and_price: 'Checking stock and price',
  opening_hours: 'Checking opening hours',
  check_lesson_availability: 'Checking lesson seats',
};

export default function ChatPanel() {
  return (
    <AiChatInline
      system={SYSTEM_PROMPT}
      tools={catalogueToolSource}
      title="Bookshop assistant"
      intro="I search the real catalogue before I recommend anything."
      placeholder="Ask about a book, a lesson, price or seats"
      suggestions={SUGGESTIONS}
      toolLabels={TOOL_LABELS}
    />
  );
}
