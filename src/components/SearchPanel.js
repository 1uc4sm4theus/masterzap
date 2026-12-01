/**
 * SearchPanel — renders matching conversations first, followed by matching messages.
 */
import { escapeHtml, formatDateShort } from '../lib/utils.js';
import { defaultAvatarSvg } from '../lib/avatar.js';
import { loadSearchIndex, normalize, searchIndexAsync } from '../lib/search.js';
import { isFavoriteMessageSaved, loadFavoriteMessages } from '../lib/favorites.js';

const DEBOUNCE_MS = 200;
const MESSAGE_PAGE_SIZE = 50;
const MAX_INDEX_SEARCHES = 8;

/**
 * Attach search behavior to the sidebar.
 * @param {HTMLElement} sidebar
 * @param {Array} conversations
 * @param {object} callbacks
 * @param {function} callbacks.onResultClick - (conversationId, messageId, date) => void
 * @param {function} callbacks.onConversationClick - (conversationId) => void
 * @returns {{ destroy: function }}
 */
export function attachSearch(sidebar, conversations, { onResultClick, onConversationClick }) {
  const input = sidebar.querySelector('.sidebar-search-input');
  const listContainer = sidebar.querySelector('.conversation-list');

  let resultsEl = null;
  let debounceTimer = null;
  let lastQuery = '';
  let searchVersion = 0;
  let activeController = null;
  let destroyed = false;
  const indexCache = new Map();
  const pendingIndexes = new Map();

  function getIndex(conversationId) {
    if (indexCache.has(conversationId)) return Promise.resolve(indexCache.get(conversationId));
    if (pendingIndexes.has(conversationId)) return pendingIndexes.get(conversationId);

    const request = loadSearchIndex(conversationId, '/data', { activate: false })
      .then(index => {
        if (!destroyed) indexCache.set(conversationId, index);
        return index;
      })
      .finally(() => pendingIndexes.delete(conversationId));
    pendingIndexes.set(conversationId, request);
    return request;
  }

  function ensureResults() {
    if (resultsEl) return resultsEl;

    resultsEl = document.createElement('div');
    resultsEl.className = 'search-results';
    resultsEl.setAttribute('role', 'region');
    resultsEl.setAttribute('aria-label', 'Resultados da pesquisa');
    listContainer.style.display = 'none';
    listContainer.parentNode.insertBefore(resultsEl, listContainer.nextSibling);
    return resultsEl;
  }

  function renderResults(conversationMatches, messageResults, {
    loading = false,
    failedCount = 0,
    messageCount = null,
    page = 0,
    loadingLabel = 'Pesquisando mensagens…',
  } = {}) {
    const container = ensureResults();
    container.replaceChildren();

    if (conversationMatches.length > 0) {
      const section = createSection('Conversas');
      for (const conversation of conversationMatches) {
        section.appendChild(createConversationResult(conversation));
      }
      container.appendChild(section);
    }

    if (messageResults.length > 0 || loading || messageCount > 0) {
      const countLabel = messageCount === null
        ? null
        : `${messageCount} resultado${messageCount === 1 ? '' : 's'} encontrado${messageCount === 1 ? '' : 's'}`;
      const section = createSection('Mensagens', countLabel);
      const favorites = loadFavoriteMessages();
      const pageStart = page * MESSAGE_PAGE_SIZE;
      for (const result of messageResults.slice(pageStart, pageStart + MESSAGE_PAGE_SIZE)) {
        section.appendChild(createMessageResult(result, favorites));
      }
      if (loading) {
        const status = document.createElement('div');
        status.className = 'search-status';
        status.setAttribute('role', 'status');
        status.textContent = loadingLabel;
        section.appendChild(status);
      }
      if (!loading && messageCount > MESSAGE_PAGE_SIZE) {
        const pageCount = Math.ceil(messageCount / MESSAGE_PAGE_SIZE);
        const pagination = document.createElement('nav');
        pagination.className = 'search-pagination';
        pagination.setAttribute('aria-label', 'Paginação dos resultados');
        const previous = document.createElement('button');
        previous.type = 'button';
        previous.textContent = 'Mais recentes';
        previous.disabled = page === 0;
        previous.addEventListener('click', () => renderResults(conversationMatches, messageResults, {
          failedCount,
          messageCount,
          page: page - 1,
        }));
        const pageLabel = document.createElement('span');
        const firstResult = pageStart + 1;
        const lastResult = Math.min(pageStart + MESSAGE_PAGE_SIZE, messageCount);
        pageLabel.textContent = `Exibindo ${firstResult}–${lastResult} de ${messageCount}`;
        const next = document.createElement('button');
        next.type = 'button';
        next.textContent = 'Mais antigos';
        next.disabled = page >= pageCount - 1;
        next.addEventListener('click', () => renderResults(conversationMatches, messageResults, {
          failedCount,
          messageCount,
          page: page + 1,
        }));
        pagination.append(previous, pageLabel, next);
        section.appendChild(pagination);
      }
      container.appendChild(section);
    }

    if (failedCount > 0) {
      const status = document.createElement('div');
      status.className = 'search-status search-status--error';
      status.textContent = `Não foi possível pesquisar em ${failedCount} conversa${failedCount === 1 ? '' : 's'}.`;
      container.appendChild(status);
      if (!loading) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'search-retry';
        retry.textContent = 'Tentar novamente';
        retry.addEventListener('click', () => {
          lastQuery = '';
          onInputDebounced();
        });
        container.appendChild(retry);
      }
    }

    if (!loading && conversationMatches.length === 0 && messageResults.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = 'Nenhuma mensagem encontrada';
      container.appendChild(empty);
    }
  }

  function createSection(title, countLabel = null) {
    const section = document.createElement('section');
    section.className = 'search-results-section';

    const heading = document.createElement('h2');
    heading.className = 'search-results-heading';
    heading.textContent = title;
    if (countLabel) {
      const count = document.createElement('span');
      count.className = 'search-results-count';
      count.textContent = countLabel;
      heading.appendChild(count);
    }
    section.appendChild(heading);
    return section;
  }

  function createConversationResult(conversation) {
    const item = document.createElement('div');
    item.className = 'search-conversation-item';
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');

    const avatar = document.createElement('div');
    avatar.className = 'search-conversation-avatar';
    if (conversation.avatar) {
      const image = document.createElement('img');
      image.src = conversation.avatar;
      image.alt = '';
      avatar.appendChild(image);
    } else {
      avatar.innerHTML = defaultAvatarSvg(conversation.id);
    }

    const content = document.createElement('div');
    content.className = 'search-conversation-content';

    const name = document.createElement('div');
    name.className = 'search-conversation-name';
    name.innerHTML = highlightMatch(conversation.displayName, conversation.matchStart, conversation.matchEnd);
    content.appendChild(name);

    const preview = conversation.last_message?.content || '';
    if (preview) {
      const previewEl = document.createElement('div');
      previewEl.className = 'search-conversation-preview';
      previewEl.textContent = preview;
      content.appendChild(previewEl);
    }

    item.append(avatar, content);
    item.addEventListener('click', () => onConversationClick(conversation.id));
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onConversationClick(conversation.id);
      }
    });
    return item;
  }

  function createMessageResult(result, favorites) {
    const item = document.createElement('div');
    item.className = 'search-result-item';
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');

    const contactEl = document.createElement('span');
    contactEl.className = 'search-result-conversation search-result-sender';
    contactEl.textContent = result.contact;

    const dateEl = document.createElement('span');
    dateEl.className = 'search-result-date';
    dateEl.textContent = formatDateShort(result.date);

    const metaEl = document.createElement('span');
    metaEl.className = 'search-result-meta';
    metaEl.append(contactEl, dateEl);
    if (result.sender === (result.owner || 'DV')) {
      const status = document.createElement('span');
      status.className = 'search-result-status';
      status.textContent = '✓✓';
      status.setAttribute('aria-label', 'Mensagem enviada');
      metaEl.appendChild(status);
    }

    if (isFavoriteMessageSaved(favorites, result.conversationId, result.id)) {
      const favorite = document.createElement('span');
      favorite.className = 'search-result-favorite';
      favorite.textContent = '★';
      favorite.setAttribute('aria-label', 'Mensagem favorita');
      metaEl.appendChild(favorite);
    }

    const topRow = document.createElement('div');
    topRow.className = 'search-result-top';
    topRow.appendChild(metaEl);

    const contentEl = document.createElement('div');
    contentEl.className = 'search-result-content';
    contentEl.innerHTML = highlightMatch(result.content, result.matchStart, result.matchEnd);

    item.setAttribute('aria-label', `${result.contact}, ${formatDateShort(result.date)}: ${result.content}`);
    item.append(topRow, contentEl);
    const openResult = () => onResultClick(result.conversationId, result.id, result.date);
    item.addEventListener('click', openResult);
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openResult();
      }
    });
    return item;
  }

  function highlightMatch(content, start, end) {
    const before = escapeHtml(content.slice(0, start));
    const match = escapeHtml(content.slice(start, end));
    const after = escapeHtml(content.slice(end));
    return `${before}<mark class="search-highlight">${match}</mark>${after}`;
  }

  function findConversationMatches(query) {
    const normalizedQuery = normalize(query);
    const matches = [];

    for (const conversation of conversations) {
      const displayName = conversation.contact
        || conversation.participants?.find(name => name !== (conversation.owner || 'DV'))
        || conversation.id;
      const normalizedName = normalize(displayName);
      const matchStart = normalizedName.indexOf(normalizedQuery);
      if (matchStart === -1) continue;

      matches.push({
        ...conversation,
        displayName,
        matchStart,
        matchEnd: matchStart + query.length,
        matchRank: matchStart === 0
          ? (normalizedName.length === normalizedQuery.length ? 0 : 1)
          : 2,
      });
    }

    return matches.sort((a, b) => a.matchRank - b.matchRank
      || a.displayName.localeCompare(b.displayName, 'pt-BR'));
  }

  async function onInput(version, query, controller) {
    const isCurrent = () => version === searchVersion
      && input.value.trim() === query
      && !controller.signal.aborted
      && !destroyed
      && resultsEl?.isConnected;
    const conversationMatches = findConversationMatches(query);
    renderResults(conversationMatches, [], { loading: true });

    const resultsByConversation = new Array(conversations.length);
    let failedCount = 0;
    let completed = 0;
    let cursor = 0;
    const conversationOrder = new Map(conversations.map((conversation, index) => [conversation.id, index]));
    const sortMessageResults = results => results.sort((a, b) => b.date.localeCompare(a.date)
      || conversationOrder.get(a.conversationId) - conversationOrder.get(b.conversationId)
      || Number(b.id) - Number(a.id));

    const searchNextConversation = async () => {
      while (isCurrent()) {
        const index = cursor++;
        if (index >= conversations.length) return;
        const conversation = conversations[index];
        try {
          const searchIndex = await getIndex(conversation.id);
          if (!isCurrent()) return;
          const match = await searchIndexAsync(searchIndex, query, {
            limit: Infinity,
            newestFirst: true,
            chunkSize: 1600,
            signal: controller.signal,
          });
          const contact = conversation.contact
            || conversation.participants?.find(name => name !== (conversation.owner || 'DV'))
            || conversation.id;
          resultsByConversation[index] = match.results.map(hit => ({
            ...hit,
            conversationId: conversation.id,
            contact,
            owner: conversation.owner,
          }));
        } catch (error) {
          if (error?.name === 'AbortError' || !isCurrent()) return;
          failedCount++;
          resultsByConversation[index] = [];
          console.error(`Failed to search conversation ${conversation.id}:`, error);
        }

        completed++;
        const progressLabel = `Pesquisadas ${completed} de ${conversations.length} conversas…`;
        if (resultsByConversation[index]?.length) {
          renderResults(conversationMatches, sortMessageResults(resultsByConversation.flat()), {
            failedCount,
            loading: true,
            loadingLabel: progressLabel,
          });
        }
        const status = resultsEl?.querySelector('.search-status');
        if (isCurrent() && status && (completed % 4 === 0 || completed === conversations.length)) {
          status.textContent = progressLabel;
        }
      }
    };

    await Promise.all(Array.from(
      { length: Math.min(MAX_INDEX_SEARCHES, conversations.length) },
      () => searchNextConversation(),
    ));
    if (!isCurrent()) return;

    const messageResults = resultsByConversation.flat();
    sortMessageResults(messageResults);
    lastQuery = query;
    renderResults(conversationMatches, messageResults, {
      failedCount,
      messageCount: messageResults.length,
    });
  }

  function hideResults() {
    if (resultsEl) {
      resultsEl.remove();
      resultsEl = null;
    }
    listContainer.style.display = '';
  }

  function onInputDebounced() {
    clearTimeout(debounceTimer);
    const query = input.value.trim();
    if (query.length >= 2 && query === lastQuery && resultsEl) return;
    const version = ++searchVersion;
    activeController?.abort();
    activeController = null;
    if (query.length < 2) {
      lastQuery = '';
      hideResults();
      return;
    }

    lastQuery = '';
    const conversationMatches = findConversationMatches(query);
    renderResults(conversationMatches, [], {
      loading: true,
      loadingLabel: 'Preparando pesquisa…',
    });
    debounceTimer = setTimeout(() => {
      if (version !== searchVersion) return;
      const controller = new AbortController();
      activeController = controller;
      onInput(version, query, controller).finally(() => {
        if (activeController === controller) activeController = null;
      });
    }, DEBOUNCE_MS);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      searchVersion++;
      activeController?.abort();
      activeController = null;
      lastQuery = '';
      clearTimeout(debounceTimer);
      input.value = '';
      hideResults();
      input.blur();
    }
  }

  input.addEventListener('input', onInputDebounced);
  input.addEventListener('keydown', onKeyDown);

  return {
    destroy() {
      destroyed = true;
      searchVersion++;
      activeController?.abort();
      activeController = null;
      clearTimeout(debounceTimer);
      hideResults();
      indexCache.clear();
      pendingIndexes.clear();
      input.removeEventListener('input', onInputDebounced);
      input.removeEventListener('keydown', onKeyDown);
    },
  };
}
