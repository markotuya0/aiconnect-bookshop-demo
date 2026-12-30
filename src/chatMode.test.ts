import { describe, expect, it } from 'vitest';
import { resolveChatConfig } from './chatMode';

describe('resolveChatConfig', () => {
  it('prefers the backend API when configured', () => {
    expect(
      resolveChatConfig({ VITE_AI_API_URL: 'https://chat.example.workers.dev/', VITE_TENSORPASS_SITE_KEY: 'tpk_x' }),
    ).toEqual({ mode: 'backend', apiUrl: 'https://chat.example.workers.dev' });
  });

  it('falls back to AI Connect with a site key', () => {
    expect(resolveChatConfig({ VITE_TENSORPASS_SITE_KEY: 'tpk_x' })).toEqual({
      mode: 'aiconnect',
      siteKey: 'tpk_x',
    });
  });

  it('is honestly offline with neither, ignoring blanks', () => {
    expect(resolveChatConfig({})).toEqual({ mode: 'offline' });
    expect(resolveChatConfig({ VITE_AI_API_URL: '  ', VITE_TENSORPASS_SITE_KEY: '' })).toEqual({
      mode: 'offline',
    });
  });
});
