// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MasterIAService } from '../../src/lib/master-ia.js';
import {
  createBatchedStreamWriter,
  createMasterIAMarkdown,
  getTimeGreeting,
  renderMarkdown,
} from '../../src/components/MasterIAPanel.js';

function createStore() {
  return {
    getConversations: () => [],
    getConversationIndex: vi.fn(async () => []),
    getMessagesForDates: vi.fn(async () => []),
  };
}

describe('Master IA structured evidence', () => {
  it('uses the local time to choose the welcome greeting', () => {
    expect(getTimeGreeting(new Date(2026, 11, 4, 8))).toBe('Bom dia');
    expect(getTimeGreeting(new Date(2026, 11, 4, 14))).toBe('Boa tarde');
    expect(getTimeGreeting(new Date(2026, 11, 4, 20))).toBe('Boa noite');
  });

  it('connects conversation coverage sources to citations without sending their URLs to synthesis', async () => {
    let requestBody;
    const fetcher = vi.fn(async (url, options) => {
      if (String(url).includes('search-index.json')) {
        return new Response(JSON.stringify([{
          id: 12,
          date: '2026-10-18',
          sender: 'Ana',
          content: 'reportagem explica grupo Aurora',
        }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      requestBody = JSON.parse(options.body);
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'O trecho aborda o grupo [E1] [J1].' } }],
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const service = new MasterIAService({
      store: {
        getMessages: vi.fn(async () => [{
          id: 12,
          date: '2026-10-18',
          time: '10:00:00',
          timestamp: '2026-10-18T10:00:00',
          sender: 'Ana',
          content: 'reportagem explica grupo Aurora',
          type: 'text',
        }]),
      },
      fetcher,
      config: {
        baseUrl: '/api/master-ia',
        model: 'test',
        stream: false,
        requestTimeoutMs: 1000,
        maxEvidence: 8,
        maxContextChars: 24000,
        maxDeepSearchConversations: 0,
      },
    });
    const result = await service.answer('O que a reportagem explica sobre grupo Aurora?', [{
      id: 'coverage-chat-unique',
      contact: 'Grupo Aurora',
      participants: ['Ana', 'DV'],
      group_sources: [{
        title: 'UOL — reportagem de 18/10/2026',
        url: 'https://noticias.uol.com.br/reportagem?utm_source=chatgpt.com',
      }, {
        title: 'Link inválido',
        url: 'javascript:alert(1)',
      }],
    }]);

    expect(result.sources[0].citationId).toBe('E1');
    expect(result.sources[0].coverageSources).toEqual([
      { id: 'J1', title: 'UOL — reportagem de 18/10/2026' },
    ]);
    expect(result.journalisticSources[0]).toMatchObject({
      id: 'J1',
      url: 'https://noticias.uol.com.br/reportagem',
      evidenceIds: ['E1'],
    });
    const userPrompt = requestBody.messages.at(-1).content;
    expect(userPrompt).toContain('[E1]');
    expect(userPrompt).toContain('[J1] UOL — reportagem de 18/10/2026');
    expect(userPrompt).not.toContain('noticias.uol.com.br');
    expect(userPrompt).not.toContain('Link inválido');
    expect(userPrompt).not.toContain('[J2]');
  });

  it('only turns supplied citation IDs into navigable markers', () => {
    const rendered = renderMarkdown('Trecho [E1] e fonte [J8].', new Map([
      ['E1', { elementId: 'message-evidence-e1', label: 'evidência E1' }],
    ]));

    expect(rendered.querySelectorAll('.master-ia-inline-citation')).toHaveLength(1);
    expect(rendered.querySelector('.master-ia-inline-citation').getAttribute('href'))
      .toBe('#message-evidence-e1');
    expect(rendered.textContent).toContain('[J8]');
  });

  it('limits deep scans to the most relevant large conversations', async () => {
    const indexEntries = {
      'deep-one': [
        { id: 1, date: '2024-01-01', sender: 'Pessoa A', content: 'alpha beta' },
      ],
      'deep-two': [
        { id: 1, date: '2024-01-01', sender: 'Pessoa B', content: 'alpha beta' },
        { id: 2, date: '2024-01-01', sender: 'Pessoa B', content: 'alpha beta' },
        { id: 3, date: '2024-01-01', sender: 'Pessoa B', content: 'alpha beta' },
      ],
      'deep-three': [
        { id: 1, date: '2024-01-01', sender: 'Pessoa C', content: 'alpha beta' },
        { id: 2, date: '2024-01-01', sender: 'Pessoa C', content: 'alpha beta' },
      ],
    };
    const scannedConversations = [];
    const store = {
      getConversationIndex: vi.fn(async conversationId => {
        scannedConversations.push(conversationId);
        return [{ date: '2024-01-01', message_count: 3 }];
      }),
      getMessagesForDates: vi.fn(async conversationId =>
        indexEntries[conversationId].map(entry => ({
          ...entry,
          timestamp: `${entry.date}T10:00:00`,
          time: '10:00:00',
          type: 'text',
        })),
      ),
      getMessages: vi.fn(async (conversationId, date) =>
        indexEntries[conversationId]
          .filter(entry => entry.date === date)
          .map(entry => ({
            ...entry,
            timestamp: `${entry.date}T10:00:00`,
            time: '10:00:00',
            type: 'text',
          })),
      ),
    };
    const fetcher = vi.fn(async url => {
      const conversationId = String(url).match(/\/([^/]+)\/search-index\.json(?:\?|$)/)?.[1];
      return new Response(JSON.stringify(indexEntries[conversationId]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const conversations = Object.keys(indexEntries).map((id, index) => ({
      id,
      participants: [`DV`, `Pessoa ${String.fromCharCode(65 + index)}`],
      contact: id,
      total_messages: 8000,
    }));
    const service = new MasterIAService({
      store,
      fetcher,
      config: {
        maxEvidence: 16,
        maxContextChars: 24000,
        maxDeepSearchConversations: 2,
      },
    });

    await service.retrieveEvidence('alpha beta', conversations);

    expect(new Set(scannedConversations)).toEqual(new Set(['deep-two', 'deep-three']));
  });

  it('includes payments in evidence and sends session history to synthesis', async () => {
    const store = createStore();
    const fetcher = vi.fn(async (_url, options) => {
      const body = JSON.parse(options.body);
      expect(body.messages[1].role).toBe('user');
      expect(body.messages[1].content).toContain('Moraes');
      expect(body.messages.at(-1).content).toContain('pagamentos');
      expect(body.messages.at(-1).content).toContain('Barci');
      return new Response(JSON.stringify({
        choices: [{ message: { content: '# Resumo\n\nForam encontrados pagamentos registrados.' } }],
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const service = new MasterIAService({
      store,
      fetcher,
      config: {
        baseUrl: '/api/master-ia',
        model: 'test',
        stream: false,
        requestTimeoutMs: 1000,
        maxEvidence: 16,
        maxContextChars: 24000,
      },
    });

    const result = await service.answer(
      'Liste os pagamentos ao escritório Barci',
      [],
      { history: [{ role: 'user', text: 'Moraes aparece no acervo?' }] },
    );

    expect(result.local).toBe(false);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result.sources.some(source => source.evidenceType === 'payment')).toBe(true);
  });

  it('includes flight evidence for flight questions', async () => {
    const store = createStore();
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: 'Há registros de voos citados no acervo.' } }],
    }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    const service = new MasterIAService({
      store,
      fetcher,
      config: {
        baseUrl: '/api/master-ia',
        model: 'test',
        stream: false,
        requestTimeoutMs: 1000,
        maxEvidence: 16,
        maxContextChars: 24000,
      },
    });

    const result = await service.answer('Quais voos citam Moraes?', []);

    expect(result.sources.some(source => source.evidenceType === 'flight')).toBe(true);
  });
});

describe('Master IA streaming updates', () => {
  it('batches cumulative chunks and flushes the complete final text once', () => {
    vi.useFakeTimers();
    const write = vi.fn();
    const writer = createBatchedStreamWriter(write, { interval: 100 });

    writer.push('Primeiro ');
    writer.push('Primeiro trecho');
    writer.push('Primeiro trecho completo');
    expect(write).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(write).toHaveBeenCalledOnce();
    expect(write).toHaveBeenLastCalledWith('Primeiro trecho completo', true);

    writer.push('Primeiro trecho completo e finalizado');
    writer.flush('Primeiro trecho completo e finalizado!');
    vi.runOnlyPendingTimers();

    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith(' e finalizado!', true);
    vi.useRealTimers();
  });

  it('discards pending updates when generation is cancelled', () => {
    vi.useFakeTimers();
    const write = vi.fn();
    const writer = createBatchedStreamWriter(write, { interval: 100 });

    writer.push('Resposta parcial');
    writer.cancel();
    vi.advanceTimersByTime(100);

    expect(write).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('Master IA Markdown report', () => {
  it('includes verified coverage links and their contextual limitation', () => {
    const markdown = createMasterIAMarkdown({
      question: 'O que foi noticiado?',
      text: 'O trecho trata do tema [E1] [J1].',
      sources: [{ citationId: 'E1', messageId: 7, conversationId: 'grupo-aurora' }],
      journalisticSources: [{
        id: 'J1',
        title: 'UOL — reportagem de 18/10/2026',
        url: 'https://noticias.uol.com.br/reportagem',
        evidenceIds: ['E1'],
      }, {
        id: 'J2',
        title: 'Link inválido',
        url: 'javascript:alert(1)',
        evidenceIds: ['E1'],
      }],
    });

    expect(markdown).toContain('## Fontes jornalísticas e de cobertura');
    expect(markdown).toContain('[UOL — reportagem de 18/10/2026](https://noticias.uol.com.br/reportagem)');
    expect(markdown).toContain('não confirma cada mensagem');
    expect(markdown).not.toContain('javascript:');
  });

  it('creates a complete Markdown report with question, answer and evidence', () => {
    const markdown = createMasterIAMarkdown({
      question: 'Liste pagamentos',
      text: 'Encontrei registros.',
      sources: [
        {
          evidenceType: 'payment',
          title: 'Pagamento Barci',
          date: '08/02/2024',
          content: 'Banco Master pagou R$ 3.422.268,14.',
        },
      ],
    });

    expect(markdown).toContain('# Relatório da Master IA');
    expect(markdown).toContain('## Pergunta');
    expect(markdown).toContain('Liste pagamentos');
    expect(markdown).toContain('## Evidências');
    expect(markdown).toContain('Pagamento Barci');
    expect(markdown).toContain('## Limitações');
  });
});
