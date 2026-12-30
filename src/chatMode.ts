/**
 * Chat transport selection, in priority order:
 * 1. backend   - our Cloudflare Worker (VITE_AI_API_URL). Real live flow:
 *                server-side OpenAI tool calling, key never in browser.
 * 2. aiconnect - TensorPass AI Connect with a public site key
 *                (VITE_TENSORPASS_SITE_KEY): free answers, then AI Wallet.
 * 3. offline   - neither configured. The page says so honestly and the
 *                tool playground below still proves the grounding.
 */
export type ChatMode = 'backend' | 'aiconnect' | 'offline';

export interface ChatConfig {
  mode: ChatMode;
  apiUrl?: string;
  siteKey?: string;
}

export function resolveChatConfig(env: {
  VITE_AI_API_URL?: string;
  VITE_TENSORPASS_SITE_KEY?: string;
}): ChatConfig {
  const apiUrl = env.VITE_AI_API_URL?.trim().replace(/\/$/, '');
  if (apiUrl) return { mode: 'backend', apiUrl };
  const siteKey = env.VITE_TENSORPASS_SITE_KEY?.trim();
  if (siteKey) return { mode: 'aiconnect', siteKey };
  return { mode: 'offline' };
}
