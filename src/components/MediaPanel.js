import { defaultAvatarSvg } from '../lib/avatar.js';
import { renderLinkMessage } from './LinkPreview.js';

const ICON_CLOSE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m18 6-12 12M6 6l12 12"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="m8 5 11 7-11 7V5Z"/></svg>';

const labels = { image: 'Mídias', video: 'Mídias', document: 'Documentos', link: 'Links', location: 'Localizações' };
const tabs = [
  { id: 'media', label: 'Mídias', kinds: ['image', 'video'] },
  { id: 'document', label: 'Documentos', kinds: ['document'] },
  { id: 'link', label: 'Links', kinds: ['link'] },
  { id: 'location', label: 'Localizações', kinds: ['location'] },
];

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

function dateLabel(item) {
  const value = item.date || item.timestamp?.slice(0, 10);
  if (!value) return 'Sem data';
  return dateFormatter.format(new Date(`${value}T12:00:00`));
}

function mediaUrl(item) {
  return item.path ? `/media/${item.path.replace(/^\/+/, '')}` : '';
}

function renderPreview(item) {
  const frame = document.createElement('div');
  frame.className = `media-tile-preview media-tile-${item.type}`;
  const url = mediaUrl(item);

  if (url && item.type === 'image') {
    const image = document.createElement('img');
    image.src = url;
    image.alt = item.caption || 'Foto compartilhada';
    image.loading = 'lazy';
    frame.appendChild(image);
  } else if (url && item.type === 'video') {
    const video = document.createElement('video');
    video.src = url;
    video.preload = 'metadata';
    video.muted = true;
    frame.appendChild(video);
    const play = document.createElement('span');
    play.className = 'media-tile-play';
    play.innerHTML = ICON_PLAY;
    frame.appendChild(play);
  } else {
    const status = document.createElement('span');
    status.className = 'media-tile-unavailable';
    status.textContent = item.path
      ? 'Arquivo indisponível'
      : (item.type === 'link'
        ? 'Link compartilhado'
        : (item.type === 'location' ? 'Localização compartilhada' : 'Mídia sem arquivo'));
    frame.appendChild(status);
  }
  return frame;
}

function renderViewer(container, items, index, onOpenMessage) {
  let current = index;
  const overlay = document.createElement('div');
  overlay.className = 'media-viewer';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Visualizador de mídia');
  overlay.innerHTML = `
    <div class="media-viewer-bar">
      <button class="media-viewer-close" aria-label="Fechar">${ICON_CLOSE}</button>
      <span class="media-viewer-title"></span>
      <span class="media-viewer-count"></span>
    </div>
    <div class="media-viewer-stage">
      <button class="media-viewer-nav media-viewer-prev" aria-label="Mídia anterior">‹</button>
      <div class="media-viewer-content"></div>
      <button class="media-viewer-nav media-viewer-next" aria-label="Próxima mídia">›</button>
    </div>
    <div class="media-viewer-footer">
      <span class="media-viewer-caption"></span>
      <button class="media-viewer-message" type="button">Abrir mensagem</button>
    </div>`;

  const content = overlay.querySelector('.media-viewer-content');
  const title = overlay.querySelector('.media-viewer-title');
  const count = overlay.querySelector('.media-viewer-count');
  const caption = overlay.querySelector('.media-viewer-caption');
  const openMessage = overlay.querySelector('.media-viewer-message');

  function update() {
    const item = items[current];
    content.replaceChildren(renderPreview(item));
    title.textContent = item.conversation_name || labels[item.type] || 'Mídia';
    count.textContent = `${current + 1} de ${items.length}`;
    caption.textContent = item.caption || dateLabel(item);
    const canOpen = item.conversation_id && item.message_id;
    openMessage.hidden = !canOpen;
    if (canOpen) openMessage.onclick = () => onOpenMessage(item.conversation_id, item.message_id);
  }

  const close = () => {
    document.removeEventListener('keydown', overlay._onKeydown);
    overlay.remove();
  };
  overlay.querySelector('.media-viewer-close').onclick = close;
  overlay.querySelector('.media-viewer-prev').onclick = () => { current = (current - 1 + items.length) % items.length; update(); };
  overlay.querySelector('.media-viewer-next').onclick = () => { current = (current + 1) % items.length; update(); };
  overlay.onclick = (event) => { if (event.target === overlay) close(); };
  overlay._onKeydown = (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowLeft') overlay.querySelector('.media-viewer-prev').click();
    if (event.key === 'ArrowRight') overlay.querySelector('.media-viewer-next').click();
  };
  document.addEventListener('keydown', overlay._onKeydown);
  update();
  container.appendChild(overlay);
  return overlay;
}

