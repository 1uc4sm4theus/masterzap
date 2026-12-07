// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { showContactInfo } from '../../src/components/ContactInfo.js';

vi.mock('../../src/lib/profile-photos.js', () => ({
  getProfilePhotoUrl: vi.fn().mockResolvedValue(null),
  saveProfilePhoto: vi.fn(),
}));

describe('contact source section', () => {
  it('uses the profile avatar to choose a photo without a separate action button', () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    const mainArea = document.createElement('main');
    const drawer = showContactInfo(mainArea, {
      id: 'source-chat',
      contact: 'Contato',
      participants: ['Contato', 'DV'],
      total_messages: 1,
    }, { onPhotoChange: vi.fn() });
    const avatar = drawer.element.querySelector('.contact-info-avatar');
    const fileInput = drawer.element.querySelector('input[type="file"]');
    const openFilePicker = vi.spyOn(fileInput, 'click');

    expect(avatar.tagName).toBe('BUTTON');
    expect(avatar.getAttribute('aria-label')).toBe('Alterar foto de perfil');
    expect(drawer.element.textContent).not.toContain('Alterar foto');
    expect(drawer.element.textContent).not.toContain('Remover foto');
    avatar.click();
    expect(openFilePicker).toHaveBeenCalledOnce();

    drawer.destroy();
    vi.unstubAllGlobals();
  });

  it('opens the conversation media panel and includes link counts', () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    const onMedia = vi.fn();
    const mainArea = document.createElement('main');
    const drawer = showContactInfo(mainArea, {
      id: 'source-chat',
      contact: 'Contato',
      participants: ['Contato', 'DV'],
      total_messages: 1,
    }, {
      mediaCounts: { images: 2, videos: 1, documents: 3, links: 4 },
      onMedia,
    });

    const mediaButton = [...drawer.element.querySelectorAll('.contact-info-action-item')]
      .find(button => button.textContent.includes('Mídias, links, documentos e localizações'));
    expect(mediaButton.tagName).toBe('BUTTON');
    expect(mediaButton.textContent).toContain('10');
    mediaButton.click();
    expect(onMedia).toHaveBeenCalledOnce();
    drawer.destroy();
    vi.unstubAllGlobals();
  });

  it('shows conversation provenance in the source section', () => {
    vi.stubGlobal('requestAnimationFrame', callback => callback());
    const mainArea = document.createElement('main');
    const drawer = showContactInfo(mainArea, {
      id: 'source-chat',
      contact: 'Contato',
      participants: ['Contato', 'DV'],
      total_messages: 1,
      source: 'Transcrição da perícia',
      source_detail: { how: 'Extraída do aparelho apreendido.' },
    });

    expect(drawer.element.querySelector('#contact-info-source').textContent)
      .toContain('Transcrição da perícia');
    expect(drawer.element.querySelector('#contact-info-source').textContent)
      .toContain('Extraída do aparelho apreendido.');
    drawer.destroy();
    vi.unstubAllGlobals();
  });
});
