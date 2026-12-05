import { parseLink } from '../lib/media.js';

const MAP_PLACEHOLDER = '/assets/map-placeholder.jpg';

/**
 * Render a WhatsApp-style link preview and its accompanying text.
 * @param {object} msg
 * @returns {DocumentFragment}
 */
export function renderLinkMessage(msg) {
  let link = parseLink(msg.content);
  if (!link.url) {
    const urls = Array.isArray(msg.urls) ? msg.urls : [msg.urls];
    const url = urls.find(value => typeof value === 'string' && parseLink(value).url);
    if (url) {
      const parsed = parseLink(url);
      link = {
        ...parsed,
        title: msg.linkTitle || parsed.title,
        description: msg.linkDescription || (msg.content || '').replace(url, '').trim(),
      };
    }
  }
  const frag = document.createDocumentFragment();
  if (!link.url) {
    const text = document.createElement('span');
    text.textContent = msg.content || '';
    frag.appendChild(text);
    return frag;
  }

  const card = document.createElement('a');
  card.className = `chat-link-card${link.isMap ? ' is-map' : ''}`;
  card.href = link.url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';
  if (link.isMap) {
    const image = document.createElement('img');
    image.className = 'chat-link-thumb';
    image.src = MAP_PLACEHOLDER;
    image.alt = '';
    card.appendChild(image);
  }

  const body = document.createElement('div');
  body.className = 'chat-link-body';
  const title = document.createElement('span');
  title.className = 'chat-link-title';
  title.textContent = link.title || link.host;
  body.appendChild(title);
  if (link.description) {
    const description = document.createElement('span');
    description.className = 'chat-link-desc';
    description.textContent = link.description;
    body.appendChild(description);
  }
  const host = document.createElement('span');
  host.className = 'chat-link-host';
  host.textContent = link.host;
  body.appendChild(host);
  card.appendChild(body);
  frag.appendChild(card);

  const url = document.createElement('a');
  url.className = 'chat-link-url';
  url.href = link.url;
  url.target = '_blank';
  url.rel = 'noopener noreferrer';
  url.textContent = link.url;
  frag.appendChild(url);

  if (link.extra) {
    const extra = document.createElement('div');
    extra.className = 'chat-link-extra';
    extra.textContent = link.extra;
    frag.appendChild(extra);
  }
  return frag;
}
