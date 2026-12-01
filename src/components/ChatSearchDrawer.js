/**
 * ChatSearchDrawer — search within a conversation via a right-side drawer.
 * Shows search input + calendar icon, results with highlighted matches,
 * and navigates to the matched message in the chat.
 *
 * Security note: innerHTML used only for static SVG icon literals.
 * highlightMatch() applies escapeHtml() to all segments before wrapping
 * the match in a static <mark> tag — safe by construction.
 */
import { escapeHtml, formatDateShort } from '../lib/utils.js';
import { loadSearchIndex, searchIndexAsync } from '../lib/search.js';

import { ICON_SEARCH } from '../lib/icons.js';
const ICON_CALENDAR = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
const ICON_CLEAR = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

const DEBOUNCE_MS = 250;
const RESULTS_PER_PAGE = 30;

/**
 * @param {HTMLElement} mainArea
 * @param {string} conversationId
 * @param {object} options
 * @param {Array} options.dateIndex
 * @param {function} options.onResultClick - (messageId, date) => void
 * @param {function} options.onDateSelect - (date) => void
 * @param {function} [options.onClose]
 */
export function showChatSearchDrawer(mainArea, conversationId, { dateIndex, onResultClick, onDateSelect, onClose }) {
  const existing = mainArea.querySelector('.chat-search-drawer');
  if (existing) existing.remove();

  const drawer = document.createElement('div');
  drawer.className = 'chat-search-drawer';

  // Header
  const header = document.createElement('div');
  header.className = 'chat-search-drawer-header';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'chat-search-drawer-close';
  closeBtn.setAttribute('aria-label', 'Fechar');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => { destroy(); if (onClose) onClose(); });
  header.appendChild(closeBtn);

  const titleEl = document.createElement('span');
  titleEl.className = 'chat-search-drawer-title';
  titleEl.textContent = 'Pesquisar mensagens';
  header.appendChild(titleEl);

  drawer.appendChild(header);

  // Search input row
  const inputRow = document.createElement('div');
  inputRow.className = 'chat-search-input-row';

  const calendarBtn = document.createElement('button');
  calendarBtn.className = 'chat-search-calendar-btn';
  calendarBtn.setAttribute('aria-label', 'Pesquisar por data');
  calendarBtn.setAttribute('aria-expanded', 'false');
  calendarBtn.innerHTML = ICON_CALENDAR; // Static SVG
  inputRow.appendChild(calendarBtn);

  const searchField = document.createElement('div');
  searchField.className = 'chat-search-field';

  const searchIconEl = document.createElement('span');
  searchIconEl.className = 'chat-search-input-icon';
  searchIconEl.innerHTML = ICON_SEARCH; // Static SVG
  searchField.appendChild(searchIconEl);

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'chat-search-input';
  input.placeholder = 'Pesquisar...';
  input.setAttribute('aria-label', 'Pesquisar mensagens');
  searchField.appendChild(input);

  const clearBtn = document.createElement('button');
  clearBtn.className = 'chat-search-clear-btn';
  clearBtn.style.display = 'none';
  clearBtn.innerHTML = ICON_CLEAR; // Static SVG
  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.style.display = 'none';
    showEmpty();
    input.focus();
  });
  clearBtn.setAttribute('aria-label', 'Limpar pesquisa');
  searchField.appendChild(clearBtn);
  inputRow.appendChild(searchField);

  drawer.appendChild(inputRow);

  // Results area
  const resultsArea = document.createElement('div');
  resultsArea.className = 'chat-search-results';
  drawer.appendChild(resultsArea);

  // Calendar
  let calendarEl = null;
  let selectedDate = null;
  function closeCalendar() {
    if (!calendarEl) return;
    calendarEl.remove();
    calendarEl = null;
    calendarBtn.setAttribute('aria-expanded', 'false');
  }

  calendarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (calendarEl) { closeCalendar(); return; }
    calendarEl = buildCalendar(dateIndex, (date) => {
      selectedDate = date;
      closeCalendar();
      if (onDateSelect) onDateSelect(date);
    }, selectedDate);
    drawer.appendChild(calendarEl);
    calendarBtn.setAttribute('aria-expanded', 'true');
  });

  // Search logic
  let debounceTimer = null;
  let searchVersion = 0;
  let activeController = null;
  let completedQuery = '';

  async function doSearch(query, version, controller) {
    const isCurrent = () => version === searchVersion
      && input.value.trim() === query
      && !controller.signal.aborted
      && drawer.isConnected;
    try {
      const index = await loadSearchIndex(conversationId, '/data', { activate: false });
      if (!isCurrent()) return;
      const result = await searchIndexAsync(index, query, {
        limit: Infinity,
        newestFirst: true,
        chunkSize: 1200,
        signal: controller.signal,
      });
      if (!isCurrent()) return;
      completedQuery = query;
      showResults(result.results, result.count);
    } catch (error) {
      if (error?.name === 'AbortError' || !isCurrent()) return;
      completedQuery = '';
      showMessage('Não foi possível carregar a pesquisa. Tente novamente.', 'chat-search-error');
      console.error(`Não foi possível pesquisar a conversa ${conversationId}.`, error);
    } finally {
      if (activeController === controller) activeController = null;
    }
  }

  function showResults(results, count, page = 0) {
    while (resultsArea.firstChild) resultsArea.removeChild(resultsArea.firstChild);
    if (count === 0) {
      showMessage('Nenhum resultado encontrado.', 'chat-search-empty');
      return;
    }

    const countStatus = document.createElement('div');
    countStatus.className = 'chat-search-count';
    countStatus.textContent = `${count} resultado${count === 1 ? '' : 's'} encontrado${count === 1 ? '' : 's'}`;
    resultsArea.appendChild(countStatus);

    const pageCount = Math.ceil(results.length / RESULTS_PER_PAGE);
    const start = page * RESULTS_PER_PAGE;
    for (const r of results.slice(start, start + RESULTS_PER_PAGE)) {
      const item = document.createElement('div');
      item.className = 'chat-search-result-item';
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');

      const meta = document.createElement('div');
      meta.className = 'chat-search-result-meta';
      meta.textContent = `${formatDateShort(r.date)}  ${r.sender === 'DV' ? '✓✓' : ''}`;

      const content = document.createElement('div');
      content.className = 'chat-search-result-content';
      // Escaped segments + static <mark> tag
      content.innerHTML = highlightMatch(r.content, r.matchStart, r.matchEnd);

      item.appendChild(meta);
      item.appendChild(content);
      const openResult = () => { if (onResultClick) onResultClick(r.id, r.date); };
      item.addEventListener('click', openResult);
      item.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openResult();
        }
      });
      resultsArea.appendChild(item);
    }

    if (pageCount > 1) {
      const navigation = document.createElement('div');
      navigation.className = 'chat-search-pagination';
      const previous = document.createElement('button');
      previous.type = 'button';
      previous.textContent = 'Mais recentes';
      previous.disabled = page === 0;
      previous.addEventListener('click', () => showResults(results, count, page - 1));
      const status = document.createElement('span');
      status.textContent = `${start + 1}–${Math.min(start + RESULTS_PER_PAGE, count)} de ${count}`;
      const next = document.createElement('button');
      next.type = 'button';
      next.textContent = 'Mais antigos';
      next.disabled = page >= pageCount - 1;
      next.addEventListener('click', () => showResults(results, count, page + 1));
      navigation.append(previous, status, next);
      resultsArea.appendChild(navigation);
    }
  }

  function showMessage(message, className) {
    resultsArea.replaceChildren();
    const status = document.createElement('div');
    status.className = className;
    status.setAttribute('role', className === 'chat-search-error' ? 'alert' : 'status');
    status.textContent = message;
    resultsArea.appendChild(status);
    if (className === 'chat-search-error') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'chat-search-retry';
      retry.textContent = 'Tentar novamente';
      retry.addEventListener('click', () => {
        completedQuery = '';
        scheduleSearch();
      });
      resultsArea.appendChild(retry);
    }
  }

  function showEmpty() {
    while (resultsArea.firstChild) resultsArea.removeChild(resultsArea.firstChild);
  }

  function scheduleSearch() {
    clearTimeout(debounceTimer);
    const query = input.value.trim();
    clearBtn.style.display = query.length > 0 ? '' : 'none';
    if (query === completedQuery) return;

    searchVersion++;
    activeController?.abort();
    activeController = null;
    if (query.length < 2) {
      completedQuery = '';
      showEmpty();
      return;
    }

    completedQuery = '';
    const version = searchVersion;
    showMessage('Preparando pesquisa…', 'chat-search-loading');
    debounceTimer = setTimeout(() => {
      if (version !== searchVersion) return;
      const controller = new AbortController();
      activeController = controller;
      showMessage('Pesquisando mensagens…', 'chat-search-loading');
      doSearch(query, version, controller);
    }, DEBOUNCE_MS);
  }

  function highlightMatch(content, start, end) {
    const before = escapeHtml(content.slice(0, start));
    const match = escapeHtml(content.slice(start, end));
    const after = escapeHtml(content.slice(end));
    return `${before}<mark class="search-highlight">${match}</mark>${after}`;
  }

  input.addEventListener('input', scheduleSearch);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (calendarEl) closeCalendar();
      else { destroy(); if (onClose) onClose(); }
    }
  });

  mainArea.appendChild(drawer);
  requestAnimationFrame(() => { drawer.classList.add('open'); input.focus(); });

  function destroy() {
    clearTimeout(debounceTimer);
    searchVersion++;
    activeController?.abort();
    closeCalendar();
    drawer.remove();
    document.removeEventListener('keydown', onEscKey);
    document.removeEventListener('pointerdown', onOutsidePointer);
  }

  function onEscKey(e) {
    if (e.key === 'Escape') {
      if (calendarEl) closeCalendar();
      else { destroy(); if (onClose) onClose(); }
    }
  }

  function onOutsidePointer(e) {
    if (calendarEl && !drawer.contains(e.target)) closeCalendar();
  }
  document.addEventListener('keydown', onEscKey);
  document.addEventListener('pointerdown', onOutsidePointer);

  return { element: drawer, destroy };
}

