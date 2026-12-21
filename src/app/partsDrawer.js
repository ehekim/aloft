/**
 * Aloft — Katlanır Hiyerarşik Parça Listesi (21 Parça)
 *
 * Küçük veya gizli parçalara klavye ve fareyle doğrudan ulaşım sağlar.
 * Dar ekranda (<= 800 px) CSS ile alt çekmece olarak konumlanır.
 */

export function createPartsDrawer({
  drawerEl,
  treeEl,
  countEl = null,
  toggleBtn,
  closeBtn = null,
  partsData,
  onHoverPart = null,
  onSelectPart = null
}) {
  if (!drawerEl || !treeEl || !partsData) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      toggle: () => {},
      setActivePart: () => {},
      setPartsData: () => {},
      dispose: () => {}
    };
  }

  /** @type {Array<{ id: string, btn: HTMLButtonElement, depth: number, hasChildren: boolean }>} */
  const items = [];
  const btnById = new Map();
  let focusedIdx = 0;

  const shortLabel = (node) => node.kisaAd || (node.id === 'esp32_devkit' ? 'ESP32 DevKit V1' : node.ad);

  const buildTree = (node, depth = 0) => {
    const hasChildren = Array.isArray(node.cocuklar) && node.cocuklar.length > 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'parts-tree-item';
    btn.setAttribute('role', 'treeitem');
    btn.setAttribute('aria-level', String(depth + 1));
    btn.setAttribute('aria-selected', 'false');
    btn.dataset.partId = node.id;
    btn.style.paddingLeft = `${12 + depth * 16}px`;
    btn.tabIndex = items.length === 0 ? 0 : -1;

    const textSpan = document.createElement('span');
    textSpan.className = 'parts-tree-label';
    textSpan.textContent = shortLabel(node);
    btn.appendChild(textSpan);

    if (hasChildren) {
      const badge = document.createElement('span');
      badge.className = 'parts-tree-chevron';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = '›';
      btn.appendChild(badge);
    }

    const idx = items.length;
    btn.addEventListener('pointerenter', () => onHoverPart?.(node.id));
    btn.addEventListener('focus', () => {
      focusedIdx = idx;
      onHoverPart?.(node.id);
    });
    btn.addEventListener('click', () => {
      focusedIdx = idx;
      onSelectPart?.(node.id);
      if (window.innerWidth <= 800) {
        close({ restoreFocus: false });
      }
    });

    treeEl.appendChild(btn);
    items.push({ id: node.id, btn, depth, hasChildren });
    btnById.set(node.id, btn);

    if (hasChildren) {
      for (const child of node.cocuklar) {
        buildTree(child, depth + 1);
      }
    }
  };

  const setPartsData = (nextPartsData) => {
    items.length = 0;
    btnById.clear();
    focusedIdx = 0;
    treeEl.innerHTML = '';
    if (nextPartsData) buildTree(nextPartsData, 0);
    if (countEl) countEl.textContent = `(${items.length})`;
  };

  treeEl.innerHTML = '';
  buildTree(partsData, 0);
  if (countEl) countEl.textContent = `(${items.length})`;

  const focusItem = (idx) => {
    if (items.length === 0) return;
    const clamped = (idx + items.length) % items.length;
    items[focusedIdx]?.btn && (items[focusedIdx].btn.tabIndex = -1);
    focusedIdx = clamped;
    const nextItem = items[focusedIdx];
    nextItem.btn.tabIndex = 0;
    nextItem.btn.focus();
    onHoverPart?.(nextItem.id);
  };

  const handleTreeKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusItem(focusedIdx + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusItem(focusedIdx - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusItem(items.length - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    }
  };

  const handleTreePointerLeave = () => {
    onHoverPart?.(null);
  };

  const isOpen = () => !drawerEl.hidden;

  const open = ({ focusFirst = false } = {}) => {
    drawerEl.hidden = false;
    toggleBtn?.setAttribute('aria-expanded', 'true');
    toggleBtn?.classList.add('is-active');
    if (focusFirst && items[focusedIdx]) {
      items[focusedIdx].btn.focus();
    }
  };

  const close = ({ restoreFocus = false } = {}) => {
    if (drawerEl.hidden) return;
    drawerEl.hidden = true;
    toggleBtn?.setAttribute('aria-expanded', 'false');
    toggleBtn?.classList.remove('is-active');
    onHoverPart?.(null);
    if (restoreFocus) {
      toggleBtn?.focus();
    }
  };

  const toggle = () => {
    if (isOpen()) close({ restoreFocus: false });
    else open({ focusFirst: false });
  };

  const handleToggleClick = (e) => {
    e.stopPropagation();
    toggle();
  };

  const handleCloseClick = (e) => {
    e.stopPropagation();
    close({ restoreFocus: true });
  };

  const setActivePart = (activeId = null, currentLevelId = null) => {
    for (const item of items) {
      const isSelected = Boolean(activeId && item.id === activeId);
      const isLevel = Boolean(currentLevelId && item.id === currentLevelId);
      item.btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      item.btn.classList.toggle('is-selected', isSelected);
      item.btn.classList.toggle('is-level', isLevel && !isSelected);
    }
  };

  treeEl.addEventListener('keydown', handleTreeKeyDown);
  treeEl.addEventListener('pointerleave', handleTreePointerLeave);
  toggleBtn?.addEventListener('click', handleToggleClick);
  closeBtn?.addEventListener('click', handleCloseClick);

  const dispose = () => {
    treeEl.removeEventListener('keydown', handleTreeKeyDown);
    treeEl.removeEventListener('pointerleave', handleTreePointerLeave);
    toggleBtn?.removeEventListener('click', handleToggleClick);
    closeBtn?.removeEventListener('click', handleCloseClick);
    btnById.clear();
  };

  return {
    isOpen,
    open,
    close,
    toggle,
    setActivePart,
    setPartsData,
    getCount: () => items.length,
    dispose
  };
}