function renderMessageAvatar(item, avatarForItem, resolveAvatar, size = 36) {
  const avatar = document.createElement('span');
  avatar.className = 'media-link-message-avatar';
  const fallback = avatarForItem(item);
  if (fallback) {
    const image = document.createElement('img');
    image.src = fallback;
    image.alt = '';
    image.loading = 'lazy';
    avatar.appendChild(image);
  } else {
    avatar.innerHTML = defaultAvatarSvg(item.sender || item.conversation_id, size);
  }
  if (resolveAvatar && item.conversation_id) {
    Promise.resolve(resolveAvatar(item)).then(src => {
      if (!src || !avatar.isConnected) return;
      const image = document.createElement('img');
      image.src = src;
      image.alt = '';
      image.loading = 'lazy';
      avatar.replaceChildren(image);
    }).catch(error => {
      console.error(`Failed to load profile photo for ${item.conversation_id}:`, error);
    });
  }
  return avatar;
}

function renderMessageList(content, items, tab, onOpenMessage, {
  avatarForItem = () => null,
  resolveAvatar = null,
} = {}) {
  if (tab.id === 'link') {
    for (const item of items) {
      const article = document.createElement('article');
      article.className = 'media-link-message';

      const origin = document.createElement('button');
      origin.className = 'media-link-message-origin';
      origin.type = 'button';
      origin.setAttribute('aria-label', `Abrir mensagem de ${item.sender || 'contato'} em ${item.conversation_name || 'conversa'}`);
      const avatar = renderMessageAvatar(item, avatarForItem, resolveAvatar);
      const originText = document.createElement('span');
      originText.className = 'media-link-message-origin-text';
      const sender = item.sender === item.owner ? 'Você' : item.sender || 'Desconhecido';
      const recipient = item.is_group
        ? item.conversation_name || 'grupo'
        : item.sender === item.owner ? item.conversation_name || 'contato' : 'Você';
      const participants = document.createElement('span');
      participants.className = 'media-link-message-participants';
      participants.textContent = `${sender} > ${recipient}`;
      const time = document.createElement('time');
      time.className = 'media-link-message-time';
      time.textContent = item.time?.slice(0, 5) || item.timestamp?.slice(11, 16) || '';
      originText.append(participants, time);
      origin.append(avatar, originText);
      origin.addEventListener('click', () => {
        const messageId = item.message_id ?? item.id;
        if (item.conversation_id && messageId != null) {
          onOpenMessage(item.conversation_id, messageId);
        }
      });

      const message = document.createElement('div');
      message.className = 'media-link-message-content chat-msg-content';
      message.appendChild(renderLinkMessage(item));
      article.append(origin, message);
      content.appendChild(article);
    }
    return;
  }

  const columns = tab.id === 'location'
    ? ['Localização', 'Endereço', 'Enviado por']
    : (tab.id === 'link'
      ? ['Link', 'Resumo', 'Enviado por']
      : ['Documento', 'Legenda', 'Enviado por']);
  const header = document.createElement('div');
  header.className = 'media-record-header';
  for (const label of columns) {
    const cell = document.createElement('span');
    cell.textContent = label;
    header.appendChild(cell);
  }
  content.appendChild(header);

  const grouped = new Map();
  for (const item of items) {
    const key = item.date || item.timestamp?.slice(0, 10) || 'unknown';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  }

  for (const group of grouped.values()) {
    const heading = document.createElement('h2');
    heading.className = 'media-date-heading';
    heading.textContent = dateLabel(group[0]);
    content.appendChild(heading);

    for (const item of group) {
      const row = document.createElement('button');
      row.className = 'media-record-row';
      row.type = 'button';
      row.setAttribute('aria-label', `${tab.label}: ${item.locationName || item.attachment || 'Localização'}`);

      const title = document.createElement('span');
      title.className = 'media-record-title';
      title.textContent = tab.id === 'location'
        ? (item.locationName || 'Localização')
        : (item.attachment || 'Documento');

      const description = document.createElement('span');
      description.className = 'media-record-description';
      if (tab.id === 'document') {
        let documentContent = (item.content || '').replace(/^\[anexo\]\s*/i, '');
        if (item.attachment && documentContent.startsWith(item.attachment)) {
          documentContent = documentContent.slice(item.attachment.length);
        }
        description.textContent = documentContent
          .replace(/^\s*[—-]\s*/, '')
          .trim() || 'Sem legenda';
      } else if (tab.id === 'location') {
        description.textContent = item.locationAddress
          || (item.latitude != null && item.longitude != null
            ? `${item.latitude}, ${item.longitude}`
            : item.content || 'Coordenadas ou local não informado');
      } else {
        description.textContent = item.linkDescription || item.linkHost || item.url || 'Sem legenda';
      }

      const sender = document.createElement('span');
      sender.className = 'media-record-sender';
      const senderName = item.sender === item.owner ? 'Você' : item.sender || 'Desconhecido';
      const avatar = renderMessageAvatar(item, avatarForItem, resolveAvatar, 28);
      avatar.classList.add('media-record-sender-avatar');
      const senderText = document.createElement('span');
      senderText.textContent = `${senderName} · ${item.conversation_name || ''} · ${item.timestamp ? new Date(item.timestamp).toLocaleString('pt-BR') : dateLabel(item)}`;
      sender.append(avatar, senderText);

      row.append(title, description, sender);
      row.addEventListener('click', () => {
        const messageId = item.message_id ?? item.id;
        if (item.conversation_id && messageId != null) {
          onOpenMessage(item.conversation_id, messageId);
        }
      });
      content.appendChild(row);
    }
  }
}

