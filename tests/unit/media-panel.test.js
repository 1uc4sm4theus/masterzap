import { describe, expect, it, vi } from 'vitest';
import { renderMediaPanel } from '../../src/components/MediaPanel.js';

describe('global media panel', () => {
  it('loads and lists document messages, opening the source message when selected', async () => {
    const onOpenMessage = vi.fn();
    const onLoadItems = vi.fn().mockResolvedValue([
      {
        type: 'document',
        attachment: 'relatorio.pdf',
        content: '[anexo] relatorio.pdf — Relatório mensal',
        conversation_id: 'angelo-silva',
        message_id: 42,
        conversation_name: 'Angelo Silva',
        sender: 'DV',
        owner: 'DV',
        date: '2025-04-03',
        timestamp: '2025-04-03T07:34:48',
      },
      { type: 'link', url: 'https://example.com', message_id: 43 },
    ]);
    const panel = renderMediaPanel({ onLoadItems, onOpenMessage });
    document.body.appendChild(panel);

    panel.querySelector('[data-tab="document"]').click();

    const row = await vi.waitFor(() => {
      const result = panel.querySelector('.media-record-row');
      expect(result).not.toBeNull();
      return result;
    });
    expect(onLoadItems).toHaveBeenCalledWith('document');
    expect(row.textContent).toContain('relatorio.pdf');
    expect(row.textContent).toContain('Relatório mensal');
    expect(row.textContent).toContain('Você');

    row.click();
    expect(onOpenMessage).toHaveBeenCalledWith('angelo-silva', 42);
    panel.remove();
  });

  it('renders link messages with conversation context and opens their source', async () => {
    const onOpenMessage = vi.fn();
    const onLoadItems = vi.fn().mockResolvedValue([
      {
        type: 'link',
        content: 'https://example.com/artigo [Artigo de exemplo]\nResumo do artigo',
        conversation_id: 'angelo-silva',
        message_id: 43,
        conversation_name: 'Angelo Silva',
        sender: 'Angelo Silva',
        owner: 'DV',
        date: '2025-04-03',
        timestamp: '2025-04-03T07:35:55',
      },
      {
        type: 'link',
        content: 'Confira este link: https://example.com/noticia',
        urls: ['https://example.com/noticia'],
        conversation_id: 'angelo-silva',
        message_id: 44,
        conversation_name: 'Angelo Silva',
        sender: 'DV',
        owner: 'DV',
        date: '2025-04-02',
      },
      { type: 'document', attachment: 'outro.pdf' },
    ]);
    const panel = renderMediaPanel({ onLoadItems, onOpenMessage });
    document.body.appendChild(panel);

    panel.querySelector('[data-tab="link"]').click();

    const article = await vi.waitFor(() => {
      const result = panel.querySelector('.media-link-message');
      expect(result).not.toBeNull();
      return result;
    });
    expect(onLoadItems).toHaveBeenCalledWith('link');
    expect(article.querySelector('.media-link-message-participants').textContent)
      .toBe('Angelo Silva > Você');
    expect(article.querySelector('.chat-link-title').textContent).toBe('Artigo de exemplo');
    expect(article.querySelector('.chat-link-desc').textContent).toBe('Resumo do artigo');
    article.querySelector('.media-link-message-origin').click();
    expect(onOpenMessage).toHaveBeenCalledWith('angelo-silva', 43);
    const urlCard = panel.querySelectorAll('.chat-link-card')[1];
    expect(urlCard.getAttribute('href')).toBe('https://example.com/noticia');
    expect(panel.querySelectorAll('.media-link-message')).toHaveLength(2);
    panel.remove();
  });

  it('lists locations and opens their source message', async () => {
    const onOpenMessage = vi.fn();
    const onLoadItems = vi.fn().mockResolvedValue([
      {
        type: 'location',
        locationName: 'Villa Ohana',
        locationAddress: 'Lotissement Cricket Nº 7',
        latitude: 17.901472,
        longitude: -62.829723,
        mapUrl: 'https://www.google.com/maps?q=17.901472,-62.829723',
        conversation_id: 'martha-graeff',
        message_id: 43252,
        conversation_name: 'Martha Graeff',
        sender: 'DV',
        owner: 'DV',
        date: '2025-01-30',
        timestamp: '2025-01-30T12:43:10',
      },
    ]);
    const panel = renderMediaPanel({ onLoadItems, onOpenMessage });
    document.body.appendChild(panel);

    panel.querySelector('[data-tab="location"]').click();

    const row = await vi.waitFor(() => {
      const result = panel.querySelector('.media-record-row');
      expect(result).not.toBeNull();
      return result;
    });
    expect(onLoadItems).toHaveBeenCalledWith('location');
    expect(row.textContent).toContain('Villa Ohana');
    expect(row.textContent).toContain('Lotissement Cricket Nº 7');
    expect(row.textContent).toContain('Você');

    row.click();
    expect(onOpenMessage).toHaveBeenCalledWith('martha-graeff', 43252);
    panel.remove();
  });
});
