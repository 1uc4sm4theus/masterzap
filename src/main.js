// MasterWhats — WhatsApp-like web viewer
// Entry point — initializes the app layout

import { getDataStore } from './lib/data-store.js';
import { dataUrl } from './lib/data-url.js';
import {
  isFavoriteMessageSaved,
  loadFavoriteMessages,
  toggleFavoriteMessage,
} from './lib/favorites.js';
import { HashRouter } from './lib/router.js';
import { renderSidebar, setActiveConversation } from './components/Sidebar.js';
import { renderEmptyState } from './components/EmptyState.js';
import { renderChatView } from './components/ChatView.js';
import { renderCallsPanel } from './components/CallsPanel.js';
import { attachContextMenu } from './components/ContextMenu.js';
import { attachSearch } from './components/SearchPanel.js';
import { showContactInfo } from './components/ContactInfo.js';
import { showChatSearchDrawer } from './components/ChatSearchDrawer.js';
import { showMobileSearchBar } from './components/MobileSearchBar.js';
import { renderNavRail } from './components/NavRail.js';
import { showProfileDrawer } from './components/ProfileDrawer.js';
import { showSettingsDrawer } from './components/SettingsDrawer.js';
import { loadReadConversations, markConversationRead } from './lib/read-state.js';
import { loadPinnedConversations, togglePinnedConversation } from './lib/pinned-conversations.js';
import { loadChatScrollPosition, saveChatScrollPosition } from './lib/scroll-position.js';
import { showToast } from './components/Toast.js';
import { printChat } from './lib/print.js';
import { renderPaymentsPanel } from './components/PaymentsPanel.js';
import { renderFlightsPanel } from './components/FlightsPanel.js';
import { renderChatGPTPanel } from './components/ChatGPTPanel.js';
import { renderMasterIAPanel } from './components/MasterIAPanel.js';
import { renderMediaPanel } from './components/MediaPanel.js';
import { renderSoundtrackPanel } from './components/SoundtrackPanel.js';
import { renderSoundtrackPlayer } from './components/SoundtrackPlayer.js';
import { renderFavoritesPanel } from './components/FavoritesPanel.js';
import { renderEventsPanel } from './components/EventsPanel.js';
import { exportUrl, EXPORT_ALL_URL, downloadFile } from './lib/export.js';
import { copyText } from './lib/utils.js';
import { APP_USERS, conversationsForUser } from './lib/users.js';
import { initializeTheme, toggleDarkTheme } from './lib/theme.js';
import { getProfilePhotoUrl } from './lib/profile-photos.js';
import { defaultAvatarSvg, defaultGroupAvatarSvg } from './lib/avatar.js';

// ── Active state (only one thing at a time) ──────
let activeLoader = null;
let activeContextMenu = null;
let activeContactInfo = null;
let activeChatSearch = null;
let activeProfileDrawer = null;
let activeSettingsDrawer = null;
let activeSearch = null;
let activeContactMediaPanel = null;
let pendingScrollTarget = null;
let activeScrollContainer = null;
let activeScrollHandler = null;
let scrollSaveTimer = null;
let mainAreaSavedContent = null;
let currentConversationId = null;
let sidebar = null;
let router = null;
let activeUser = APP_USERS[0];
let soundtrackPanel = null;