export function renderMediaPanel({
  items = [],
  onOpenMessage = () => {},
  onLoadItems = null,
  conversation = null,
  onClose = null,
  initialTab = conversation ? 'link' : 'media',
  avatarForItem = () => null,
  resolveAvatar = null,
} = {}) {
  const panel = document.createElement('section');
  panel.className = `media-panel${conversation ? ' media-panel--contact' : ''}`;
  panel.setAttribute('aria-label', 'Mídias');

  const header = document.createElement('header');
  header.className = 'media-panel-header';
  if (conversation) {
    const close = document.createElement('button');
    close.className = 'media-panel-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Voltar para informações do contato');
    close.textContent = '‹';
    close.addEventListener('click', () => onClose?.());
    const title = document.createElement('div');
    const heading = document.createElement('h1');
    heading.textContent = 'Mídias, links, documentos e localizações';
    const subtitle = document.createElement('p');
    subtitle.textContent = conversation.contact || conversation.id;
    title.append(heading, subtitle);
    header.append(close, title);
  } else {
    header.innerHTML = '<div><h1>Mídia</h1><p>Mídias de todas as conversas</p></div>';
  }
  panel.appendChild(header);

  const tabBar = document.createElement('nav');
  tabBar.className = 'media-tabs';
  tabBar.setAttribute('role', 'tablist');
  const content = document.createElement('div');
  content.className = 'media-panel-content';
  let activeTab = initialTab;
  const loadedTabs = new Set(conversation ? [] : ['media']);
  const loadingTabs = new Set();
  const tabErrors = new Map();
  const loadedItemsByTab = new Map();

  function renderTab() {
    content.replaceChildren();
    const tab = tabs.find(entry => entry.id === activeTab);
    if (loadingTabs.has(tab.id)) {
      const status = document.createElement('p');
      status.className = 'media-empty';
      status.setAttribute('role', 'status');
      status.textContent = 'Carregando mensagens...';
      content.appendChild(status);
      return;
    }
    if (tabErrors.has(tab.id)) {
      const error = document.createElement('p');
      error.className = 'media-empty media-error';
      error.setAttribute('role', 'alert');
      error.textContent = `Não foi possível carregar ${tab.label.toLocaleLowerCase('pt-BR')}. Tente novamente.`;
      content.appendChild(error);
      return;
    }

    const source = loadedTabs.has(tab.id)
      ? loadedItemsByTab.get(tab.id) || items
      : !onLoadItems ? items : [];
    const visible = source.filter(item => tab.kinds.includes(item.type));
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'media-empty';
      empty.textContent = 'Nenhum conteúdo disponível nesta seção.';
      content.appendChild(empty);
      return;
    }
    if (tab.id !== 'media') {
      renderMessageList(content, visible, tab, onOpenMessage, { avatarForItem, resolveAvatar });
      return;
    }

    const grouped = new Map();
    for (const item of visible) {
      const key = item.date || item.timestamp?.slice(0, 10) || 'unknown';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    }
    for (const group of grouped.values()) {
      const heading = document.createElement('h2');
      heading.className = 'media-date-heading';
      heading.textContent = dateLabel(group[0]);
      content.appendChild(heading);
      const grid = document.createElement('div');
      grid.className = 'media-grid';
      group.forEach((item) => {
        const tile = document.createElement('button');
        tile.className = 'media-tile';
        tile.type = 'button';
        tile.setAttribute('aria-label', item.caption || `${labels[item.type] || 'Mídia'} de ${dateLabel(item)}`);
        tile.appendChild(renderPreview(item));
        if (item.caption) {
          const captionEl = document.createElement('span');
          captionEl.className = 'media-tile-caption';
          captionEl.textContent = item.caption;
          tile.appendChild(captionEl);
        }
        tile.onclick = () => renderViewer(panel, visible, visible.indexOf(item), onOpenMessage);
        grid.appendChild(tile);
      });
      content.appendChild(grid);
    }
  }

  function loadTab(tabId) {
    const tab = tabs.find(entry => entry.id === tabId);
    if (!tab || !onLoadItems || loadedTabs.has(tab.id) || loadingTabs.has(tab.id)) return;
    tabErrors.delete(tab.id);
    loadingTabs.add(tab.id);
    renderTab();
    Promise.resolve(onLoadItems(tab.id)).then((loadedItems) => {
      loadedItemsByTab.set(tab.id, loadedItems);
      loadedTabs.add(tab.id);
    }).catch((error) => {
      console.error(`Failed to load ${tab.id} messages:`, error);
      tabErrors.set(tab.id, error);
    }).finally(() => {
      loadingTabs.delete(tab.id);
      if (activeTab === tab.id) renderTab();
    });
  }

  for (const tab of tabs) {
    const button = document.createElement('button');
    button.className = 'media-tab';
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(tab.id === activeTab));
    button.setAttribute('aria-controls', 'media-panel-content');
    button.textContent = tab.label;
    button.dataset.tab = tab.id;
    button.onclick = () => {
      activeTab = tab.id;
      tabBar.querySelectorAll('.media-tab').forEach(el => {
        el.classList.toggle('active', el === button);
        el.setAttribute('aria-selected', String(el === button));
      });
      loadTab(tab.id);
      renderTab();
    };
    tabBar.appendChild(button);
  }
  tabBar.querySelector('.media-tab').classList.add('active');
  panel.appendChild(tabBar);
  content.id = 'media-panel-content';
  panel.appendChild(content);
  if (conversation) loadTab(activeTab);
  renderTab();
  return panel;
}