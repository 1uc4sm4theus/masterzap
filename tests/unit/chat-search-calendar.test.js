import { afterEach, describe, it, expect, vi } from 'vitest';
import { buildCalendar, showChatSearchDrawer } from '../../src/components/ChatSearchDrawer.js';
import { showMobileSearchBar } from '../../src/components/MobileSearchBar.js';
import { loadSearchIndex, resetSearchIndex } from '../../src/lib/search.js';

const dateIndex = [
  { date: '2025-01-15', message_count: 2 },
  { date: '2025-03-05', message_count: 1 },
];

afterEach(() => {
  document.body.replaceChildren();
  resetSearchIndex();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('chat search calendar', () => {
  it('starts on the latest month and only enables dates with messages', () => {
    const calendar = buildCalendar(dateIndex);
    const marchDay = calendar.querySelector('[aria-label="5 de março de 2025"]');
    const emptyDay = calendar.querySelector('[aria-label="6 de março de 2025"]');

    expect(calendar.querySelector('.chat-calendar-label').textContent).toBe('março 2025');
    expect(marchDay.disabled).toBe(false);
    expect(emptyDay.disabled).toBe(true);
    expect(calendar.querySelector('.chat-calendar-nav-btn:last-child').disabled).toBe(true);
  });

  it('allows navigating within the conversation date range', () => {
    const calendar = buildCalendar(dateIndex);
    const prevButton = calendar.querySelector('.chat-calendar-nav-btn:first-child');

    prevButton.click();

    expect(calendar.querySelector('.chat-calendar-label').textContent).toBe('fevereiro 2025');
    expect(calendar.querySelector('.chat-calendar-nav-btn:first-child').disabled).toBe(false);
    expect(calendar.querySelector('.chat-calendar-nav-btn:last-child').disabled).toBe(false);
  });

  it('marks a selected date and calls the selection handler', () => {
    let selectedDate;
    const calendar = buildCalendar(dateIndex, (date) => { selectedDate = date; }, '2025-03-05');
    const selectedDay = calendar.querySelector('[aria-label="5 de março de 2025"]');

    expect(selectedDay.classList.contains('selected')).toBe(true);
    expect(selectedDay.getAttribute('aria-pressed')).toBe('true');

    selectedDay.click();

    expect(selectedDate).toBe('2025-03-05');
  });

  it('shows an empty state when no conversation dates are available', () => {
    const calendar = buildCalendar([]);

    expect(calendar.querySelector('.chat-calendar-empty').textContent).toBe('Nenhuma data disponível');
    expect(calendar.querySelector('.chat-calendar-nav')).toBeNull();
  });

  it('lets the reader jump to a partial month without inventing a day', () => {
    let selectedDate;
    const calendar = buildCalendar(
      [{ date: '2024-07', message_count: 1 }],
      date => { selectedDate = date; },
    );

    expect(calendar.querySelector('.chat-calendar-empty')).toBeNull();
    expect(calendar.querySelector('.chat-calendar-partial-select').value).toBe('2024-07');
    expect(calendar.querySelector('.chat-calendar-partial-select').selectedOptions[0].textContent)
      .toContain('dia não informado');
    calendar.querySelector('.chat-calendar-partial-go').click();
    expect(selectedDate).toBe('2024-07');
  });

  it('uses the calendar instead of a native date prompt on mobile', () => {
    vi.stubGlobal('requestAnimationFrame', (callback) => callback());
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const prompt = vi.spyOn(window, 'prompt').mockImplementation(() => null);
    const chatView = document.createElement('div');
    chatView.innerHTML = '<header class="chat-header"></header>';
    document.body.appendChild(chatView);
    const onDateSelect = vi.fn();

    const searchBar = showMobileSearchBar(chatView, 'conversation', {
      dateIndex,
      onDateSelect,
    });
    chatView.querySelector('.mobile-search-nav-btn[aria-label="Pesquisar por data"]').click();
    chatView.querySelector('[aria-label="5 de março de 2025"]').click();

    expect(prompt).not.toHaveBeenCalled();
    expect(onDateSelect).toHaveBeenCalledWith('2025-03-05');
    expect(chatView.querySelector('.chat-calendar')).toBeNull();

    searchBar.destroy();
    chatView.remove();
    vi.restoreAllMocks();
  });

  it('searches the selected conversation index while another chat is active', async () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    vi.stubGlobal('fetch', vi.fn(url => {
      const conversationId = String(url).split('/').at(-2);
      const content = conversationId === 'drawer-chat'
        ? `${'prefix '.repeat(14)}Café aparece depois do começo da mensagem`
        : 'outro conteúdo sem a palavra';
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([{
          id: 8,
          date: '2025-03-05',
          sender: 'DV',
          content,
        }]),
      });
    }));
    await loadSearchIndex('other-chat');
    await loadSearchIndex('drawer-chat', '/data', { activate: false });

    const mainArea = document.createElement('main');
    document.body.appendChild(mainArea);
    const onResultClick = vi.fn();
    const drawer = showChatSearchDrawer(mainArea, 'drawer-chat', {
      dateIndex,
      onResultClick,
    });
    const input = mainArea.querySelector('.chat-search-input');
    input.value = 'cafe aparece';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(mainArea.querySelector('.chat-search-result-item')).not.toBeNull();
    }, { timeout: 1000 });

    const result = mainArea.querySelector('.chat-search-result-item');
    expect(result.textContent).toContain('Café aparece');
    result.click();
    expect(onResultClick).toHaveBeenCalledWith(8, '2025-03-05');
    drawer.destroy();
  });

  it('paginates through every match within a conversation', async () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(Array.from({ length: 31 }, (_, index) => ({
        id: index + 1,
        date: '2025-03-05',
        sender: 'DV',
        content: `queryterm occurrence ${index + 1}`,
      }))),
    })));
    const mainArea = document.createElement('main');
    document.body.appendChild(mainArea);
    const drawer = showChatSearchDrawer(mainArea, 'paged-chat', { dateIndex });
    const input = mainArea.querySelector('.chat-search-input');
    input.value = 'queryterm';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(mainArea.querySelector('.chat-search-pagination')).not.toBeNull();
    }, { timeout: 1500 });
    expect(mainArea.querySelectorAll('.chat-search-result-item')).toHaveLength(30);
    expect(mainArea.querySelector('.chat-search-count').textContent).toContain('31 resultados');
    mainArea.querySelector('.chat-search-pagination button:last-child').click();
    expect(mainArea.querySelectorAll('.chat-search-result-item')).toHaveLength(1);
    expect(mainArea.querySelector('.chat-search-pagination span').textContent).toBe('31–31 de 31');
    drawer.destroy();
  });

  it('navigates through accent-insensitive mobile search results as the user types', async () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([
        {
          id: 21,
          date: '2025-03-05',
          sender: 'DV',
          content: 'Café marcado no histórico',
        },
        {
          id: 22,
          date: '2025-03-05',
          sender: 'Martha',
          content: 'Café confirmado no histórico',
        },
      ]),
    })));
    const chatView = document.createElement('div');
    chatView.innerHTML = '<header class="chat-header"></header>';
    document.body.appendChild(chatView);
    const onNavigate = vi.fn();
    const searchBar = showMobileSearchBar(chatView, 'mobile-chat', {
      dateIndex,
      onNavigate,
    });
    const input = chatView.querySelector('.mobile-search-input');
    input.value = 'cafe';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith(22, '2025-03-05');
    }, { timeout: 1500 });
    expect(chatView.querySelector('.mobile-search-nav-btn[aria-label^="Próximo resultado"]'))
      .not.toBeNull();
    expect(chatView.querySelector('.mobile-search-bar [role="status"]').textContent)
      .toContain('2 resultados encontrados');
    chatView.querySelector('.mobile-search-nav-btn[aria-label^="Próximo resultado"]').click();
    expect(onNavigate).toHaveBeenLastCalledWith(21, '2025-03-05');

    searchBar.destroy();
  });

  it('shows an explicit error when a conversation search index cannot be loaded', async () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 404 })));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mainArea = document.createElement('main');
    document.body.appendChild(mainArea);
    const drawer = showChatSearchDrawer(mainArea, 'missing-chat', { dateIndex });
    const input = mainArea.querySelector('.chat-search-input');
    input.value = 'pesquisa';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      expect(mainArea.querySelector('.chat-search-error')?.textContent)
        .toContain('Não foi possível carregar');
    }, { timeout: 1500 });
    expect(errorLog).toHaveBeenCalledOnce();
    drawer.destroy();
  });
});
