import { resolveServiceStatus } from './service-status.js';
import {
  collectPrimaryCategoryTokens,
  countByCategoryTokens,
  ensureNeuralFields,
  resolveLocalizedPair,
  visibleServices,
} from './neural-hub/adapter.js';
import { createListRenderer } from './list-renderer.js';

const PREFS_KEY = 'yunyun_hub_prefs_v1';

let SERVICES = [];
try {
  SERVICES = JSON.parse(document.getElementById('services-data')?.textContent || '[]').map((s) =>
    ensureNeuralFields(s)
  );
} catch {
  SERVICES = [];
}

let BIZ = {};
try {
  BIZ = JSON.parse(document.getElementById('biz-data')?.textContent || '{}');
} catch {
  BIZ = {};
}

// 번들 데이터의 기준 시각. KV 페이로드가 이보다 오래됐으면 자동 동기화에서 역행 적용하지 않는다.
let appliedUpdatedAt = typeof BIZ.updatedAt === 'string' ? BIZ.updatedAt : '';

const I18N = {
  ko: {
    docTitle: '윤윤 · 서비스 허브',
    brandTitle: '윤윤',
    heroTitle: '윤윤의 웹 서비스',
    heroDesc: () => '직접 만들고 운영하는 서비스를 한곳에 모았습니다.',
    allCategory: '전체',
    searchPlaceholder: '서비스 이름, 도메인, 태그 검색...',
    searchAriaLabel: '서비스 검색',
    langGroupLabel: '언어 선택',
    directoryLabel: '서비스 목록',
    categoryFilterLabel: '카테고리 필터',
    paginationLabel: '페이지 탐색',
    skipLink: '본문 바로가기',
    openLabel: '열기',
    newTabLabel: '새 창에서 열림',
    emptyTitle: '일치하는 서비스가 없습니다.',
    emptyReset: '필터 초기화',
    syncLabel: (n) => `${n}개 운영 중`,
    syncTimeLabel: (short) => `· 동기화 ${short}`,
    syncTitle: (label) => `클릭하여 최신 서비스 목록 새로고침 (마지막 동기화: ${label})`,
    syncing: '최신 서비스 목록을 확인하는 중...',
    syncDone: (n) => `최신 동기화 완료 (${n}개 서비스)`,
    syncFail: '목록을 불러오지 못했습니다. 잠시 후 다시 시도하세요.',
    copied: (email) => `${email} 주소를 복사했습니다.`,
    copyFail: '주소 복사에 실패했습니다. 직접 입력해 주세요.',
    bizNameLabel: '상호',
    bizRegLabel: '사업자등록번호',
    bizContactLabel: '문의',
    prevPage: '이전',
    nextPage: '다음',
    privacyLabel: '개인정보처리방침',
    termsLabel: '이용약관',
  },
  en: {
    docTitle: 'YunYun · Service Hub',
    brandTitle: 'YunYun',
    heroTitle: 'Services by YunYun',
    heroDesc: () => 'Web services built and operated by YunYun.',
    allCategory: 'All',
    searchPlaceholder: 'Search name, domain, tag...',
    searchAriaLabel: 'Search services',
    langGroupLabel: 'Language selection',
    directoryLabel: 'Service directory',
    categoryFilterLabel: 'Category filter',
    paginationLabel: 'Pagination',
    skipLink: 'Skip to content',
    openLabel: 'Open',
    newTabLabel: 'Opens in a new tab',
    emptyTitle: 'No matching services found.',
    emptyReset: 'Reset filters',
    syncLabel: (n) => `${n} live`,
    syncTimeLabel: (short) => `· Synced ${short}`,
    syncTitle: (label) => `Click to refresh service directory (last synced: ${label})`,
    syncing: 'Checking for latest services...',
    syncDone: (n) => `Synced (${n} services)`,
    syncFail: 'Could not refresh the directory. Try again shortly.',
    copied: (email) => `Copied ${email} to clipboard.`,
    copyFail: 'Copy failed. Please type the address manually.',
    bizNameLabel: 'Entity',
    bizRegLabel: 'Reg. No.',
    bizContactLabel: 'Contact',
    prevPage: 'Prev',
    nextPage: 'Next',
    privacyLabel: 'Privacy Policy',
    termsLabel: 'Terms of Service',
  },
};

