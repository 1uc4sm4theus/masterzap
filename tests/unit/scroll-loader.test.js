import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ScrollLoader } from '../../src/lib/scroll-loader.js';

// Mock IntersectionObserver for jsdom
class MockIntersectionObserver {
  static instances = [];

  constructor(callback) {
    this.callback = callback;
    this.elements = [];
    MockIntersectionObserver.instances.push(this);
  }
  observe(el) { this.elements.push(el); }
  unobserve(el) { this.elements = this.elements.filter(e => e !== el); }
  disconnect() { this.elements = []; }
  // Helper to simulate intersection
  trigger(isIntersecting, element = this.elements[0]) {
    return this.callback([{ isIntersecting, target: element }]);
  }
}

function createMockContainer() {
  const el = document.createElement('div');
  // Simulate scrollable container
  Object.defineProperty(el, 'scrollHeight', {
    get: () => el.children.length * 100,
    configurable: true,
  });
  Object.defineProperty(el, 'scrollTop', {
    value: 0,
    writable: true,
    configurable: true,
  });
  return el;
}

describe('ScrollLoader', () => {
  let container;
  let dateIndex;
  let loadMessages;
  let renderDay;

  beforeEach(() => {
    // Install mock IntersectionObserver
    MockIntersectionObserver.instances = [];
    globalThis.IntersectionObserver = MockIntersectionObserver;

    container = createMockContainer();
    document.body.appendChild(container);

    dateIndex = [
      { date: '2024-02-10', message_count: 5 },
      { date: '2024-02-11', message_count: 3 },
      { date: '2024-02-12', message_count: 7 },
      { date: '2024-02-13', message_count: 2 },
      { date: '2024-02-14', message_count: 4 },
    ];

    loadMessages = vi.fn((date) =>
      Promise.resolve([{ id: 1, date, content: `msg from ${date}` }])
    );

    renderDay = vi.fn((date, messages) => {
      const el = document.createElement('section');
      el.dataset.date = date;
      el.textContent = `Day: ${date}`;
      return el;
    });
  });

  it('loads initial batch of days on init', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    // Should load all 5 days (INITIAL_DAYS = 5, and we have exactly 5)
    expect(loader.loadedCount).toBe(5);
    expect(loadMessages).toHaveBeenCalledTimes(5);
  });

  it('loads the initial window in chronological order', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    expect(loadMessages).toHaveBeenNthCalledWith(1, '2024-02-10');
    expect(loadMessages).toHaveBeenNthCalledWith(2, '2024-02-11');
  });

  it('creates a sentinel element', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    const sentinel = container.querySelector('.scroll-sentinel');
    expect(sentinel).not.toBeNull();
  });

  it('calls renderDay for each loaded day', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    expect(renderDay).toHaveBeenCalledTimes(5);
  });

  it('reports fully loaded when all days are loaded', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    expect(loader.isFullyLoaded).toBe(true);
  });

  it('captures and restores an exact message anchor only after initial loading', async () => {
    const renderMessageDay = (date, messages) => {
      const section = document.createElement('section');
      section.className = 'chat-day';
      section.dataset.date = date;
      const row = document.createElement('div');
      row.className = 'chat-msg-row';
      row.dataset.id = String(messages[0].id);
      row.getBoundingClientRect = () => ({ top: 50, bottom: 90 });
      section.appendChild(row);
      return section;
    };
    container.getBoundingClientRect = () => ({ top: 10, bottom: 410 });
    const loader = new ScrollLoader({
      container,
      dateIndex,
      loadMessages,
      renderDay: renderMessageDay,
    });

    expect(loader.capturePosition()).toBeNull();
    await loader.init();
    container.scrollTop = 120;
    expect(loader.capturePosition()).toMatchObject({
      messageId: '1',
      date: '2024-02-10',
      offset: 40,
      scrollTop: 120,
    });

    container.scrollTop = 0;
    const restored = await loader.restorePosition({
      messageId: '1',
      date: '2024-02-14',
      offset: 20,
    });
    expect(restored).toBe(true);
    expect(container.scrollTop).toBe(20);
  });

  it('handles empty date index gracefully', async () => {
    const loader = new ScrollLoader({
      container,
      dateIndex: [],
      loadMessages,
      renderDay,
    });
    await loader.init();

    expect(loader.loadedCount).toBe(0);
    expect(loader.isFullyLoaded).toBe(true);
  });

  it('loads only enough history to make the container scrollable', async () => {
    dateIndex = Array.from({ length: 20 }, (_, i) => ({
      date: `2024-02-${String(i + 1).padStart(2, '0')}`,
      message_count: 1,
    }));
    Object.defineProperty(container, 'clientHeight', {
      value: 450,
      configurable: true,
    });

    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();
    await MockIntersectionObserver.instances[0].trigger(true);

    expect(loader.loadedCount).toBe(10);
    expect(loader.isFullyLoaded).toBe(false);
    expect(loadMessages).toHaveBeenCalledTimes(10);
  });

  it('loads a continuous window around an old search result and pages without gaps or duplicates', async () => {
    dateIndex = Array.from({ length: 20 }, (_, i) => ({
      date: `2024-02-${String(i + 1).padStart(2, '0')}`,
      message_count: 1,
    }));

    const loader = new ScrollLoader({
      container,
      dateIndex,
      loadMessages,
      renderDay,
      initialDate: '2024-02-10',
    });
    await loader.init();
    const observer = MockIntersectionObserver.instances[0];
    const getDates = () => Array.from(
      container.querySelectorAll('[data-date]'),
      el => el.dataset.date
    );

    expect(getDates()).toEqual([
      '2024-02-08', '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12',
    ]);
    await observer.trigger(true, container.querySelector('.scroll-sentinel-top'));
    expect(getDates()).toEqual([
      '2024-02-03', '2024-02-04', '2024-02-05', '2024-02-06', '2024-02-07',
      '2024-02-08', '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12',
    ]);
    await observer.trigger(true, container.querySelector('.scroll-sentinel-bottom'));
    expect(getDates()).toEqual([
      '2024-02-03', '2024-02-04', '2024-02-05', '2024-02-06', '2024-02-07',
      '2024-02-08', '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12',
      '2024-02-13', '2024-02-14', '2024-02-15', '2024-02-16', '2024-02-17',
    ]);
    expect(new Set(getDates()).size).toBe(getDates().length);
    expect(loader.loadedCount).toBe(15);
  });

  it('centers the initial window and clamps it at date index boundaries', async () => {
    dateIndex = Array.from({ length: 8 }, (_, i) => ({
      date: `2024-02-${String(i + 1).padStart(2, '0')}`,
      message_count: 1,
    }));

    const oldTargetLoader = new ScrollLoader({
      container, dateIndex, loadMessages, renderDay, initialDate: '2024-02-02',
    });
    await oldTargetLoader.init();
    expect(Array.from(container.querySelectorAll('[data-date]'), el => el.dataset.date))
      .toEqual(['2024-02-01', '2024-02-02', '2024-02-03', '2024-02-04', '2024-02-05']);

    container.replaceChildren();
    const recentTargetLoader = new ScrollLoader({
      container, dateIndex, loadMessages, renderDay, initialDate: '2024-02-08',
    });
    await recentTargetLoader.init();
    expect(Array.from(container.querySelectorAll('[data-date]'), el => el.dataset.date))
      .toEqual(['2024-02-04', '2024-02-05', '2024-02-06', '2024-02-07', '2024-02-08']);
  });

  it('recenters on an in-chat search result using only indexed dates', async () => {
    dateIndex = [
      { date: '2024-02-01', message_count: 1 },
      { date: '2024-02-05', message_count: 1 },
      { date: '2024-02-12', message_count: 1 },
      { date: '2024-03-01', message_count: 1 },
      { date: '2024-04-15', message_count: 1 },
      { date: '2024-08-20', message_count: 1 },
    ];
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();
    await loader.scrollToMessage(1, '2024-02-01', false);

    expect(Array.from(container.querySelectorAll('[data-date]'), el => el.dataset.date))
      .toEqual(['2024-02-01', '2024-02-05', '2024-02-12', '2024-03-01', '2024-04-15']);
    expect(loader.loadedCount).toBe(5);

    const callsBeforeMissingDate = loadMessages.mock.calls.length;
    expect(await loader.loadDate('2024-02-02')).toBeNull();
    expect(loadMessages).toHaveBeenCalledTimes(callsBeforeMissingDate);
  });

  it('loads sparse and month-based index keys without synthesizing dates', async () => {
    dateIndex = [
      { date: '2024-01', message_count: 1 },
      { date: '2024-03', message_count: 1 },
      { date: 'sem-data', message_count: 1 },
    ];
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();

    expect(Array.from(container.querySelectorAll('[data-date]'), el => el.dataset.date))
      .toEqual(['2024-01', '2024-03', 'sem-data']);
    expect(loadMessages.mock.calls.map(([date]) => date))
      .toEqual(['2024-01', '2024-03', 'sem-data']);
  });

  it('preserves the visible anchor when older dates are prepended', async () => {
    dateIndex = Array.from({ length: 20 }, (_, i) => ({
      date: `2024-02-${String(i + 1).padStart(2, '0')}`,
      message_count: 1,
    }));
    Object.defineProperty(container, 'clientHeight', { value: 450, configurable: true });
    container.getBoundingClientRect = () => ({ top: 0, bottom: 450 });
    renderDay = (date) => {
      const section = document.createElement('section');
      section.dataset.date = date;
      section.getBoundingClientRect = () => {
        const earlierDays = Array.from(container.querySelectorAll('[data-date]'))
          .filter(loadedSection => loadedSection.dataset.date < date).length;
        const top = 50 + earlierDays * 100;
        return { top, bottom: top + 50 };
      };
      return section;
    };

    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();
    container.scrollTop = 0;
    await MockIntersectionObserver.instances[0]
      .trigger(true, container.querySelector('.scroll-sentinel-top'));

    expect(container.scrollTop).toBe(500);
  });

  it('uses adaptive scroll behavior and honors reduced motion', async () => {
    dateIndex = [{ date: '2024-02-10', message_count: 1 }];
    Object.defineProperty(container, 'clientHeight', { value: 400, configurable: true });
    container.getBoundingClientRect = () => ({ top: 0, bottom: 400 });
    container.scrollTo = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    let rowTop = 100;
    renderDay = (date, messages) => {
      const section = document.createElement('section');
      section.className = 'chat-day';
      section.dataset.date = date;
      const row = document.createElement('div');
      row.className = 'chat-msg-row';
      row.dataset.id = String(messages[0].id);
      row.getBoundingClientRect = () => ({ top: rowTop, bottom: rowTop + 20, height: 20 });
      section.appendChild(row);
      return section;
    };

    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();
    await loader.scrollToMessage(1, '2024-02-10', false);
    expect(container.scrollTo).toHaveBeenLastCalledWith({ top: 210, behavior: 'smooth' });

    rowTop = 800;
    await loader.scrollToMessage(1, '2024-02-10', false);
    expect(container.scrollTo).toHaveBeenLastCalledWith({ top: 910, behavior: 'instant' });

    rowTop = 100;
    window.matchMedia.mockReturnValue({ matches: true });
    await loader.scrollToMessage(1, '2024-02-10', false);
    expect(container.scrollTo).toHaveBeenLastCalledWith({ top: 210, behavior: 'instant' });
  });

  it('retries a failed date instead of skipping it', async () => {
    dateIndex = [
      { date: '2024-02-10', message_count: 1 },
      { date: '2024-02-11', message_count: 1 },
    ];
    const retryingLoader = vi.fn()
      .mockRejectedValueOnce(new Error('network error'))
      .mockImplementation((date) =>
        Promise.resolve([{ id: date, date, content: `msg from ${date}` }])
      );
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const loader = new ScrollLoader({ container, dateIndex, loadMessages: retryingLoader, renderDay });
    await loader.init();

    expect(consoleSpy).toHaveBeenCalled();
    expect(loader.loadedCount).toBe(0);
    expect(loader.isFullyLoaded).toBe(false);

    await MockIntersectionObserver.instances[0]
      .trigger(true, container.querySelector('.scroll-sentinel-bottom'));

    expect(retryingLoader).toHaveBeenNthCalledWith(1, '2024-02-10');
    expect(retryingLoader).toHaveBeenNthCalledWith(2, '2024-02-10');
    expect(retryingLoader).toHaveBeenNthCalledWith(3, '2024-02-11');
    expect(loader.loadedCount).toBe(2);
    expect(loader.isFullyLoaded).toBe(true);
    expect(Array.from(container.querySelectorAll('[data-date]'), el => el.dataset.date))
      .toEqual(['2024-02-10', '2024-02-11']);
    consoleSpy.mockRestore();
  });

  it('cleans up observer on destroy', async () => {
    const loader = new ScrollLoader({ container, dateIndex, loadMessages, renderDay });
    await loader.init();
    loader.destroy();

    // Should not throw
    expect(() => loader.destroy()).not.toThrow();
  });
});
