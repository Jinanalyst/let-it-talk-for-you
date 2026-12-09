// Shared settings for every extension context (service worker, pages, content script).
// The API is a public Supabase Edge Function: no API keys live in the extension.
self.LETT_CONFIG = Object.freeze({
  // Dashboard name: draft-reply. The URL slug was auto-assigned at creation and can't be renamed.
  API_BASE: 'https://lmvqrjmcefxddonahnar.supabase.co/functions/v1/hyper-service',
  TONES: ['Match my samples', 'Friendly', 'Professional', 'Short & direct'],
  DEFAULTS: { tone: 'Match my samples', samples: ['', '', ''], name: '' },
  MAX_RECORD_MS: 30000,   // auto-stop push-to-talk after 30 s
  HOLD_MS: 300,           // press longer than this = talk; shorter = open the text box
  THREAD_MESSAGES: 5,     // how many recent messages to send as context
});
