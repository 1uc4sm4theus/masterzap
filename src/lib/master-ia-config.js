export const MASTER_IA_CONFIG = Object.freeze({
  baseUrl: '/api/master-ia',
  model: 'gpt-oss:20b',
  stream: true,
  requestTimeoutMs: 30000,
  maxEvidence: 16,
  maxContextChars: 24000,
  maxDeepSearchConversations: 2,
});

export function chatCompletionsUrl(baseUrl = MASTER_IA_CONFIG.baseUrl) {
  return `${baseUrl.replace(/\/+$/, '')}/v1/chat/completions`;
}
