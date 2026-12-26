// A1 렌더 전략: 초기 1회 <template> 기반으로 서비스 카드 DOM을 구축하고,
// 이후 필터/검색/페이지 전환은 hidden 속성 토글로만 처리한다.
// 근거: docs/benchmark-report/03e-ux-performance-vs-yunyun.md §1.2 —
// innerHTML 전체 재렌더(문자열 재파싱 + subtree 파괴/재구축)를 없애 long task와 INP를 직접 방어.
// 노드 참조가 유지되므로 이벤트 리스너(아이콘 폴백 등)를 재부착할 필요가 없다.

const ITEM_CLASS = 'ed-row-item';
const ICON_FALLBACK_ATTR = 'data-fallback-icon';

export function createListRenderer({ listEl, emptyEl, doc = document }) {
  let template = doc.getElementById('ed-service-template');
  if (!template) {
    template = doc.createElement('template');
    template.id = 'ed-service-template';
    template.innerHTML = `
      <li class="${ITEM_CLASS}">
        <a class="ed-row-link" target="_blank" rel="noopener noreferrer">
          <div class="ed-row-top">
            <div class="ed-row-identity">
              <div class="ed-row-icon" aria-hidden="true"></div>
              <div class="ed-row-name-wrap">
                <h2 class="ed-row-name"></h2>
                <span class="ed-row-domain"></span>
              </div>
            </div>
            <span class="ed-row-action">
              <span class="ed-status-dot" data-status="active"></span>
              <span class="ed-row-open"><span class="ed-row-open-label"></span> <span class="ed-row-arrow" aria-hidden="true">↗</span></span>
            </span>
          </div>
          <p class="ed-row-desc"></p>
          <div class="ed-row-meta"><span class="ed-row-cat"></span></div>
        </a>
      </li>
    `;
  }

  // 서비스 id → 노드. 규모 수십~수백 개 기준으로 초기 1회만 만든다.
  const nodes = new Map();

  // SSR로 렌더된 목록 마크업은 no-JS/SEO 폴백이며, JS가 동작하면 템플릿 기반 노드로 대체한다.
  // (기존 구현도 첫 렌더에서 innerHTML로 교체했으므로 동작 등가)
  listEl.replaceChildren();

  function buildNode(display) {
    const node = template.content.firstElementChild.cloneNode(true);
    node.dataset.serviceId = display.id;
    const link = node.querySelector('a.ed-row-link');
    link.href = display.url;
    applyDisplay(node, display);
    return node;
  }

  function applyDisplay(node, display) {
    const iconEl = node.querySelector('.ed-row-icon');
    const iconKey = display.iconUrl || display.iconSvg || '';
    if (node.dataset.iconKey !== iconKey) {
      iconEl.innerHTML = display.iconHtml;
      node.dataset.iconKey = iconKey;
      bindIconFallback(node, display);
    }
    node.querySelector('.ed-row-name').textContent = display.name;
    node.querySelector('.ed-row-domain').textContent = display.domain;
    const dot = node.querySelector('.ed-status-dot');
    dot.dataset.status = display.statusTone || 'active';
    dot.title = display.statusLabel;
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', display.statusLabel);
    node.querySelector('.ed-row-open-label').textContent = display.openLabel;
    node.querySelector('.ed-row-desc').textContent = display.desc;
    node.querySelector('.ed-row-cat').textContent = display.cat;
  }

  function bindIconFallback(node, display) {
    const img = node.querySelector(`img[${ICON_FALLBACK_ATTR}]`);
    if (!img) return;
    img.addEventListener(
      'error',
      () => {
        if (display.iconSvg) {
          const iconEl = node.querySelector('.ed-row-icon');
          iconEl.innerHTML = display.iconSvg;
          delete node.dataset.iconKey;
        }
      },
      { once: true }
    );
  }

  // 신규 서비스만 노드를 만든다. 기존 노드는 재사용한다.
  function ensureNodes(displayList) {
    const created = [];
    for (const display of displayList) {
      if (!nodes.has(display.id)) {
        const node = buildNode(display);
        node.hidden = true;
        nodes.set(display.id, node);
        created.push(node);
      }
    }
    if (created.length > 0) {
      listEl.append(...created);
    }
  }

  // 사라진 서비스의 노드를 제거한다(수동 동기화 후 목록 축소 대응).
  function pruneNodes(currentIds) {
    const alive = new Set(currentIds);
    for (const [id, node] of nodes) {
      if (!alive.has(id)) {
        node.remove();
        nodes.delete(id);
      }
    }
  }

  // 언어 전환·데이터 갱신 시 텍스트/아이콘만 부분 갱신한다. 숨김 카드도 포함해 갱신해야
  // 이후 필터 해제 시 이전 언어 텍스트가 남지 않는다.
  function updateNodeContent(displayList) {
    for (const display of displayList) {
      const node = nodes.get(display.id);
      if (node) applyDisplay(node, display);
    }
  }

  /**
   * hidden 토글로 가시성을 결정한다.
   * - visibleIds: 현재 페이지(모바일은 필터 전체)에 표시할 서비스 id 목록(순서 유지)
   * - 노드는 DOM에 남아 있고 display:none으로만 숨겨져 탭 순서·접근성 트리에서 제외된다
   */
  function applyVisible(visibleIds) {
    const visible = new Set(visibleIds);
    for (const [id, node] of nodes) {
      node.hidden = !visible.has(id);
    }
  }

  function setEmpty({ visible, title, reset }) {
    if (visible) {
      emptyEl.hidden = true;
      return;
    }
    emptyEl.hidden = false;
    const msg = emptyEl.querySelector('#ed-empty-msg');
    if (msg && title !== undefined) msg.textContent = title;
    const btn = emptyEl.querySelector('#ed-empty-reset');
    if (btn && reset !== undefined) btn.textContent = reset;
  }

  // 가시 카드의 최대 실측 높이(적응형 pageSize 계산용). hidden 항목은 제외한다.
  function visibleCardHeight(minHeight) {
    let height = minHeight;
    for (const node of nodes.values()) {
      if (node.hidden) continue;
      const rect = node.getBoundingClientRect();
      if (rect.height > height) height = Math.ceil(rect.height);
    }
    return height;
  }

  return { nodes, ensureNodes, pruneNodes, updateNodeContent, applyVisible, setEmpty, visibleCardHeight };
}
