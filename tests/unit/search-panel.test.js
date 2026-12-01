// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachSearch } from '../../src/components/SearchPanel.js';
import { resetSearchIndex } from '../../src/lib/search.js';

describe('global search results', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    resetSearchIndex();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the source conversation, sent checks, favorite state, and quick navigation', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([{
        id: 7,
        date: '2025-03-01',
        sender: 'DV',
        content: 'Café especial',
      }]),
    })));
    localStorage.setItem('masterwhats:favorite-messages', JSON.stringify([{
      conversationId: 'conversa-a',
      messageId: '7',
      conversationName: 'José',
      date: '2025-03-01',
      content: 'Café especial',
    }]));

    const sidebar = document.createElement('aside');
    sidebar.innerHTML = `
      <input class="sidebar-search-input">
      <div class="conversation-list"></div>`;
    document.body.appendChild(sidebar);
    const onResultClick = vi.fn();
    attachSearch(sidebar, [{
      id: 'conversa-a',
      contact: 'José',
      owner: 'DV',
      participants: ['José', 'DV'],
    }], {
      onResultClick,
      onConversationClick: vi.fn(),
    });

    const input = sidebar.querySelector('.sidebar-search-input');
    input.value = 'cafe';
    input.dispatchEvent(new Event('input'));
    await new Promise(resolve => setTimeout(resolve, 300));
    await new Promise(resolve => setTimeout(resolve, 0));

    const result = sidebar.querySelector('.search-result-item');
    expect(result.querySelector('.search-result-conversation').textContent).toBe('José');
    expect(result.querySelector('.search-result-status').textContent).toBe('✓✓');
    expect(result.querySelector('.search-result-favorite').textContent).toBe('★');
    result.click();
    expect(onResultClick).toHaveBeenCalledWith('conversa-a', 7, '2025-03-01');
  });

  it('paginates through all matching messages without rendering the entire result set', async () => {
    const matches = Array.from({ length: 65 }, (_, index) => ({
      id: index + 1,
      date: '2025-03-01',
      sender: 'DV',
      content: `Café sobre assunto ${index + 1}`,
    }));
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(matches),
    })));

    const sidebar = document.createElement('aside');
    sidebar.innerHTML = `
      <input class="sidebar-search-input">
      <div class="conversation-list"></div>`;
    document.body.appendChild(sidebar);
    attachSearch(sidebar, [{ id: 'large-chat', contact: 'Grande conversa' }], {
      onResultClick: vi.fn(),
      onConversationClick: vi.fn(),
    });

    const input = sidebar.querySelector('.sidebar-search-input');
    input.value = 'cafe';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(sidebar.querySelector('.search-result-item')).not.toBeNull();
    }, { timeout: 2000 });

    expect(sidebar.querySelectorAll('.search-result-item')).toHaveLength(50);
    expect(sidebar.querySelector('.search-results-count').textContent).toBe('65 resultados encontrados');
    const nextPage = [...sidebar.querySelectorAll('.search-pagination button')]
      .find(button => button.textContent === 'Mais antigos');
    nextPage.click();

    expect(sidebar.querySelectorAll('.search-result-item')).toHaveLength(15);
    expect(sidebar.querySelector('.search-pagination').textContent).toContain('Exibindo 51–65 de 65');
  });

  it('uses the final typed query and reuses indexes across searches', async () => {
    const fetcher = vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([
        { id: 1, date: '2025-03-01', sender: 'DV', content: 'alpha only' },
        { id: 2, date: '2025-03-02', sender: 'DV', content: 'beta only' },
      ]),
    }));
    vi.stubGlobal('fetch', fetcher);

    const sidebar = document.createElement('aside');
    sidebar.innerHTML = `
      <input class="sidebar-search-input">
      <div class="conversation-list"></div>`;
    document.body.appendChild(sidebar);
    attachSearch(sidebar, [{ id: 'typing-chat', contact: 'Conversa' }], {
      onResultClick: vi.fn(),
      onConversationClick: vi.fn(),
    });

    const input = sidebar.querySelector('.sidebar-search-input');
    input.value = 'alpha';
    input.dispatchEvent(new Event('input'));
    input.value = 'beta';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(sidebar.querySelector('.search-result-content')?.textContent).toContain('beta');
    }, { timeout: 2000 });

    expect(sidebar.querySelectorAll('.search-result-item')).toHaveLength(1);
    input.value = 'alpha';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => {
      expect(sidebar.querySelector('.search-result-content')?.textContent).toContain('alpha');
    }, { timeout: 2000 });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('restores the conversation list when the query is cleared during loading', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([]),
    })));

    const sidebar = document.createElement('aside');
    sidebar.innerHTML = `
      <input class="sidebar-search-input">
      <div class="conversation-list"></div>`;
    document.body.appendChild(sidebar);
    const search = attachSearch(sidebar, [{ id: 'pending-chat', contact: 'Conversa' }], {
      onResultClick: vi.fn(),
      onConversationClick: vi.fn(),
    });

    const input = sidebar.querySelector('.sidebar-search-input');
    const list = sidebar.querySelector('.conversation-list');
    input.value = 'pesquisa';
    input.dispatchEvent(new Event('input'));
    expect(list.style.display).toBe('none');

    input.value = '';
    input.dispatchEvent(new Event('input'));

    expect(sidebar.querySelector('.search-results')).toBeNull();
    expect(list.style.display).toBe('');
    search.destroy();
  });

  it('shows matching messages before all conversation indexes finish loading', async () => {
    let finishSlowIndex;
    vi.stubGlobal('fetch', vi.fn(url => {
      if (url.includes('/slow-chat/')) {
        return new Promise(resolve => {
          finishSlowIndex = () => resolve({
            ok: true,
            json: () => Promise.resolve([]),
          });
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([{
          id: 1,
          date: '2025-03-01',
          sender: 'DV',
          content: 'target phrase found',
        }]),
      });
    }));

    const sidebar = document.createElement('aside');
    sidebar.innerHTML = `
      <input class="sidebar-search-input">
      <div class="conversation-list"></div>`;
    document.body.appendChild(sidebar);
    const search = attachSearch(sidebar, [
      { id: 'fast-chat', contact: 'Conversa rápida' },
      { id: 'slow-chat', contact: 'Conversa lenta' },
    ], {
      onResultClick: vi.fn(),
      onConversationClick: vi.fn(),
    });

    const input = sidebar.querySelector('.sidebar-search-input');
    input.value = 'target phrase';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(sidebar.querySelector('.search-result-content')?.textContent).toContain('target phrase');
    }, { timeout: 2000 });

    finishSlowIndex();
    await vi.waitFor(() => {
      expect(sidebar.querySelector('.search-results-count')?.textContent).toBe('1 resultado encontrado');
    }, { timeout: 2000 });
    search.destroy();
  });
});