export function buildCalendar(dateIndex = [], onSelect = () => {}, selectedDate = null) {
  const datedEntries = dateIndex.filter(d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date));
  const partialEntries = dateIndex.filter(d => d && /^\d{4}(?:-\d{2})?$/.test(d.date));
  const availableDates = new Set(datedEntries.map(d => d.date));
  const sortedDates = datedEntries.map(d => d.date).sort();
  const el = document.createElement('div');
  el.className = 'chat-calendar';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Pesquisar por data');

  if (sortedDates.length === 0 && partialEntries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chat-calendar-empty';
    empty.textContent = 'Nenhuma data disponível';
    el.appendChild(empty);
    return el;
  }

  if (sortedDates.length === 0) {
    appendPartialDatePicker(el, partialEntries, onSelect);
    return el;
  }

  const firstChatDate = sortedDates[0];
  const lastChatDate = sortedDates[sortedDates.length - 1];
  const [firstY, firstM] = firstChatDate.split('-').map(Number);
  const [lastY, lastM] = lastChatDate.split('-').map(Number);
  let year = lastY;
  let month = lastM - 1;

  function render() {
    while (el.firstChild) el.removeChild(el.firstChild);

    const beforeMin = (year < firstY || (year === firstY && month < firstM - 1));
    const afterMax = (year > lastY || (year === lastY && month > lastM - 1));
    if (beforeMin) { year = firstY; month = firstM - 1; }
    if (afterMax) { year = lastY; month = lastM - 1; }
    const atMinMonth = (year === firstY && month === firstM - 1);
    const atMaxMonth = (year === lastY && month === lastM - 1);

    const nav = document.createElement('div');
    nav.className = 'chat-calendar-nav';

    const prevBtn = document.createElement('button');
    prevBtn.textContent = '‹';
    prevBtn.className = 'chat-calendar-nav-btn';
    if (atMinMonth) {
      prevBtn.classList.add('disabled');
      prevBtn.disabled = true;
    } else {
      prevBtn.addEventListener('click', (e) => { e.stopPropagation(); month--; if (month < 0) { month = 11; year--; } render(); });
    }

    const nextBtn = document.createElement('button');
    nextBtn.textContent = '›';
    nextBtn.className = 'chat-calendar-nav-btn';
    if (atMaxMonth) {
      nextBtn.classList.add('disabled');
      nextBtn.disabled = true;
    } else {
      nextBtn.addEventListener('click', (e) => { e.stopPropagation(); month++; if (month > 11) { month = 0; year++; } render(); });
    }

    const monthNames = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const label = document.createElement('span');
    label.className = 'chat-calendar-label';
    label.id = 'chat-calendar-month';
    label.textContent = `${monthNames[month]} ${year}`;
    el.setAttribute('aria-labelledby', label.id);

    nav.appendChild(prevBtn);
    nav.appendChild(label);

    const jump = document.createElement('select');
    jump.className = 'chat-calendar-jump';
    jump.setAttribute('aria-label', 'Ir para mês');
    for (let cursor = new Date(firstY, firstM - 1, 1);
      cursor <= new Date(lastY, lastM - 1, 1);
      cursor.setMonth(cursor.getMonth() + 1)) {
      const option = document.createElement('option');
      option.value = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      option.textContent = `${monthNames[cursor.getMonth()]} ${cursor.getFullYear()}`;
      option.selected = cursor.getFullYear() === year && cursor.getMonth() === month;
      jump.appendChild(option);
    }
    jump.addEventListener('change', () => {
      [year, month] = jump.value.split('-').map(Number);
      month -= 1;
      render();
    });
    nav.appendChild(jump);
    nav.appendChild(nextBtn);
    el.appendChild(nav);

    const dayHeaders = document.createElement('div');
    dayHeaders.className = 'chat-calendar-grid';
    for (const d of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']) {
      const hd = document.createElement('span');
      hd.className = 'chat-calendar-header';
      hd.textContent = d;
      dayHeaders.appendChild(hd);
    }
    el.appendChild(dayHeaders);

    const grid = document.createElement('div');
    grid.className = 'chat-calendar-grid';

    const firstDay = new Date(year, month, 1);
    let startDay = firstDay.getDay() - 1;
    if (startDay < 0) startDay = 6;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < startDay; i++) {
      const empty = document.createElement('span');
      empty.className = 'chat-calendar-day empty';
      grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cell = document.createElement('button');
      cell.className = 'chat-calendar-day';
      cell.textContent = d;
      cell.setAttribute('aria-label', `${d} de ${monthNames[month]} de ${year}`);

      if (availableDates.has(dateStr)) {
        cell.classList.add('has-messages');
        if (dateStr === selectedDate) {
          cell.classList.add('selected');
          cell.setAttribute('aria-pressed', 'true');
        } else {
          cell.setAttribute('aria-pressed', 'false');
        }
        cell.addEventListener('click', (e) => { e.stopPropagation(); onSelect(dateStr); });
      } else {
        cell.classList.add('disabled');
        cell.disabled = true;
      }

      grid.appendChild(cell);
    }
    el.appendChild(grid);
    if (partialEntries.length > 0) appendPartialDatePicker(el, partialEntries, onSelect);
  }

  render();
  return el;
}

function appendPartialDatePicker(container, entries, onSelect) {
  const wrapper = document.createElement('div');
  wrapper.className = 'chat-calendar-partial';
  const label = document.createElement('label');
  label.textContent = 'Período sem dia exato';
  const select = document.createElement('select');
  select.className = 'chat-calendar-partial-select';
  select.setAttribute('aria-label', 'Selecionar período parcial');
  for (const entry of entries) {
    const option = document.createElement('option');
    option.value = entry.date;
    option.textContent = entry.date.length === 4
      ? entry.date
      : `${formatDateShort(entry.date)} · dia não informado`;
    select.appendChild(option);
  }
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'chat-calendar-partial-go';
  go.textContent = 'Ir';
  go.addEventListener('click', event => {
    event.stopPropagation();
    onSelect(select.value);
  });
  label.appendChild(select);
  wrapper.append(label, go);
  container.appendChild(wrapper);
}