const CARD_MIN_HEIGHT = 156;
const GRID_GAP = 12;
const PAGINATION_RESERVE = 64;

const WHEEL_THRESHOLD = 40;
const WHEEL_COOLDOWN_MS = 380;
const WHEEL_RESET_MS = 140;
const TOUCH_SWIPE_THRESHOLD = 48;
const TOUCH_SWIPE_MAX_MS = 600;
const SEARCH_DEBOUNCE_MS = 150;
const AUTO_SYNC_VISIBILITY_GAP_MS = 300000;

/* --- A2: URL 상태 직렬화 (공유 링크·새로고침 복원) --- */
const URL_PARAM_KEYS = { query: 'q', category: 'cat', lang: 'lang' };
const URL_STATE_MAX_LENGTH = 200;

function readUrlState() {
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    return null;
  }
  const urlState = {};
  const q = params.get(URL_PARAM_KEYS.query);
  if (q) urlState.query = q.slice(0, URL_STATE_MAX_LENGTH);
  const category = params.get(URL_PARAM_KEYS.category);
  if (category) urlState.category = category.slice(0, 120);
  const lang = params.get(URL_PARAM_KEYS.lang);
  if (lang === 'ko' || lang === 'en') urlState.lang = lang;
  return urlState;
}

function writeUrlState({ lang, category, query }) {
  let url;
  try {
    url = new URL(window.location.href);
  } catch {
    return;
  }
  const next = new URLSearchParams(url.search);
  const setOrDelete = (key, value) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  setOrDelete(URL_PARAM_KEYS.query, query.trim() ? query : '');
  setOrDelete(URL_PARAM_KEYS.category, category || '');
  setOrDelete(URL_PARAM_KEYS.lang, lang !== 'ko' ? lang : '');
  const search = next.toString();
  const nextUrl = `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
  try {
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    // replaceState 불가 환경(file:// 등)에서는 조용히 건너뛴다.
  }
}

const state = {
  lang: document.documentElement.lang === 'en' ? 'en' : 'ko',
  category: null,
  query: '',
  page: 1,
  pageSize: 8,
  syncing: false,
};

// A2: 초기 로드 시 URL 상태를 최우선으로 복원한다(localStorage 언어 선호보다 우선).
const initialUrlState = readUrlState();
if (initialUrlState) {
  if (initialUrlState.lang) state.lang = initialUrlState.lang;
  if (initialUrlState.category !== undefined) state.category = initialUrlState.category;
  if (initialUrlState.query !== undefined) state.query = initialUrlState.query;
}

function computeAdaptivePageSize() {
  if (window.innerWidth < 768) {
    return Infinity;
  }
  const section = document.querySelector('.ed-directory-section');
  const controls = document.querySelector('.ed-controls');
  if (!section || !controls) return 8;

  const paginationEl = document.getElementById('ed-pagination');
  const paginationHeight =
    paginationEl && !paginationEl.hidden && paginationEl.offsetHeight > 0
      ? paginationEl.offsetHeight
      : PAGINATION_RESERVE;

  let cardHeight = CARD_MIN_HEIGHT;
  const items = document.querySelectorAll('#ed-service-list .ed-row-item');
  for (const item of items) {
    if (item.hidden) continue;
    const h = item.getBoundingClientRect().height;
    if (h > cardHeight) cardHeight = Math.ceil(h);
  }

  const availHeight = section.clientHeight - controls.offsetHeight - paginationHeight - 16;
  const cols = 2;
  const rows = Math.max(1, Math.floor((availHeight + GRID_GAP) / (cardHeight + GRID_GAP)));
  return cols * rows;
}

let toastTimer = null;

function showToast(message) {
  const el = document.getElementById('ed-toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.open = 'true';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.dataset.open = 'false';
  }, 2400);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatSyncShort(label) {
  const m = /(\d{4})\. (\d{1,2})\. (\d{1,2})\. (\d{1,2}):(\d{2})/.exec(String(label || ''));
  if (!m) return '';
  return `${m[2].padStart(2, '0')}.${m[3].padStart(2, '0')} ${m[4].padStart(2, '0')}:${m[5]}`;
}

function saveLangPref(lang) {
  try {
    const prev = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prev, lang }));
  } catch {
    // ignore storage errors
  }
}

/* --- Rendering --- */
function renderHeaderAndHero() {
  const t = I18N[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;

  const brandTitle = document.getElementById('ed-brand-title');
  if (brandTitle) brandTitle.textContent = t.brandTitle;

  const heroTitle = document.getElementById('ed-hero-title');
  if (heroTitle) heroTitle.textContent = t.heroTitle;

  const heroDesc = document.getElementById('ed-hero-desc');
  if (heroDesc) heroDesc.textContent = t.heroDesc(SERVICES.length);

  const searchInput = document.getElementById('ed-search-input');
  if (searchInput) {
    searchInput.setAttribute('placeholder', t.searchPlaceholder);
    searchInput.setAttribute('aria-label', t.searchAriaLabel);
  }

  const langGroup = document.getElementById('ed-lang-group');
  if (langGroup) langGroup.setAttribute('aria-label', t.langGroupLabel);

  const dirSection = document.getElementById('ed-directory-section');
  if (dirSection) dirSection.setAttribute('aria-label', t.directoryLabel);

  const chipsEl = document.getElementById('ed-category-chips');
  if (chipsEl) chipsEl.setAttribute('aria-label', t.categoryFilterLabel);

  const paginationEl = document.getElementById('ed-pagination');
  if (paginationEl) paginationEl.setAttribute('aria-label', t.paginationLabel);

  const skipLink = document.querySelector('a[href="#main-content"]');
  if (skipLink) skipLink.textContent = t.skipLink;

  const syncCount = document.getElementById('ed-sync-count');
  if (syncCount) syncCount.textContent = t.syncLabel(SERVICES.length);

  const syncBtn = document.getElementById('ed-sync-btn');
  if (syncBtn) syncBtn.setAttribute('title', t.syncTitle(BIZ.updatedLabel || ''));

  const syncTime = document.getElementById('ed-sync-time');
  const shortSync = formatSyncShort(BIZ.updatedLabel);
  if (syncTime && shortSync) syncTime.textContent = t.syncTimeLabel(shortSync);

  document.querySelectorAll('[data-action="set-lang"]').forEach((btn) => {
    const isActive = btn.dataset.lang === state.lang;
    btn.dataset.active = String(isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });

  const company = state.lang === 'en' ? BIZ.englishName || 'YunYun' : BIZ.companyName || '윤윤';
  const footerBiz = document.getElementById('ed-footer-biz');
  if (footerBiz) {
    footerBiz.innerHTML = `
      <span>${escapeHtml(t.bizNameLabel)} <strong>${escapeHtml(company)}</strong></span>
      <span aria-hidden="true">·</span>
      <span>${escapeHtml(t.bizRegLabel)} <span class="ed-footer-mono">${escapeHtml(BIZ.registrationNumber || '')}</span></span>
      <span aria-hidden="true">·</span>
      <span>${escapeHtml(t.bizContactLabel)} <button type="button" data-action="copy-email" data-email="${escapeHtml(BIZ.email || '')}" class="ed-copy-btn">${escapeHtml(BIZ.email || '')}</button></span>
    `;
  }

  const footerCopy = document.getElementById('ed-footer-copy');
  if (footerCopy) {
    footerCopy.textContent = `© ${BIZ.year || new Date().getFullYear()} ${company}`;
  }

  const privacyLink = document.getElementById('ed-footer-privacy');
  if (privacyLink) privacyLink.textContent = t.privacyLabel;
  const termsLink = document.getElementById('ed-footer-terms');
  if (termsLink) termsLink.textContent = t.termsLabel;
}

function renderCategoryChips() {
  const container = document.getElementById('ed-category-chips');
  if (!container) return;
  const t = I18N[state.lang];
  const tokens = collectPrimaryCategoryTokens(SERVICES);
  const counts = countByCategoryTokens(SERVICES, tokens);

  const allPressed = state.category === null;
  const chips = [
    `<button type="button" class="ed-chip" data-category="" aria-pressed="${allPressed}">
      <span>${escapeHtml(t.allCategory)}</span>
      <span class="ed-chip-count">${SERVICES.length}</span>
    </button>`,
  ];

  for (const tok of tokens) {
    const label = state.lang === 'en' ? tok.en : tok.ko;
    const count = counts.get(tok.key) ?? 0;
    const pressed = state.category === tok.key;
    chips.push(
      `<button type="button" class="ed-chip" data-category="${escapeHtml(tok.key)}" aria-pressed="${pressed}">
        <span>${escapeHtml(label)}</span>
        <span class="ed-chip-count">${count}</span>
      </button>`
    );
  }

  container.innerHTML = chips.join('');
}

/* --- A1: 목록 렌더러 — 초기 1회 DOM 구축 후 hidden 토글만으로 전환 --- */
const listEl = document.getElementById('ed-service-list');
const emptyEl = document.getElementById('ed-empty-state');
const paginationEl = document.getElementById('ed-pagination');
const listRenderer = listEl ? createListRenderer({ listEl, emptyEl }) : null;

// 서비스 데이터 → 렌더러 표시 모델(초기 구축과 부분 갱신에서 재사용).
function toDisplay(svc) {
  const t = I18N[state.lang];
  const name = svc.name?.[state.lang] || svc.name?.ko || svc.id;
  const desc = svc.description?.[state.lang] || svc.description?.ko || '';
  const cat = svc.category?.[state.lang] || svc.category?.ko || '';
  const statusLabel = svc.status?.[state.lang] || svc.status?.ko || '';
  const iconHtml = svc.iconUrl
    ? `<img src="${escapeHtml(svc.iconUrl)}" alt="" width="24" height="24" loading="lazy" decoding="async" data-fallback-icon="${escapeHtml(svc.id)}" />`
    : svc.iconSvg || '';
  return {
    id: svc.id,
    name,
    desc,
    cat,
    statusLabel,
    statusTone: svc.statusTone || 'active',
    domain: svc.domain,
    url: svc.url,
    iconUrl: svc.iconUrl || '',
    iconSvg: svc.iconSvg || '',
    iconHtml,
    openLabel: t.openLabel,
    newTabLabel: t.newTabLabel,
  };
}

let displayCacheSource = null;
let displayCacheLang = '';
let displayCacheAll = [];
let renderedContentSource = null;
let renderedContentLang = '';

function getDisplayModels() {
  if (displayCacheSource !== SERVICES || displayCacheLang !== state.lang) {
    displayCacheAll = SERVICES.map(toDisplay);
    displayCacheSource = SERVICES;
    displayCacheLang = state.lang;
  }
  return displayCacheAll;
}

function renderServiceList() {
  if (!listRenderer) return;
  const t = I18N[state.lang];

  // 노드 생성·정리·텍스트 갱신은 데이터/언어 변경 시에만 수행하고, 검색·페이지 전환은 hidden 토글만 한다.
  const allDisplay = getDisplayModels();
  if (renderedContentSource !== SERVICES || renderedContentLang !== state.lang) {
    listRenderer.ensureNodes(allDisplay);
    listRenderer.pruneNodes(SERVICES.map((s) => s.id));
    listRenderer.updateNodeContent(allDisplay);
    renderedContentSource = SERVICES;
    renderedContentLang = state.lang;
  }

  const filtered = visibleServices(SERVICES, {
    categoryKey: state.category,
    query: state.query,
  });

  if (filtered.length === 0) {
    listRenderer.applyVisible([]);
    listRenderer.setEmpty({ visible: false, title: t.emptyTitle, reset: t.emptyReset });
    if (paginationEl) {
      paginationEl.hidden = true;
      paginationEl.innerHTML = '';
    }
    return;
  }
  listRenderer.setEmpty({ visible: true });

  const pageSize = Number.isFinite(state.pageSize) ? Math.max(1, state.pageSize) : filtered.length;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  if (state.page > totalPages) state.page = totalPages;
  if (state.page < 1) state.page = 1;

  const start = (state.page - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  // hidden 토글: 페이지에 포함된 항목만 표시한다(모바일은 pageSize가 Infinity라 전체 표시).
  listRenderer.applyVisible(pageItems.map((svc) => svc.id));

  if (paginationEl) {
    const activeEl = document.activeElement;
    const focusedAction =
      activeEl instanceof HTMLElement && paginationEl.contains(activeEl)
        ? activeEl.dataset.action
        : null;

    if (totalPages <= 1) {
      paginationEl.hidden = true;
      paginationEl.innerHTML = '';
    } else {
      paginationEl.hidden = false;
      paginationEl.innerHTML = `
        <button type="button" class="ed-page-btn" data-action="prev-page" ${state.page <= 1 ? 'disabled' : ''}>← ${escapeHtml(t.prevPage)}</button>
        <span class="ed-page-info" aria-live="polite" aria-atomic="true">${state.page} / ${totalPages}</span>
        <button type="button" class="ed-page-btn" data-action="next-page" ${state.page >= totalPages ? 'disabled' : ''}>${escapeHtml(t.nextPage)} →</button>
      `;

      if (focusedAction === 'prev-page' || focusedAction === 'next-page') {
        const sameBtn = paginationEl.querySelector(`[data-action="${focusedAction}"]`);
        const oppositeAction = focusedAction === 'prev-page' ? 'next-page' : 'prev-page';
        const oppositeBtn = paginationEl.querySelector(`[data-action="${oppositeAction}"]`);
        if (sameBtn && !sameBtn.disabled) {
          sameBtn.focus();
        } else if (oppositeBtn && !oppositeBtn.disabled) {
          oppositeBtn.focus();
        }
      }
    }
  }
}

let searchDebounceTimer = null;

function clearSearchDebounce() {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
}

function renderAll() {
  clearSearchDebounce();
  renderHeaderAndHero();
  renderCategoryChips();
  renderServiceList();
  // A2: 상태 변경을 URL에 반영(공유 링크·새로고침 복원).
  writeUrlState(state);
}

function getTotalPages() {
  if (!Number.isFinite(state.pageSize)) return 1;
  const filteredCount = visibleServices(SERVICES, {
    categoryKey: state.category,
    query: state.query,
  }).length;
  if (filteredCount === 0) return 1;
  const pageSize = Math.max(1, state.pageSize);
  return Math.max(1, Math.ceil(filteredCount / pageSize));
}

function goToPage(nextPage) {
  const totalPages = getTotalPages();
  const targetPage = Math.max(1, Math.min(totalPages, nextPage));
  if (targetPage === state.page) return false;
  state.page = targetPage;
  renderServiceList();
  return true;
}

function normalizeWheelDelta(delta, deltaMode) {
  if (deltaMode === 1) return delta * 32;
  if (deltaMode === 2) return delta * 320;
  return delta;
}

function canScrollListInternally(listNode, direction) {
  if (!listNode || listNode.scrollHeight <= listNode.clientHeight + 1) return false;
  if (direction > 0) return listNode.scrollTop + listNode.clientHeight < listNode.scrollHeight - 1;
  return listNode.scrollTop > 1;
}

/* --- Live Sync --- */
let lastAutoSyncAt = 0;

function cacheBustIconUrl(url, bustToken) {
  if (!url || !bustToken) return url;
  try {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.set('_v', String(bustToken));
    return parsed.href;
  } catch {
    return url;
  }
}

async function refreshServices(options = {}) {
  if (state.syncing) return;
  const silent = Boolean(options.silent);
  const t = I18N[state.lang];
  const syncBtn = document.getElementById('ed-sync-btn');
  state.syncing = true;
  if (syncBtn) {
    syncBtn.dataset.syncing = 'true';
    syncBtn.disabled = true;
    syncBtn.setAttribute('aria-busy', 'true');
  }
  if (!silent) showToast(t.syncing);

  try {
    const url = silent ? '/projects.json' : `/projects.json?_v=${Date.now()}`;
    const res = await fetch(url, { cache: silent ? 'default' : 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.projects)) throw new Error('Invalid payload');
    if (silent && data.updatedAt && appliedUpdatedAt && data.updatedAt <= appliedUpdatedAt) return;

    const prevById = new Map(SERVICES.map((s) => [s.id, s]));
    SERVICES = data.projects.map((p) => {
      const id = p.id;
      const prev = prevById.get(id);
      const resolved = resolveServiceStatus(p.status);
      const name = resolveLocalizedPair(p.name, id);
      const category = { ko: p.category, en: p.categoryEn ?? prev?.category?.en ?? p.category };
      const rawIcon = typeof p.icon === 'string' ? p.icon : prev?.iconUrl || '';
      return ensureNeuralFields({
        id,
        name,
        shortName: p.shortName ?? prev?.shortName ?? name,
        category,
        tags: Array.isArray(p.tags) ? p.tags : prev?.tags,
        status: resolved.label,
        statusTone: resolved.tone,
        description: { ko: p.description, en: p.descriptionEn ?? prev?.description?.en ?? p.description },
        domain: p.hostname || new URL(p.url).hostname,
        url: p.url,
        platforms: Array.isArray(p.platforms) ? p.platforms : ['Web'],
        iconSvg: prev?.iconSvg || '',
        iconUrl: cacheBustIconUrl(rawIcon, bust),
      });
    });

    if (data.updatedAt) {
      appliedUpdatedAt = data.updatedAt;
      BIZ.updatedLabel = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(data.updatedAt));
    }

    renderAll();
    if (!silent) showToast(I18N[state.lang].syncDone(SERVICES.length));
  } catch {
    if (!silent) showToast(I18N[state.lang].syncFail);
  } finally {
    if (silent) lastAutoSyncAt = Date.now();
    state.syncing = false;
    if (syncBtn) {
      syncBtn.dataset.syncing = 'false';
      syncBtn.disabled = false;
      syncBtn.removeAttribute('aria-busy');
    }
  }
}

/* --- Events --- */
document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action], [data-category]');
  if (!target) return;

  if (target.dataset.category !== undefined) {
    state.category = target.dataset.category || null;
    state.page = 1;
    renderAll();
    return;
  }

  const action = target.dataset.action;
  if (action === 'set-lang') {
    const nextLang = target.dataset.lang === 'en' ? 'en' : 'ko';
    if (nextLang !== state.lang) {
      state.lang = nextLang;
      saveLangPref(nextLang);
      renderAll();
    }
  } else if (action === 'refresh-services') {
    if (state.syncing) {
      showToast(I18N[state.lang].syncing);
      return;
    }
    refreshServices();
  } else if (action === 'prev-page') {
    goToPage(state.page - 1);
  } else if (action === 'next-page') {
    goToPage(state.page + 1);
  } else if (action === 'reset-filters') {
    state.category = null;
    state.query = '';
    state.page = 1;
    const input = document.getElementById('ed-search-input');
    if (input) input.value = '';
    renderAll();
  } else if (action === 'copy-email') {
    const email = target.dataset.email || BIZ.email;
    if (!email) return;
    if (!navigator.clipboard?.writeText) {
      showToast(I18N[state.lang].copyFail);
      return;
    }
    navigator.clipboard
      .writeText(email)
      .then(() => {
        showToast(I18N[state.lang].copied(email));
      })
      .catch(() => {
        showToast(I18N[state.lang].copyFail);
      });
  }
});

const searchInput = document.getElementById('ed-search-input');
if (searchInput) {
  searchInput.addEventListener('input', (event) => {
    state.query = event.target.value;
    state.page = 1;
    writeUrlState(state);
    clearSearchDebounce();
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null;
      renderServiceList();
    }, SEARCH_DEBOUNCE_MS);
  });
}

// A2: 브라우저 뒤로가기/앞으로가기(popstate)로 URL 상태를 복원한다.
window.addEventListener('popstate', () => {
  const urlState = readUrlState();
  if (!urlState) return;
  let changed = false;
  if (urlState.lang && urlState.lang !== state.lang) {
    state.lang = urlState.lang;
    saveLangPref(state.lang);
    changed = true;
  }
  const category = urlState.category ?? null;
  if (category !== state.category) {
    state.category = category;
    changed = true;
  }
  const query = urlState.query ?? '';
  if (query !== state.query) {
    state.query = query;
    const input = document.getElementById('ed-search-input');
    if (input) input.value = query;
    changed = true;
  }
  if (changed) {
    state.page = 1;
    renderAll();
  }
});

document.addEventListener('keydown', (event) => {
  const input = document.getElementById('ed-search-input');
  if (!input) return;
  if (event.key === '/' && document.activeElement !== input && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    input.focus();
  } else if (event.key === 'Escape' && document.activeElement === input) {
    if (state.query) {
      state.query = '';
      state.page = 1;
      input.value = '';
      renderAll();
    } else {
      input.blur();
    }
  } else if (document.activeElement !== input && !event.metaKey && !event.ctrlKey && !event.altKey) {
    // 입력/버튼/링크 등 인터랙티브 요소가 포커스된 상태에서는 화살표 키를 가로채지 않는다.
    const active = document.activeElement;
    const interactive =
      active instanceof HTMLElement &&
      (active.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(active.tagName));
    if (interactive) return;
    if (event.key === 'ArrowLeft') {
      goToPage(state.page - 1);
    } else if (event.key === 'ArrowRight') {
      goToPage(state.page + 1);
    }
  }
});

const serviceListEl = document.getElementById('ed-service-list');
let pointerRaf = null;
let pendingPointer = null;
let hoverLink = null;
let hoverRect = null;

function invalidateHoverRect() {
  hoverRect = null;
}

if (serviceListEl) {
  serviceListEl.addEventListener('pointermove', (event) => {
    pendingPointer = { target: event.target, clientX: event.clientX, clientY: event.clientY };
    if (pointerRaf !== null) return;
    pointerRaf = requestAnimationFrame(() => {
      pointerRaf = null;
      const pending = pendingPointer;
      pendingPointer = null;
      if (!pending || !(pending.target instanceof Element)) return;
      const link = pending.target.closest('.ed-row-link');
      if (!link) return;
      if (link !== hoverLink || !hoverRect) {
        hoverLink = link;
        hoverRect = link.getBoundingClientRect();
      }
      link.style.setProperty('--mx', `${pending.clientX - hoverRect.left}px`);
      link.style.setProperty('--my', `${pending.clientY - hoverRect.top}px`);
    });
  });
  serviceListEl.addEventListener('pointerleave', () => {
    hoverLink = null;
    hoverRect = null;
  });
  window.addEventListener('scroll', invalidateHoverRect, { passive: true, capture: true });
}

const scrollContainer =
  document.getElementById('main-content') || document.querySelector('.ed-directory-section');

let wheelAccum = 0;
let lastWheelAt = 0;
let wheelLockUntil = 0;
let touchStart = null;

if (scrollContainer) {
  scrollContainer.addEventListener(
    'wheel',
    (event) => {
      if (window.innerWidth < 768 || !Number.isFinite(state.pageSize)) return;
      if (event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest('textarea, select')) return;
      if (getTotalPages() <= 1) return;

      const dx = normalizeWheelDelta(event.deltaX, event.deltaMode);
      const dy = normalizeWheelDelta(event.deltaY, event.deltaMode);
      const isVertical = Math.abs(dy) >= Math.abs(dx);
      const primary = isVertical ? dy : dx;
      if (primary === 0) return;

      const dir = primary > 0 ? 1 : -1;
      if (
        isVertical &&
        serviceListEl &&
        event.target instanceof Node &&
        serviceListEl.contains(event.target) &&
        canScrollListInternally(serviceListEl, dir)
      ) {
        return;
      }

      event.preventDefault();

      const now = Date.now();
      if (now < wheelLockUntil) {
        wheelAccum = 0;
        lastWheelAt = now;
        return;
      }

      if (now - lastWheelAt > WHEEL_RESET_MS || (wheelAccum !== 0 && Math.sign(wheelAccum) !== dir)) {
        wheelAccum = 0;
      }

      lastWheelAt = now;
      wheelAccum += primary;

      if (Math.abs(wheelAccum) < WHEEL_THRESHOLD) return;

      wheelAccum = 0;
      const changed = goToPage(state.page + dir);
      if (changed) {
        wheelLockUntil = now + WHEEL_COOLDOWN_MS;
      }
    },
    { passive: false }
  );

  scrollContainer.addEventListener(
    'touchstart',
    (event) => {
      if (window.innerWidth < 768 || !Number.isFinite(state.pageSize) || getTotalPages() <= 1) {
        touchStart = null;
        return;
      }
      if (event.touches.length !== 1) {
        touchStart = null;
        return;
      }
      const touch = event.touches[0];
      touchStart = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
        target: event.target,
      };
    },
    { passive: true }
  );

  scrollContainer.addEventListener(
    'touchend',
    (event) => {
      if (!touchStart || event.changedTouches.length !== 1) {
        touchStart = null;
        return;
      }
      const start = touchStart;
      touchStart = null;
      if (window.innerWidth < 768 || !Number.isFinite(state.pageSize) || getTotalPages() <= 1) return;

      const touch = event.changedTouches[0];
      const dx = start.x - touch.clientX;
      const dy = start.y - touch.clientY;
      const elapsed = Date.now() - start.time;
      if (elapsed > TOUCH_SWIPE_MAX_MS || Math.max(Math.abs(dx), Math.abs(dy)) < TOUCH_SWIPE_THRESHOLD) {
        return;
      }

      const isVertical = Math.abs(dy) >= Math.abs(dx);
      const primary = isVertical ? dy : dx;
      const dir = primary > 0 ? 1 : -1;
      if (
        !isVertical ||
        !serviceListEl ||
        !(start.target instanceof Node) ||
        !serviceListEl.contains(start.target) ||
        !canScrollListInternally(serviceListEl, dir)
      ) {
        goToPage(state.page + dir);
      }
    },
    { passive: true }
  );
}

let resizeRaf = null;
function syncAdaptivePageSize() {
  const next = computeAdaptivePageSize();
  if (next !== state.pageSize) {
    state.pageSize = next;
    renderServiceList();
  }
}

window.addEventListener('resize', () => {
  invalidateHoverRect();
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(syncAdaptivePageSize);
});

// Initial hydration
// A2: URL에서 복원한 검색어를 input에도 반영한다(popstate 복원은 위 이벤트 리스너에서 처리).
if (state.query) {
  const initialInput = document.getElementById('ed-search-input');
  if (initialInput) initialInput.value = state.query;
}
state.pageSize = computeAdaptivePageSize();
renderAll();
document.fonts?.ready?.then(syncAdaptivePageSize);

// 로드 시 KV 최신 목록으로 조용히 동기화하고 탭 복귀 시에도 재확인한다(번들 데이터가 낡은 경우 갱신).
refreshServices({ silent: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastAutoSyncAt > AUTO_SYNC_VISIBILITY_GAP_MS) {
    refreshServices({ silent: true });
  }
});
