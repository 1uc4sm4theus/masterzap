/**
 * ScrollLoader — lazy-loads date chunks as the user moves through chat history.
 */

const INITIAL_DAYS = 5;
const LOAD_MORE_DAYS = 5;
const SMOOTH_SCROLL_MAX_VIEWPORTS = 1;

export class ScrollLoader {
  constructor({ container, dateIndex, loadMessages, renderDay, initialDate }) {
    this._container = container;
    this._dateIndex = dateIndex
      .filter(entry => entry && typeof entry.date === 'string' && entry.date.length > 0)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    this._loadMessages = loadMessages;
    this._renderDay = renderDay;
    this._initialDate = initialDate;
    this._loadedDates = new Set();
    this._loading = false;
    this._startIndex = -1;
    this._endIndex = -1;
    this._observer = null;
    this._sentinel = null;
    this._bottomSentinel = null;
    this._ready = false;
  }

  async init() {
    this._sentinel = this._createSentinel('scroll-sentinel scroll-sentinel-top');
    this._bottomSentinel = this._createSentinel('scroll-sentinel scroll-sentinel-bottom');
    this._container.prepend(this._sentinel);
    this._container.append(this._bottomSentinel);

    const focusIndex = this._dateIndex.findIndex(entry => entry.date === this._initialDate);
    if (focusIndex >= 0) {
      const [start, end] = this._windowAround(focusIndex);
      await this._loadWindow(start, end);
    } else {
      const end = this._dateIndex.length - 1;
      await this._loadWindow(Math.max(0, end - INITIAL_DAYS + 1), end);
    }

    if (!this._initialDate) this._scrollToBottom();

    this._observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || this._loading) continue;
          if (entry.target === this._sentinel) return this._loadUntilOutOfRange('older');
          if (entry.target === this._bottomSentinel) return this._loadUntilOutOfRange('newer');
        }
      },
      { root: this._container, rootMargin: '200px 0px' }
    );
    this._observeBoundaries();
    this._ready = true;
  }

  _createSentinel(className) {
    const sentinel = document.createElement('div');
    sentinel.className = className;
    sentinel.setAttribute('aria-hidden', 'true');
    return sentinel;
  }

  _windowAround(index) {
    const count = Math.min(INITIAL_DAYS, this._dateIndex.length);
    const start = Math.max(0, Math.min(
      index - Math.floor((count - 1) / 2),
      this._dateIndex.length - count
    ));
    return [start, start + count - 1];
  }

  async _loadWindow(start, end) {
    if (this._loading) return false;
    this._loading = true;
    const sections = [];
    let failed = false;

    for (let index = start; index <= end; index++) {
      const entry = this._dateIndex[index];
      try {
        const messages = await this._loadMessages(entry.date);
        sections.push(this._renderDay(entry.date, messages));
      } catch (err) {
        console.error(`Failed to load day ${entry.date}:`, err);
        failed = true;
        break;
      }
    }

    this._getDaySections().forEach(section => section.remove());
    this._loadedDates.clear();
    for (const section of sections) {
      this._container.insertBefore(section, this._bottomSentinel);
      this._loadedDates.add(section.dataset.date);
    }

    if (sections.length) {
      this._startIndex = start;
      this._endIndex = start + sections.length - 1;
    } else if (failed) {
      this._startIndex = start;
      this._endIndex = start - 1;
    } else {
      this._startIndex = -1;
      this._endIndex = -1;
    }
    this._loading = false;
    this._observeBoundaries();
    return failed;
  }

  async _loadBatch(direction, count = LOAD_MORE_DAYS) {
    if (this._loading || this._startIndex < 0) return false;
    const step = direction === 'older' ? -1 : 1;
    let index = direction === 'older' ? this._startIndex - 1 : this._endIndex + 1;
    let loaded = 0;
    let failed = false;
    this._loading = true;

    const scrollTopBefore = this._container.scrollTop;
    const containerTop = this._container.getBoundingClientRect().top;
    const anchor = direction === 'older'
      ? this._getDaySections()
        .find(section => section.getBoundingClientRect().bottom > containerTop)
      : null;
    const anchorTop = anchor?.getBoundingClientRect().top;

    while (loaded < count && index >= 0 && index < this._dateIndex.length) {
      const entry = this._dateIndex[index];
      try {
        const messages = await this._loadMessages(entry.date);
        const section = this._renderDay(entry.date, messages);
        this._insertDayInChronologicalOrder(section);
        this._loadedDates.add(entry.date);
        if (direction === 'older') this._startIndex = index;
        else this._endIndex = index;
        loaded++;
        index += step;
      } catch (err) {
        console.error(`Failed to load day ${entry.date}:`, err);
        failed = true;
        break;
      }
    }

    if (loaded > 0 && anchor?.isConnected) {
      this._container.scrollTop = scrollTopBefore
        + anchor.getBoundingClientRect().top - anchorTop;
    }
    this._loading = false;
    this._observeBoundaries();
    return failed;
  }

  async _loadUntilOutOfRange(direction) {
    while (!this._loading) {
      const canLoad = direction === 'older'
        ? this._startIndex > 0
        : this._startIndex >= 0 && this._endIndex < this._dateIndex.length - 1;
      if (!canLoad) return;

      const loadedBefore = this._loadedDates.size;
      const failed = await this._loadBatch(direction);
      if (failed || this._loadedDates.size === loadedBefore) return;
      if (direction === 'older') {
        if (this._container.scrollHeight > this._container.clientHeight + 200) return;
      } else if (this._container.scrollHeight > this._container.clientHeight + 200) {
        return;
      }
    }
  }

  _observeBoundaries() {
    if (!this._observer) return;
    if (this._startIndex > 0) this._observer.observe(this._sentinel);
    else this._observer.unobserve(this._sentinel);
    if (this._startIndex >= 0 && this._endIndex < this._dateIndex.length - 1) {
      this._observer.observe(this._bottomSentinel);
    } else {
      this._observer.unobserve(this._bottomSentinel);
    }
  }

  _scrollToBottom() {
    this._container.scrollTop = this._container.scrollHeight;
  }

  scrollToBottom() {
    this._scrollToBottom();
  }

  _insertDayInChronologicalOrder(dayEl) {
    const date = dayEl.dataset.date;
    const existingSections = this._getDaySections();
    const nextSection = existingSections.find(section => section.dataset.date > date);
    this._container.insertBefore(dayEl, nextSection || this._bottomSentinel || null);
  }

  _getDaySections() {
    return Array.from(this._container.children)
      .filter(element => element.hasAttribute('data-date'));
  }

  _getScrollBehavior(distance) {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    if (reducedMotion) return 'instant';
    const shortJump = Math.abs(distance) <= this._container.clientHeight * SMOOTH_SCROLL_MAX_VIEWPORTS;
    return shortJump ? 'smooth' : 'instant';
  }

  _scrollElementIntoView(element) {
    const containerRect = this._container.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    const targetTop = this._container.scrollTop
      + elementRect.top - containerRect.top
      - (this._container.clientHeight - elementRect.height) / 2;
    const distance = targetTop - this._container.scrollTop;
    const behavior = this._getScrollBehavior(distance);

    if (typeof this._container.scrollTo === 'function') {
      this._container.scrollTo({ top: targetTop, behavior });
    } else {
      this._container.scrollTop = targetTop;
    }
  }

  get isFullyLoaded() {
    return this._dateIndex.length === 0 || (
      this._startIndex === 0 && this._endIndex === this._dateIndex.length - 1
    );
  }

  get loadedCount() {
    return this._loadedDates.size;
  }

  get ready() {
    return this._ready && !this._loading;
  }

  capturePosition() {
    if (!this.ready || this._container.scrollTop <= 0) return null;
    const containerRect = this._container.getBoundingClientRect();
    const message = Array.from(this._container.querySelectorAll('.chat-msg-row'))
      .find(row => {
        const rect = row.getBoundingClientRect();
        return rect.bottom > containerRect.top && rect.top < containerRect.bottom;
      });
    const date = message?.closest('.chat-day')?.dataset.date;
    if (!message?.dataset.id || !date) return null;

    return {
      messageId: message.dataset.id,
      date,
      offset: message.getBoundingClientRect().top - containerRect.top,
      scrollTop: this._container.scrollTop,
    };
  }

  async restorePosition(position) {
    if (!position?.messageId || !position.date) return false;
    const day = await this.loadDate(position.date);
    if (!day) return false;
    const message = Array.from(day.querySelectorAll('.chat-msg-row'))
      .find(row => row.dataset.id === String(position.messageId));
    if (!message) return false;

    const containerTop = this._container.getBoundingClientRect().top;
    const messageTop = message.getBoundingClientRect().top;
    this._container.scrollTop += messageTop - containerTop - position.offset;
    return true;
  }

  async loadDate(date) {
    const index = this._dateIndex.findIndex(entry => entry.date === date);
    if (index < 0) return null;
    if (this._loadedDates.has(date)) {
      return this._container.querySelector(`[data-date="${date}"]`);
    }

    const [start, end] = this._windowAround(index);
    const failed = await this._loadWindow(start, end);
    if (failed) return null;
    return this._container.querySelector(`[data-date="${date}"]`);
  }

  async scrollToMessage(messageId, date, highlight = true) {
    await this.loadDate(date);
    const msgEl = Array.from(this._container.querySelectorAll('[data-id]'))
      .find(element => element.dataset.id === String(messageId));
    if (msgEl) {
      this._scrollElementIntoView(msgEl);
      if (highlight) {
        msgEl.classList.remove('msg-highlight');
        void msgEl.offsetHeight;
        msgEl.classList.add('msg-highlight');
        setTimeout(() => msgEl.classList.remove('msg-highlight'), 1500);
      }
    }
  }

  async scrollToDate(date) {
    const dayEl = await this.loadDate(date);
    if (!dayEl) return;
    const target = dayEl.querySelector('.chat-msg-row') || dayEl;
    this._scrollElementIntoView(target);
    if (target.classList) {
      target.classList.remove('msg-highlight');
      void target.offsetHeight;
      target.classList.add('msg-highlight');
      setTimeout(() => target.classList.remove('msg-highlight'), 1500);
    }
  }

  destroy() {
    this._observer?.disconnect();
    this._observer = null;
  }
}