async function init() {
  let isDarkTheme = initializeTheme();
  const loadingScreen = document.getElementById('loading-screen');
  const app = document.getElementById('app');
  const loadStart = Date.now();

  // A pre-rendered /chat/<id> page carries the conversation as plain HTML for
  // crawlers; the app is about to draw the real thing.
  document.getElementById('prerender')?.remove();

  while (app.firstChild) app.removeChild(app.firstChild);

  const wrapper = document.createElement('div');
  wrapper.className = 'app-wrapper';

  const headerBar = document.createElement('div');
  headerBar.className = 'app-header-bar';

  const container = document.createElement('div');
  container.className = 'app-container';

  const mainArea = document.createElement('main');
  mainArea.className = 'main-area';
  mainArea.setAttribute('role', 'main');

  // Contacts with a photograph. Everyone else falls back to the generated
  // coloured avatar in lib/avatar.js, keyed by conversation id.
  const AVATARS = {
    'martha-graeff': '/assets/avatar-martha-graeff.jpeg',
    'alexandre-de-moraes': '/assets/avatar-alexandre-de-moraes.jpg',
    'fabio-faria': '/assets/avatar-fabio-faria.jpg',
    'vivi-moraes': '/assets/avatar-vivi-moraes.jpg',
    'ciro-soares': '/assets/avatar-ciro-soares.jpg',
    'sicario-master': '/assets/avatar-sicario-master.jpg',
    'geraldo-brazil-journal': '/assets/avatar-geraldo-brazil-journal.jpg',
    'fabiano-zettel': '/assets/avatar-fabiano-zettel.jpg',
    'marcio-conjur': '/assets/avatar-marcio-conjur.jpg',
    'diretor-paulo-sergio-bacen': '/assets/avatar-diretor-paulo-sergio-bacen.jpg',
    'leo-palhares': '/assets/avatar-leo-palhares.jpg',
    'marcos-prime': '/assets/avatar-marcos-prime.jpg',
    'thatiane-prime': '/assets/avatar-thatiane-prime.jpg',
    'leo-serrano': '/assets/avatar-leo-serrano.jpg',
    'dani-alves': '/assets/avatar-dani-alves.jpg',
    'joao-doria': '/assets/avatar-joao-doria.jpg',
    'hugo-motta': '/assets/avatar-hugo-motta.jpg',
    'walfrido-mares-guia': '/assets/avatar-walfrido-mares-guia.webp',
    'walfrido-warde-new': '/assets/avatar-walfrido-warde-new.jpg',
    'augusto-lima': '/assets/avatar-augusto-lima.jpg',
    'andre-valadao': '/assets/avatar-andre-valadao.jpg',
    'pablo-marcal': '/assets/avatar-pablo-marcal.jpg',
    'nelson-willians': '/assets/avatar-nelson-willians.jpg',
    'newton-ramos': '/assets/avatar-newton-ramos.jpg',
    'nelson-tanure': '/assets/avatar-nelson-tanure.jpg',
    'diogo-batista-vorcaro': '/assets/avatar-diogo-batista.jpg',
    'erika-schneider': '/assets/avatar-erika.jpeg',
    'thiago-miranda': '/assets/avatar-thiago-miranda.jpeg',
    'andre-esteves': '/assets/avatar-andre-esteves.jpeg',
    'fabiano-medina': '/assets/avatar-fabiano-osorio.jpeg',
    'ministro-benedito': '/assets/avatar-ministro-benedito.jpg',
    'dias-toffoli': '/assets/avatar-dias-toffoli.jpeg',
    'daniel-lima': '/assets/avatar-daniel-lima.jpeg',

    'paulo-henrique-brb': '/assets/avatar-paulo-henrique-brb.jpg',
    'carlos-vieira-filho': '/assets/avatar-carlos-vieira.jpeg',




    
    'luiz-renno': '/assets/avatar-luiz-renno.jpg',
    'gustavo-lima': '/assets/avatar-gustavo-lima.jpg',
    'lilian-tahan': '/assets/avatar-lilian-tahan.jpg',

    'fred-kachar': '/assets/avatar-fred.jpg',
    'ana-matos-mkt': '/assets/avatar-ana-matos-mkt.jpg',
    'eduardo-bolsonaro': '/assets/avatar-eduardo-bolsonaro.jpg',
    'jair-bolsonaro': '/assets/avatar-mauro-cid.jpg',
    'meyer-nigri': '/assets/avatar-meyer-nigri.jpg',
    'silas-malafaia': '/assets/avatar-silas-malafaia.jpg',
    'dilma-rousseff': '/assets/avatar-dilma-rousseff.jpg',
    'davi-alcolumbre': '/assets/avatar-davi-alcolumbre.jpg',
    'jaques-wagner': '/assets/avatar-jaques-wagner.jpg',
    'chiquinho-feitosa': '/assets/avatar-chiquinho-feitosa.jpg',
    'flavio-bolsonaro': '/assets/avatar-flavio-bolsonaro.jpg',
    'rodrigo-fux': '/assets/avatar-rodrigo-fux.jpeg',
    'ciro-gomes': '/assets/avatar-ciro-gomes.jpg',
    'nikolas-ferreira': '/assets/avatar-nikolas-ferreira.jpg',
    'lindbergh-farias': '/assets/avatar-lindbergh-farias.jpg',
    'roberto-teixeira': '/assets/avatar-roberto-teixeira.jpg',
    'roberto-justus': '/assets/avatar-roberto-justus.jpg',
    'luciano-huck': '/assets/avatar-luciano-huck.jpg',
    'yasmin-brunet': '/assets/avatar-yasmin-brunet.jpg',
    'ronaldo-fenomeno': '/assets/avatar-ronaldo-fenomeno.jpg',
    // The chat Vorcaro kept with himself — his own photo, as WhatsApp shows it.
    'dv-self': '/assets/avatar-natal-vorcaro.jpg',
  };
  const PERSON_AVATARS = {
    'Daniel Vorcaro': AVATARS['dv-self'],
    'Hugo Motta': AVATARS['hugo-motta'],
    'Fábio Faria': AVATARS['fabio-faria'],
    'Paulo Sérgio Neves de Souza': AVATARS['diretor-paulo-sergio-bacen'],
    'Gusttavo Lima': AVATARS['gustavo-lima'],
  };
  const SENDER_NAMES = {
    DV: 'Daniel Vorcaro',
    'Jair Bolsonaro': 'Jair Bolsonaro',
  };
  // Per-conversation media tallies come from conversations.json (built by
  // scripts/split_data.py); this is only the fallback for older data.
  const MEDIA_COUNTS = { images: 0, videos: 0, documents: 0, links: 0, locations: 0 };

  const readConversations = loadReadConversations();
  const favoriteMessages = loadFavoriteMessages();
  let pinnedConversations = loadPinnedConversations(activeUser.id);

  const store = getDataStore();
  try {
    await store.init();
    for (const conv of store.getConversations()) {
      if (AVATARS[conv.id]) conv.avatar = AVATARS[conv.id];
    }
  } catch (err) {
    console.error('Failed to load conversations:', err);
  }

  // ── Cleanup helpers ──────────────────────────────

  /** Close all right-side drawers (contact info, chat search). */
  function closeRightDrawers() {
    if (activeContactInfo) { activeContactInfo.destroy(); activeContactInfo = null; }
    if (activeChatSearch) { activeChatSearch.destroy(); activeChatSearch = null; }
    if (activeContactMediaPanel) { activeContactMediaPanel.remove(); activeContactMediaPanel = null; }
  }

  /** Close the chat (loader, context menu, right drawers). */
  function closeChat() {
    saveCurrentScrollPosition();
    clearTimeout(scrollSaveTimer);
    if (activeScrollContainer && activeScrollHandler) {
      activeScrollContainer.removeEventListener('scroll', activeScrollHandler);
    }
    activeScrollContainer = null;
    activeScrollHandler = null;
    closeRightDrawers();
    if (activeLoader) { activeLoader.destroy(); activeLoader = null; }
    if (activeContextMenu) { activeContextMenu.destroy(); activeContextMenu = null; }
  }

  function saveCurrentScrollPosition() {
    if (!activeLoader || !currentConversationId) return false;
    const position = activeLoader.capturePosition();
    return saveChatScrollPosition(currentConversationId, position);
  }

  /** Close the profile drawer and restore sidebar + main area. */
  function closeProfile() {
    if (activeProfileDrawer) {
      const d = activeProfileDrawer;
      activeProfileDrawer = null;
      d.destroy();
    }
    restoreMainArea();
  }

  /** Close the settings drawer and restore sidebar + main area. */
  function closeSettings() {
    if (activeSettingsDrawer) {
      const d = activeSettingsDrawer;
      activeSettingsDrawer = null;
      d.destroy();
    }
    restoreMainArea();
  }

  /** Save main area children and hide them, show a placeholder. */
  function hideMainAreaWithPlaceholder(iconSvg, label) {
    mainAreaSavedContent = Array.from(mainArea.children);
    mainAreaSavedContent.forEach(child => child.style.display = 'none');

    const placeholder = document.createElement('div');
    placeholder.className = 'profile-placeholder';
    placeholder.innerHTML = `${iconSvg}<div class="profile-placeholder-text">${label}</div>`;
    mainArea.appendChild(placeholder);
  }

  /** Restore main area children from saved state. */
  function restoreMainArea() {
    const placeholder = mainArea.querySelector('.profile-placeholder');
    if (placeholder) placeholder.remove();
    if (mainAreaSavedContent) {
      mainAreaSavedContent.forEach(child => child.style.display = '');
      mainAreaSavedContent = null;
    }
  }

  /** Close EVERYTHING — profile, settings, chat, drawers. */
  function closeAll() {
    closeRightDrawers();
    closeChat();
    closeProfile();
    closeSettings();
    container.classList.remove('events-open');
  }

  // ── Placeholder SVGs ──────────────────────────────

  const SVG_PROFILE = `<svg viewBox="0 0 24 24" width="64" height="64" fill="none"><path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM12 5C13.66 5 15 6.34 15 8C15 9.66 13.66 11 12 11C10.34 11 9 9.66 9 8C9 6.34 10.34 5 12 5ZM12 19.2C9.5 19.2 7.29 17.92 6 15.98C6.03 13.99 10 12.9 12 12.9C13.99 12.9 17.97 13.99 18 15.98C16.71 17.92 14.5 19.2 12 19.2Z" fill="currentColor"/></svg>`;

  const SVG_COG = `<svg viewBox="0 0 24 24" width="64" height="64" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.66248 21.55C9.98748 21.85 10.375 22 10.825 22H13.175C13.625 22 14.0125 21.85 14.3375 21.55C14.6625 21.25 14.8583 20.8833 14.925 20.45L15.15 18.8C15.35 18.7167 15.55 18.6167 15.75 18.5C15.95 18.3833 16.1416 18.2583 16.325 18.125L17.825 18.775C18.2416 18.9583 18.6583 18.975 19.075 18.825C19.4916 18.675 19.8166 18.4083 20.05 18.025L21.25 15.975C21.4833 15.5917 21.55 15.1833 21.45 14.75C21.35 14.3167 21.125 13.9583 20.775 13.675L19.45 12.675C19.4833 12.5583 19.5 12.4458 19.5 12.3375V11.6625C19.5 11.5542 19.4916 11.4417 19.475 11.325L20.8 10.325C21.15 10.0417 21.375 9.68333 21.475 9.25C21.575 8.81667 21.5083 8.40833 21.275 8.025L20.1 5.975C19.8666 5.59167 19.5416 5.325 19.125 5.175C18.7083 5.025 18.2916 5.04167 17.875 5.225L16.325 5.875C16.1416 5.74167 15.9541 5.61667 15.7625 5.5C15.5708 5.38333 15.3666 5.28333 15.15 5.2L14.925 3.55C14.8583 3.11667 14.6625 2.75 14.3375 2.45C14.0125 2.15 13.625 2 13.175 2H10.825C10.375 2 9.98748 2.15 9.66248 2.45C9.33748 2.75 9.14165 3.11667 9.07498 3.55L8.84998 5.2C8.64998 5.28333 8.44998 5.38333 8.24998 5.5C8.04998 5.61667 7.85831 5.74167 7.67498 5.875L6.12498 5.225C5.70831 5.04167 5.29165 5.025 4.87498 5.175C4.45831 5.325 4.13331 5.59167 3.89998 5.975L2.72498 8.025C2.49165 8.40833 2.42498 8.81667 2.52498 9.25C2.62498 9.68333 2.84998 10.0417 3.19998 10.325L4.52498 11.325C4.50831 11.4417 4.49998 11.5542 4.49998 11.6625V12.3375C4.49998 12.4458 4.50831 12.5583 4.52498 12.675L3.19998 13.675C2.84998 13.9583 2.62498 14.3167 2.52498 14.75C2.42498 15.1833 2.49165 15.5917 2.72498 15.975L3.89998 18.025C4.13331 18.4083 4.45831 18.675 4.87498 18.825C5.29165 18.975 5.70831 18.9583 6.12498 18.775L7.67498 18.125C7.85831 18.2583 8.04581 18.3833 8.23748 18.5C8.42915 18.6167 8.63331 18.7167 8.84998 18.8L9.07498 20.45C9.14165 20.8833 9.33748 21.25 9.66248 21.55ZM12 15C12.8286 15 13.5357 14.7071 14.1214 14.1214C14.7071 13.5357 15 12.8286 15 12C15 11.1714 14.7071 10.4643 14.1214 9.87857C13.5357 9.29286 12.8286 9 12 9C11.1571 9 10.4464 9.29286 9.86786 9.87857C9.28929 10.4643 9 11.1714 9 12C9 12.8286 9.28929 13.5357 9.86786 14.1214C10.4464 14.7071 11.1571 15 12 15Z"/></svg>`;

  // ── Shared search action for sidebar ───────────────

  function fillSidebarSearch(term, convId) {
    const isMobile = window.innerWidth <= 600;
    const target = convId || currentConversationId || 'martha-graeff';

    if (isMobile) {
      // On mobile, open conversation first then trigger mobile search with pre-filled term
      if (!activeLoader || target !== currentConversationId) {
        router.navigate('chat', target);
      }
      setTimeout(async () => {
        const chatViewEl = mainArea.querySelector('.chat-view');
        if (chatViewEl && !activeChatSearch && currentConversationId === target) {
          const dateIndex = await store.getConversationIndex(target);
          if (!chatViewEl.isConnected || activeChatSearch || currentConversationId !== target) return;
          activeChatSearch = showMobileSearchBar(chatViewEl, target, {
            dateIndex,
            onNavigate: (messageId, date) => activeLoader?.scrollToMessage(messageId, date),
            onDateSelect: (date) => activeLoader?.scrollToDate(date),
            onClose: () => { activeChatSearch = null; },
          });
          // Pre-fill the search input and trigger search
          const mobileInput = chatViewEl.querySelector('.mobile-search-input');
          if (mobileInput) {
            mobileInput.value = term;
            mobileInput.dispatchEvent(new Event('input'));
          }
        }
      }, 300);
    } else {
      // On desktop, fill sidebar search as before
      setTimeout(() => {
        const searchInput = sidebar.querySelector('.sidebar-search-input');
        if (searchInput) {
          searchInput.value = term;
          searchInput.dispatchEvent(new Event('input'));
          searchInput.focus();
        }
      }, 100);
    }
  }

  // ── Chat search toggle ─────────────────────────────

  function toggleChatSearch(conversationId, dateIndex) {
    // Close contact info — only one right drawer at a time
    if (activeContactInfo) { activeContactInfo.destroy(); activeContactInfo = null; }

    if (activeChatSearch) {
      activeChatSearch.destroy();
      activeChatSearch = null;
      return;
    }

    const isMobile = window.innerWidth <= 600;
    if (isMobile) {
      const chatViewEl = mainArea.querySelector('.chat-view');
      if (chatViewEl) {
        activeChatSearch = showMobileSearchBar(chatViewEl, conversationId, {
          dateIndex,
          onNavigate: (messageId, date) => activeLoader?.scrollToMessage(messageId, date),
          onDateSelect: (date) => activeLoader?.scrollToDate(date),
          onClose: () => { activeChatSearch = null; },
        });
      }
    } else {
      activeChatSearch = showChatSearchDrawer(mainArea, conversationId, {
        dateIndex,
        onResultClick: (messageId, date) => activeLoader?.scrollToMessage(messageId, date),
        onDateSelect: (date) => activeLoader?.scrollToDate(date),
        onClose: () => { activeChatSearch = null; },
      });
    }
  }

  function mediaAvatarFallback(item) {
    if (item.sender === item.owner) return activeUser.avatar || null;
    return PERSON_AVATARS[item.sender] || AVATARS[item.conversation_id] || null;
  }

  function renderConversationAvatar(element, conversation, src, size, imageClass = '') {
    if (!element) return;
    element.replaceChildren();
    if (src) {
      const image = document.createElement('img');
      image.src = src;
      image.alt = conversation.contact || conversation.id;
      if (imageClass) image.className = imageClass;
      element.appendChild(image);
    } else {
      element.innerHTML = conversation.is_group
        ? defaultGroupAvatarSvg(size)
        : defaultAvatarSvg(conversation.id, size);
    }
  }

  function onProfilePhotoChange(conversationId, src) {
    const conversation = store.getConversation(conversationId);
    if (!conversation) return null;
    conversation.avatar = src || AVATARS[conversationId] || null;
    const sidebarAvatar = sidebar?.querySelector(
      `.conversation-item[data-id="${conversationId}"] .conversation-item-avatar`
    );
    renderConversationAvatar(
      sidebarAvatar,
      conversation,
      conversation.avatar,
      40,
      'conversation-item-avatar-img',
    );
    if (currentConversationId === conversationId) {
      renderConversationAvatar(
        mainArea.querySelector('.chat-header-avatar'),
        conversation,
        conversation.avatar,
        40,
        'chat-header-avatar-img',
      );
    }
    return conversation.avatar;
  }

  function loadMediaAvatar(item) {
    const conversation = store.getConversation(item.conversation_id);
    return item.sender === item.owner || conversation?.is_group
      ? Promise.resolve(null)
      : getProfilePhotoUrl(item.conversation_id);
  }

  function openContactMediaPanel(conversation) {
    if (activeContactMediaPanel) activeContactMediaPanel.remove();
    const panel = renderMediaPanel({
      conversation,
      onClose: () => {
        panel.remove();
        if (activeContactMediaPanel === panel) activeContactMediaPanel = null;
      },
      onLoadItems: async type => {
        const types = type === 'media' ? new Set(['image', 'video']) : new Set([type]);
        const records = await loadMediaMessageRecords();
        return records.filter(item =>
          item.conversation_id === conversation.id && types.has(item.type)
        );
      },
      avatarForItem: mediaAvatarFallback,
      resolveAvatar: loadMediaAvatar,
      onOpenMessage: (conversationId, messageId) =>
        router.navigate('chat', conversationId, messageId),
    });
    activeContactMediaPanel = panel;
    mainArea.appendChild(panel);
    return panel;
  }

  // ── Open conversation ──────────────────────────────

  async function openConversation(id) {
    // Close everything first
    closeAll();

    setActiveConversation(sidebar, id);
    // Opening a conversation marks it read, which updates its badge and the
    // "Não lidas" tally.
    if (markConversationRead(readConversations, id)) sidebar.refreshReadState?.();
    container.classList.add('chat-open');
    container.classList.remove('flights-open', 'chatgpt-open', 'master-ia-open', 'soundtrack-open', 'events-open');

    const conversation = store.getConversation(id);
    if (!conversation) { showEmptyState(); return; }
    currentConversationId = id;

    const dateIndex = await store.getConversationIndex(id);

    // Build toggleSearch bound to this conversation
    const toggleSearch = () => toggleChatSearch(id, dateIndex);

    const contactName = conversation.contact || conversation.participants[0];
    const outgoingSender = conversation.owner || activeUser.owner;

    // Action handlers for the investigation sections in the contact drawer
    const contactProfileActions = {
      onProfileDV: () => {
        closeRightDrawers();
        openProfile();
      },
      onSearch: (term, convId) => {
        closeRightDrawers();
        fillSidebarSearch(term, convId);
      },
      onContact: (convId) => {
        closeRightDrawers();
        drawerActions(() => {}).onContact(convId);
      },
      onMedia: () => openContactMediaPanel(conversation),
    };
    const openContactSource = () => {
      if (activeChatSearch) { activeChatSearch.destroy(); activeChatSearch = null; }
      if (activeContactInfo) activeContactInfo.destroy();
      activeContactInfo = showContactInfo(mainArea, conversation, {
        mediaCounts: conversation.media_counts || MEDIA_COUNTS,
        onClose: () => { activeContactInfo = null; },
        onSearch: toggleSearch,
        onMedia: () => openContactMediaPanel(conversation),
        onPhotoChange: onProfilePhotoChange,
        actions: contactProfileActions,
        avatarForPerson: (name) => PERSON_AVATARS[name] || null,
        focusSource: true,
      });
    };

    const { loader } = renderChatView(mainArea, {
      conversation,
      dateIndex,
      initialDate: pendingScrollTarget?.date,
      loadMessages: (date) => store.getMessages(id, date),
      outgoingSender,
      ownerName: activeUser.name,
      avatarForSender: (name) => PERSON_AVATARS[name] || null,
      onBack: () => router.navigate('home'),
      onCloseChat: () => router.navigate('home'),
      isConversationPinned: () => pinnedConversations.has(id),
      onTogglePinConversation: () => {
        const result = togglePinnedConversation(pinnedConversations, id, activeUser.id);
        if (result === 'limit') {
          showToast(mainArea, 'Você pode fixar até 3 conversas');
          return;
        }
        sidebar.refreshPinnedConversations?.(pinnedConversations, id);
        showToast(mainArea, result === 'pinned' ? 'Conversa fixada' : 'Conversa desafixada');
      },
      onAbout: openSettings,
      onSearch: toggleSearch,
      onPrint: () => {
        try {
          printChat(contactName);
        } catch (err) {
          console.error('Failed to print conversation:', err);
          showToast(mainArea, 'Não foi possível abrir a impressão');
        }
      },
      onExport: (format) => downloadFile(exportUrl(conversation.id, format)),
      // Contact cards, voice notes and the like need to know who is who.
      media: {
        conversations: store.getConversations(),
        avatarFor: (convId) => AVATARS[convId] || null,
        selfAvatar: activeUser.avatar || null,
        contactAvatar: AVATARS[conversation.id] || null,
        contactName,
        onOpenChat: (convId) => router.navigate('chat', convId),
        onCopy: (text, label) => copyText(text).then(ok => showToast(mainArea, ok ? label : 'Não foi possível copiar')),
      },
      onContactClick: () => {
        // Only one right drawer at a time
        if (activeChatSearch) { activeChatSearch.destroy(); activeChatSearch = null; }
        if (activeContactInfo) {
          activeContactInfo.destroy();
          activeContactInfo = null;
        } else {
          activeContactInfo = showContactInfo(mainArea, conversation, {
            mediaCounts: conversation.media_counts || MEDIA_COUNTS,
            onClose: () => { activeContactInfo = null; },
            onSearch: toggleSearch,
            onMedia: () => openContactMediaPanel(conversation),
            onPhotoChange: onProfilePhotoChange,
            actions: contactProfileActions,
            avatarForPerson: (name) => PERSON_AVATARS[name] || null,
          });
        }
      },
      onSourceClick: openContactSource,
    });

    const messagesArea = mainArea.querySelector('.chat-messages');
    if (messagesArea) {
      const incomingSender = conversation.contact || conversation.participants[0] || '';
      activeContextMenu = attachContextMenu(messagesArea, {
        senderNames: SENDER_NAMES,
        incomingSender,
        outgoingSender,
        conversationId: id,
        conversationName: conversation.contact || conversation.participants[0] || id,
        isFavorite: (conversationId, messageId) =>
          isFavoriteMessageSaved(favoriteMessages, conversationId, messageId),
        onToggleFavorite: (message) => {
          const favorited = toggleFavoriteMessage(favoriteMessages, message);
          showToast(
            mainArea,
            favorited ? 'Mensagem adicionada aos favoritos' : 'Mensagem removida dos favoritos'
          );
        },
      });
    }

    activeLoader = loader;
    await loader.init();

    if (pendingScrollTarget) {
      const { messageId, date } = pendingScrollTarget;
      pendingScrollTarget = null;
      await loader.scrollToMessage(messageId, date);
    } else {
      await loader.restorePosition(loadChatScrollPosition(id));
    }

    if (messagesArea) {
      activeScrollContainer = messagesArea;
      activeScrollHandler = () => {
        clearTimeout(scrollSaveTimer);
        scrollSaveTimer = setTimeout(saveCurrentScrollPosition, 250);
      };
      messagesArea.addEventListener('scroll', activeScrollHandler, { passive: true });
    }
  }

  // ── Empty state ────────────────────────────────────

  function showEmptyState() {
    closeAll();
    setActiveConversation(sidebar, null);
    container.classList.remove('chat-open');
    container.classList.remove('flights-open');
    container.classList.remove('chatgpt-open');
    container.classList.remove('master-ia-open');
    container.classList.remove('soundtrack-open');
    while (mainArea.firstChild) mainArea.removeChild(mainArea.firstChild);
    renderEmptyState(mainArea);
  }

  // ── Profile drawer ─────────────────────────────────

  function openProfile() {
    if (activeProfileDrawer) { closeProfile(); return; }

    // Close settings if open
    closeSettings();
    // Close chat drawers
    closeRightDrawers();

    hideMainAreaWithPlaceholder(SVG_PROFILE, 'Perfil');

    activeProfileDrawer = showProfileDrawer(container, {
      onClose: closeProfile,
      actions: drawerActions(closeProfile),
    });
  }

  /**
   * Action handlers shared by the profile and settings drawers.
   * @param {function} closeDrawer - closes whichever drawer is asking
   */
  function drawerActions(closeDrawer) {
    return {
      // Open a conversation and slide its contact drawer open on top.
      onContact: (convId) => {
        closeDrawer();
        router.navigate('chat', convId);
        setTimeout(() => {
          const conv = store.getConversation(convId);
          if (conv && activeLoader) {
            activeContactInfo = showContactInfo(mainArea, conv, {
              mediaCounts: conv.media_counts || MEDIA_COUNTS,
              onClose: () => { activeContactInfo = null; },
              onSearch: () => toggleChatSearch(convId, []),
              onMedia: () => openContactMediaPanel(conv),
              onPhotoChange: onProfilePhotoChange,
              actions: {
                onProfileDV: () => { closeRightDrawers(); openProfile(); },
                onSearch: (term, id) => { closeRightDrawers(); fillSidebarSearch(term, id); },
                onContact: (id) => { closeRightDrawers(); drawerActions(() => {}).onContact(id); },
              },
              avatarForPerson: (name) => PERSON_AVATARS[name] || null,
            });
          }
        }, 500);
      },
      onSearch: (term, convId) => {
        closeDrawer();
        const target = convId || currentConversationId || 'martha-graeff';
        if (!activeLoader || (convId && convId !== currentConversationId)) {
          router.navigate('chat', target);
        }
        fillSidebarSearch(term, target);
      },
    };
  }

  // ── Settings drawer ────────────────────────────────

  function openSettings() {
    if (activeSettingsDrawer) { closeSettings(); return; }

    // Close profile if open
    closeProfile();
    // Close chat drawers
    closeRightDrawers();

    hideMainAreaWithPlaceholder(SVG_COG, 'Sobre');

    activeSettingsDrawer = showSettingsDrawer(container, {
      onClose: closeSettings,
      actions: drawerActions(closeSettings),
      conversations: store.getConversations(),
    });
  }

  // ── Wire nav rail ──────────────────────────────────

  const navRail = renderNavRail(container, {
    onCalls: () => router.navigate('calls'),
    onPayments: () => router.navigate('payments'),
    onMedia: () => router.navigate('media'),
    onFlights: () => router.navigate('flights'),
    onChatGPT: () => router.navigate('chatgpt'),
    onMasterIA: () => router.navigate('master-ia'),
    onSoundtrack: () => router.navigate('soundtrack'),
    onEvents: () => router.navigate('events'),
    avatarSrc: activeUser.avatar,
    avatarName: activeUser.name,
    onSettings: openSettings,
    isDarkTheme,
    onToggleTheme: () => {
      isDarkTheme = toggleDarkTheme();
      navRail.setDarkTheme(isDarkTheme);
    },
    onChat: () => {
      // From secondary screens, this is the way back to the conversation list.
      const route = router.getCurrentRoute().route;
      if (route === 'calls' || route === 'payments' || route === 'media' || route === 'flights' || route === 'chatgpt' || route === 'master-ia' || route === 'soundtrack' || route === 'events') { router.navigate('home'); return; }
      closeProfile();
      closeSettings();
    },
  });

  const navAvatar = navRail.querySelector('.nav-rail-avatar');
  if (navAvatar) navAvatar.addEventListener('click', toggleUserSwitcher);

  // ── Wire sidebar ───────────────────────────────────

  function mountSidebar() {
    if (activeSearch) { activeSearch.destroy?.(); activeSearch = null; }
    if (sidebar) sidebar.remove();

    const conversations = conversationsForUser(activeUser, store.getConversations());
    sidebar = renderSidebar(container, {
      conversations,
      readConversations,
      pinnedConversations,
      onProfile: openProfile,
      onAbout: openSettings,
      onExportAll: () => downloadFile(EXPORT_ALL_URL),
      onFavorites: () => router.navigate('favorites'),
      onCalls: () => router.navigate('calls'),
      onPayments: () => router.navigate('payments'),
      onMedia: () => router.navigate('media'),
      onEvents: () => router.navigate('events'),
      onFlights: () => router.navigate('flights'),
      onChatGPT: () => router.navigate('chatgpt'),
      onMasterIA: () => router.navigate('master-ia'),
      onSoundtrack: () => router.navigate('soundtrack'),
      onChats: () => router.navigate('home'),
      onUserSwitch: toggleUserSwitcher,
      activeUser,
      onToggleTheme: () => {
        isDarkTheme = toggleDarkTheme();
        navRail.setDarkTheme(isDarkTheme);
      },
      onSelect: (id) => {
        closeProfile();
        closeSettings();
        router.navigate('chat', id);
      },
    });
    if (mainArea.parentNode === container) container.insertBefore(sidebar, mainArea);
    for (const conversation of conversations) {
      getProfilePhotoUrl(conversation.id).then(src => {
        if (src) onProfilePhotoChange(conversation.id, src);
      }).catch(error => {
        console.error(`Failed to load profile photo for ${conversation.id}:`, error);
      });
    }

    const lockLink = sidebar.querySelector('.sidebar-lock-link');
    if (lockLink) lockLink.addEventListener('click', openProfile);

    if (conversations.length > 0) {
      activeSearch = attachSearch(sidebar, conversations, {
        onConversationClick: (id) => router.navigate('chat', id),
        onResultClick: (conversationId, messageId, date) => {
          if (activeLoader && currentConversationId === conversationId) {
            activeLoader.scrollToMessage(messageId, date);
          } else {
            pendingScrollTarget = { messageId, date };
            router.navigate('chat', conversationId);
          }
        },
      });
    }
  }

  function switchUser(userId) {
    const nextUser = APP_USERS.find(user => user.id === userId);
    if (!nextUser || nextUser.id === activeUser.id) return toggleUserSwitcher();
    container.querySelector('.user-switcher')?.remove();
    activeUser = nextUser;
    pinnedConversations = loadPinnedConversations(activeUser.id);
    navRail.setAvatar?.({ src: activeUser.avatar, name: activeUser.name });
    closeAll();
    mountSidebar();
    router.navigate('home');
  }

  function toggleUserSwitcher() {
    const existing = container.querySelector('.user-switcher');
    if (existing) { existing.remove(); return; }

    const switcher = document.createElement('div');
    switcher.className = 'user-switcher';
    switcher.setAttribute('role', 'menu');

    const title = document.createElement('div');
    title.className = 'user-switcher-title';
    title.textContent = 'Trocar usuário';
    switcher.appendChild(title);

    for (const user of APP_USERS) {
      const option = document.createElement('button');
      option.className = 'user-switcher-option';
      option.setAttribute('role', 'menuitem');
      option.classList.toggle('active', user.id === activeUser.id);
      option.textContent = user.name;
      option.addEventListener('click', () => switchUser(user.id));
      switcher.appendChild(option);
    }

    container.appendChild(switcher);
  }

  mountSidebar();

  const soundtrackPlayer = renderSoundtrackPlayer(container, {
    onChange: (trackId) => soundtrackPanel?.setCurrentTrack(trackId),
  });

  // ── Router ─────────────────────────────────────────

  router = new HashRouter();
  router.on('home', () => { sidebar.showChats?.(); navRail.setActive?.('chats'); showEmptyState(); });
  router.on('favorites', () => {
    showEmptyState();
    sidebar.showChats?.();
    mainArea.replaceChildren(renderFavoritesPanel(favoriteMessages, {
      onBack: () => router.navigate('home'),
      onOpenMessage: (conversationId, messageId) =>
        router.navigate('chat', conversationId, messageId),
    }));
  });

  // The calls screen takes the list's place; the log is one file, fetched
  // the first time it is asked for.
  let callsPromise = null;
  router.on('calls', async () => {
    showEmptyState();
    callsPromise ??= fetch(dataUrl('/data/calls.json')).then(r => r.json()).then(d => d.calls);
    let calls = [];
    try { calls = await callsPromise; } catch { callsPromise = null; }
    const panel = renderCallsPanel({
      calls,
      conversations: store.getConversations(),
      avatarFor: (convId) => AVATARS[convId] || null,
      onOpen: (convId, messageId) => router.navigate('chat', convId, messageId),
    });
    sidebar.showCalls?.(panel);
    navRail.setActive?.('calls');
  });
  router.on('payments', () => {
    showEmptyState();
    sidebar.showCalls?.(renderPaymentsPanel());
    sidebar.classList.add('sidebar--payments');
    navRail.setActive?.('payments');
  });
  let mediaMessageRecordsPromise = null;
  async function loadMediaMessageRecords() {
    if (!mediaMessageRecordsPromise) {
      mediaMessageRecordsPromise = fetch(dataUrl('/data/media-messages.json'))
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}: media message index`);
          return response.json();
        })
        .then(data => data.items || [])
        .catch((error) => {
        mediaMessageRecordsPromise = null;
        throw error;
      });
    }
    return mediaMessageRecordsPromise;
  }

  router.on('media', async () => {
    showEmptyState();
    let catalog = { items: [] };
    try {
      const response = await fetch(dataUrl('/data/media.json'));
      if (response.ok) catalog = await response.json();
    } catch (err) {
      console.warn('Media catalog unavailable:', err);
    }
    const panel = renderMediaPanel({
      items: catalog.items || [],
      onLoadItems: async type => {
        const types = type === 'media' ? new Set(['image', 'video']) : new Set([type]);
        const records = await loadMediaMessageRecords();
        return records.filter(item => types.has(item.type));
      },
      avatarForItem: mediaAvatarFallback,
      resolveAvatar: loadMediaAvatar,
      onOpenMessage: (conversationId, messageId) => router.navigate('chat', conversationId, messageId),
    });
    sidebar.showCalls?.(panel);
    navRail.setActive?.('media');
  });
  router.on('flights', () => {
    closeAll();
    setActiveConversation(sidebar, null);
    container.classList.remove('chat-open');
    container.classList.add('flights-open');
    while (mainArea.firstChild) mainArea.removeChild(mainArea.firstChild);
    mainArea.appendChild(renderFlightsPanel({ onBack: () => router.navigate('home') }));
    navRail.setActive?.('flights');
  });
  router.on('chatgpt', () => {
    showEmptyState();
    sidebar.showChats?.();
    container.classList.add('chatgpt-open');
    mainArea.replaceChildren();
    mainArea.appendChild(renderChatGPTPanel({ onBack: () => router.navigate('home') }));
    navRail.setActive?.('chatgpt');
  });
  router.on('master-ia', () => {
    showEmptyState();
    sidebar.showChats?.();
    container.classList.add('master-ia-open');
    mainArea.replaceChildren(renderMasterIAPanel({
      store,
      conversations: store.getConversations(),
      onBack: () => router.navigate('home'),
    }));
    navRail.setActive?.('master-ia');
  });
  router.on('soundtrack', () => {
    showEmptyState();
    sidebar.showChats?.();
    container.classList.add('soundtrack-open');
    mainArea.replaceChildren();
    soundtrackPanel = renderSoundtrackPanel({
      onBack: () => router.navigate('home'),
      onLoadTrack: (track) => soundtrackPlayer.select(track),
      currentTrackId: soundtrackPlayer.getCurrentTrack()?.id || null,
    });
    mainArea.appendChild(soundtrackPanel);
    navRail.setActive?.('soundtrack');
  });
  router.on('events', () => {
    showEmptyState();
    sidebar.showChats?.();
    container.classList.add('events-open');
    mainArea.replaceChildren(renderEventsPanel());
    navRail.setActive?.('events');
  });
  router.on('chat', async (id, messageId) => {
    if (messageId) {
      // Look up the date for this message ID
      const date = await store.findDateForMessage(id, messageId);
      if (date) {
        pendingScrollTarget = { messageId, date };
      }
    }
    openConversation(id);
  });

  renderEmptyState(mainArea);

  container.appendChild(mainArea);
  app.appendChild(headerBar);
  wrapper.appendChild(container);
  app.appendChild(wrapper);

  const elapsed = Date.now() - loadStart;
  const minLoading = 2500;
  if (elapsed < minLoading) {
    await new Promise(r => setTimeout(r, minLoading - elapsed));
  }

  if (loadingScreen) loadingScreen.remove();
  app.style.display = '';

  router.start();
}

init().catch(err => {
  console.error('MasterWhats init failed:', err);
  const loading = document.getElementById('loading-screen');
  if (loading) loading.remove();
  const app = document.getElementById('app');
  if (app) app.style.display = '';
});