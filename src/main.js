import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { WorkerMessageHandler } from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
import {
  listComics,
  getComic,
  saveComic,
  updateComicProgress,
  deleteComic,
  loadPrefs,
  savePrefs,
} from './storage.js';
import { createDemoPdfBuffer } from './demoPdf.js';

globalThis.pdfjsWorker = { WorkerMessageHandler };

// ==================== STATE ====================

const state = {
  comics: [],
  searchQuery: '',
  sortBy: 'recent',
  prefs: loadPrefs(),

  // Active reader state
  activeComic: null,
  loadingTask: null,
  pdfDoc: null,
  totalPages: 0,
  currentPage: 1,
  renderTasks: [],
  renderVersion: 0,
  thumbsBuiltFor: null,
  verticalObserver: null,
  verticalPageTracker: null,
  hudHidden: false,
};

// ==================== DOM REFS ====================

const $ = (id) => document.getElementById(id);

const els = {
  libraryView: $('library-view'),
  readerView: $('reader-view'),
  fileInput: $('file-input'),
  dropZone: $('drop-zone'),
  btnPickFiles: $('btn-pick-files'),
  btnLoadDemo: $('btn-load-demo'),
  importStatus: $('import-status'),
  importStatusText: $('import-status-text'),
  shelfSection: $('shelf-section'),
  shelfCount: $('shelf-count'),
  comicGrid: $('comic-grid'),
  emptySearch: $('empty-search'),
  searchInput: $('search-input'),
  sortSelect: $('sort-select'),

  // Reader
  btnBack: $('btn-back'),
  readerTitle: $('reader-title'),
  readerPageBadge: $('reader-page-badge'),
  modeBtns: document.querySelectorAll('.seg-btn[data-mode]'),
  btnDirection: $('btn-direction'),
  directionLabel: $('direction-label'),
  btnFit: $('btn-fit'),
  fitLabel: $('fit-label'),
  btnZoomOut: $('btn-zoom-out'),
  btnZoomReset: $('btn-zoom-reset'),
  btnZoomIn: $('btn-zoom-in'),
  btnTheme: $('btn-theme'),
  btnThumbs: $('btn-thumbs'),
  btnFullscreen: $('btn-fullscreen'),

  thumbsDrawer: $('thumbs-drawer'),
  btnCloseThumbs: $('btn-close-thumbs'),
  thumbsList: $('thumbs-list'),

  readerStage: $('reader-stage'),
  readerLoading: $('reader-loading'),
  pageSpread: $('page-spread'),
  verticalFeed: $('vertical-feed'),
  navPrev: $('nav-prev'),
  navNext: $('nav-next'),

  btnPrevPage: $('btn-prev-page'),
  btnNextPage: $('btn-next-page'),
  pageScrubber: $('page-scrubber'),
  pageNumberInput: $('page-number-input'),
  pageTotalLabel: $('page-total-label'),
  toast: $('toast'),
};

// ==================== UTILITIES ====================

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2400);
}

function cleanTitle(filename) {
  return filename.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim() || 'Sem título';
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function makeComicId(name, size) {
  return `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}_${size}`;
}

async function generateCoverDataUrl(pdfDoc) {
  const page = await pdfDoc.getPage(1);
  const baseVp = page.getViewport({ scale: 1 });
  const targetWidth = 360;
  const scale = targetWidth / baseVp.width;
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas.toDataURL('image/jpeg', 0.82);
}

// ==================== LIBRARY / IMPORT ====================

async function refreshLibrary() {
  state.comics = await listComics();
  renderShelf();
}

function renderShelf() {
  const hasComics = state.comics.length > 0;
  els.shelfSection.classList.toggle('hidden', !hasComics);
  els.dropZone.classList.toggle('compact', hasComics);

  if (!hasComics) return;

  const q = state.searchQuery.trim().toLowerCase();
  let filtered = state.comics.filter((c) => c.title.toLowerCase().includes(q));

  filtered.sort((a, b) => {
    if (state.sortBy === 'title') return a.title.localeCompare(b.title, 'pt-BR');
    if (state.sortBy === 'added') return (b.addedAt || 0) - (a.addedAt || 0);
    return (b.lastReadAt || b.addedAt || 0) - (a.lastReadAt || a.addedAt || 0);
  });

  els.shelfCount.textContent =
    state.comics.length === 1 ? '1 HQ' : `${state.comics.length} HQs`;

  els.emptySearch.classList.toggle('hidden', filtered.length > 0);
  els.comicGrid.innerHTML = '';

  for (const comic of filtered) {
    const pct = comic.totalPages > 0
      ? Math.min(100, Math.round((comic.currentPage / comic.totalPages) * 100))
      : 0;
    const isFinished = comic.totalPages > 0 && comic.currentPage >= comic.totalPages;

    const card = document.createElement('article');
    card.className = 'comic-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Abrir ${comic.title}`);

    card.innerHTML = `
      <div class="comic-cover-wrap">
        <img class="comic-cover" src="${comic.coverUrl}" alt="Capa de ${comic.title.replace(/"/g, '&quot;')}" loading="lazy" />
        <span class="comic-badge ${isFinished ? 'done' : ''}">
          ${isFinished ? 'Lida' : `${pct}%`}
        </span>
        <button type="button" class="comic-delete" title="Remover da estante" aria-label="Remover ${comic.title.replace(/"/g, '&quot;')}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        </button>
      </div>
      <div class="comic-progress-track">
        <div class="comic-progress-fill" style="width: ${pct}%"></div>
      </div>
      <div class="comic-info">
        <h3 class="comic-title"></h3>
        <div class="comic-meta">Pág. ${comic.currentPage} de ${comic.totalPages} ${comic.size ? `• ${formatFileSize(comic.size)}` : ''}</div>
      </div>
    `;
    card.querySelector('.comic-title').textContent = comic.title;

    card.addEventListener('click', (e) => {
      if (e.target.closest('.comic-delete')) return;
      openComicById(comic.id);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openComicById(comic.id);
      }
    });

    card.querySelector('.comic-delete').addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteComic(comic.id);
      await refreshLibrary();
      showToast(`"${comic.title}" removida da estante`);
    });

    els.comicGrid.appendChild(card);
  }
}

async function importPdfBuffer(filename, arrayBuffer, openImmediately = false) {
  const id = makeComicId(filename, arrayBuffer.byteLength);
  const existing = await getComic(id);
  if (existing) {
    if (openImmediately) {
      await openComicRecord(existing);
    } else {
      showToast(`"${existing.title}" já está na estante`);
    }
    return existing;
  }

  // Pass a copy to PDF.js so the stored ArrayBuffer is never detached
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const coverUrl = await generateCoverDataUrl(pdfDoc);
  const totalPages = pdfDoc.numPages;
  await loadingTask.destroy();

  const record = {
    id,
    title: cleanTitle(filename),
    filename,
    size: arrayBuffer.byteLength,
    totalPages,
    currentPage: 1,
    coverUrl,
    addedAt: Date.now(),
    lastReadAt: Date.now(),
    data: arrayBuffer,
  };

  await saveComic(record);
  await refreshLibrary();

  if (openImmediately) {
    await openComicRecord(record);
  }
  return record;
}

async function handleFiles(fileList) {
  const pdfs = Array.from(fileList).filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
  );
  if (pdfs.length === 0) {
    showToast('Selecione apenas arquivos no formato PDF.');
    return;
  }

  els.importStatus.classList.remove('hidden');
  let lastImported = null;

  try {
    for (let i = 0; i < pdfs.length; i++) {
      const file = pdfs[i];
      els.importStatusText.textContent =
        pdfs.length > 1
          ? `Importando ${i + 1} de ${pdfs.length}: ${file.name}...`
          : `Carregando ${file.name}...`;
      const buffer = await file.arrayBuffer();
      lastImported = await importPdfBuffer(file.name, buffer, false);
    }
    showToast(
      pdfs.length === 1
        ? `"${lastImported.title}" adicionada!`
        : `${pdfs.length} HQs adicionadas à estante!`
    );
    // If the user imported a single comic, open it right away for instant reading
    if (pdfs.length === 1 && lastImported) {
      await openComicRecord(lastImported);
    }
  } catch (err) {
    console.error(err);
    showToast('Não foi possível ler este PDF. Verifique se o arquivo é válido.');
  } finally {
    els.importStatus.classList.add('hidden');
    els.fileInput.value = '';
  }
}

async function loadDemoComic() {
  els.importStatus.classList.remove('hidden');
  els.importStatusText.textContent = 'Carregando HQ de demonstração...';
  try {
    const buffer = createDemoPdfBuffer();
    const record = await importPdfBuffer('Aventuras do Observatório #01.pdf', buffer, true);
    if (record) showToast('HQ de demonstração aberta!');
  } catch (err) {
    console.error(err);
    showToast(`Erro ao carregar a HQ de demonstração: ${err?.message || err}`);
  } finally {
    els.importStatus.classList.add('hidden');
  }
}

// ==================== READER CORE ====================

function applyReaderPrefsUI() {
  const { mode, direction, fit, zoom, theme } = state.prefs;

  els.readerView.dataset.theme = theme;

  els.modeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  els.directionLabel.textContent = direction === 'rtl' ? 'Mangá' : 'HQ';
  els.btnDirection.classList.toggle('active', direction === 'rtl');

  els.fitLabel.textContent = fit === 'width' ? 'Largura' : 'Altura';
  els.btnZoomReset.textContent = `${Math.round(zoom * 100)}%`;

  els.pageSpread.classList.toggle('rtl', direction === 'rtl');
  els.pageSpread.classList.toggle('hidden', mode === 'vertical');
  els.verticalFeed.classList.toggle('hidden', mode !== 'vertical');
  els.readerStage.classList.toggle('vertical-mode', mode === 'vertical');
  els.readerStage.classList.toggle('fit-width-mode', fit === 'width' || zoom > 1.05);

  els.navPrev.classList.toggle('hidden', mode === 'vertical');
  els.navNext.classList.toggle('hidden', mode === 'vertical');
}

function cancelActiveRenders() {
  for (const task of state.renderTasks) {
    try {
      task.cancel();
    } catch {
      // ignore
    }
  }
  state.renderTasks = [];
}

function cleanupVerticalObservers() {
  if (state.verticalObserver) {
    state.verticalObserver.disconnect();
    state.verticalObserver = null;
  }
  if (state.verticalPageTracker) {
    state.verticalPageTracker.disconnect();
    state.verticalPageTracker = null;
  }
}

async function openComicById(id) {
  const record = await getComic(id);
  if (!record) {
    showToast('HQ não encontrada.');
    return;
  }
  await openComicRecord(record);
}

async function openComicRecord(record) {
  closeReaderResources();

  state.activeComic = record;
  els.readerTitle.textContent = record.title;
  els.libraryView.classList.add('hidden');
  els.readerView.classList.remove('hidden');
  els.readerLoading.classList.remove('hidden');
  els.thumbsDrawer.classList.add('hidden');
  els.btnThumbs.classList.remove('active');
  state.hudHidden = false;
  els.readerView.classList.remove('hud-hidden');

  applyReaderPrefsUI();

  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(record.data.slice(0)),
    });
    state.loadingTask = loadingTask;
    state.pdfDoc = await loadingTask.promise;
    state.totalPages = state.pdfDoc.numPages;
    state.currentPage = Math.min(Math.max(1, record.currentPage || 1), state.totalPages);
    state.thumbsBuiltFor = null;

    els.pageScrubber.max = String(state.totalPages);
    els.pageNumberInput.max = String(state.totalPages);
    els.pageTotalLabel.textContent = `/ ${state.totalPages}`;

    updatePageIndicators();
    await renderCurrentView();
    els.readerStage.focus();
  } catch (err) {
    console.error(err);
    showToast('Erro ao abrir o arquivo PDF.');
    closeReader();
  } finally {
    els.readerLoading.classList.add('hidden');
  }
}

function closeReaderResources() {
  cancelActiveRenders();
  cleanupVerticalObservers();
  if (state.loadingTask) {
    state.loadingTask.destroy().catch(() => {});
    state.loadingTask = null;
  }
  state.pdfDoc = null;
  els.pageSpread.innerHTML = '';
  els.verticalFeed.innerHTML = '';
}

async function closeReader() {
  if (document.fullscreenElement) {
    try {
      await document.exitFullscreen();
    } catch {
      // ignore
    }
  }
  closeReaderResources();
  state.activeComic = null;
  els.readerView.classList.add('hidden');
  els.libraryView.classList.remove('hidden');
  await refreshLibrary();
}

function getPagesForCurrentSpread() {
  const { mode } = state.prefs;
  const p = state.currentPage;
  if (mode !== 'double') return [p];
  // Cover page (1) stands alone; subsequent pages pair as (2,3), (4,5)...
  if (p === 1) return [1];
  const left = p % 2 === 0 ? p : p - 1;
  const pages = [left];
  if (left + 1 <= state.totalPages) pages.push(left + 1);
  return pages;
}

function updatePageIndicators() {
  const pages = getPagesForCurrentSpread();
  const label =
    pages.length === 2
      ? `${pages[0]}–${pages[1]} / ${state.totalPages}`
      : `${state.currentPage} / ${state.totalPages}`;
  els.readerPageBadge.textContent = label;
  els.pageScrubber.value = String(state.currentPage);
  els.pageNumberInput.value = String(state.currentPage);

  // Highlight active thumbnail if drawer is built
  if (state.thumbsBuiltFor === state.activeComic?.id) {
    els.thumbsList.querySelectorAll('.thumb-item').forEach((item) => {
      const num = Number(item.dataset.page);
      item.classList.toggle('active', pages.includes(num));
    });
  }

  // Persist reading progress asynchronously
  if (state.activeComic) {
    state.activeComic.currentPage = state.currentPage;
    updateComicProgress(state.activeComic.id, state.currentPage).catch(() => {});
  }
}

function computePageScale(baseViewport, isDouble) {
  const stageW = Math.max(300, els.readerStage.clientWidth - 40);
  const stageH = Math.max(300, els.readerStage.clientHeight - 36);
  const { fit, zoom, mode } = state.prefs;

  let baseScale;
  if (mode === 'vertical') {
    const targetW = Math.min(stageW, 920);
    baseScale = targetW / baseViewport.width;
  } else if (fit === 'width') {
    const availW = isDouble ? (stageW - 12) / 2 : stageW;
    baseScale = availW / baseViewport.width;
  } else {
    // Fit height, while ensuring it also doesn't overflow horizontally in double mode
    const scaleH = stageH / baseViewport.height;
    const availW = isDouble ? (stageW - 12) / 2 : stageW;
    const scaleW = availW / baseViewport.width;
    baseScale = Math.min(scaleH, scaleW);
  }

  return Math.max(0.25, baseScale * zoom);
}

async function renderPageToCanvas(pageNum, isDouble) {
  const page = await state.pdfDoc.getPage(pageNum);
  const baseVp = page.getViewport({ scale: 1 });
  const cssScale = computePageScale(baseVp, isDouble);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const cssVp = page.getViewport({ scale: cssScale });
  const renderVp = page.getViewport({ scale: cssScale * dpr });

  const canvas = document.createElement('canvas');
  canvas.className = 'page-canvas';
  canvas.width = Math.round(renderVp.width);
  canvas.height = Math.round(renderVp.height);
  canvas.style.width = `${Math.round(cssVp.width)}px`;
  canvas.style.height = `${Math.round(cssVp.height)}px`;

  const ctx = canvas.getContext('2d', { alpha: false });
  const task = page.render({ canvasContext: ctx, viewport: renderVp });
  state.renderTasks.push(task);

  try {
    await task.promise;
  } catch (err) {
    if (err?.name !== 'RenderingCancelledException') throw err;
  }
  return canvas;
}

async function renderCurrentView() {
  if (!state.pdfDoc) return;
  cancelActiveRenders();
  cleanupVerticalObservers();
  const version = ++state.renderVersion;

  if (state.prefs.mode === 'vertical') {
    await renderVerticalMode(version);
    return;
  }

  const pages = getPagesForCurrentSpread();
  const isDouble = pages.length === 2;
  els.pageSpread.innerHTML = '';

  const canvases = [];
  for (const num of pages) {
    if (version !== state.renderVersion) return;
    const canvas = await renderPageToCanvas(num, isDouble);
    if (version !== state.renderVersion) return;
    canvases.push(canvas);
  }

  els.pageSpread.innerHTML = '';
  for (const c of canvases) {
    els.pageSpread.appendChild(c);
  }
  els.readerStage.scrollTop = 0;
}

async function renderVerticalMode(version) {
  els.verticalFeed.innerHTML = '';
  const firstPage = await state.pdfDoc.getPage(1);
  if (version !== state.renderVersion) return;

  const baseVp = firstPage.getViewport({ scale: 1 });
  const cssScale = computePageScale(baseVp, false);
  const estW = Math.round(baseVp.width * cssScale);
  const estH = Math.round(baseVp.height * cssScale);

  const slots = [];
  for (let i = 1; i <= state.totalPages; i++) {
    const slot = document.createElement('div');
    slot.className = 'vertical-page-slot';
    slot.dataset.page = String(i);
    slot.style.width = `${estW}px`;
    slot.style.minHeight = `${estH}px`;
    slot.innerHTML = `<span class="vertical-page-num">${i}</span>`;
    els.verticalFeed.appendChild(slot);
    slots.push(slot);
  }

  // Lazy render pages near viewport
  state.verticalObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const slot = entry.target;
        if (slot.dataset.rendered === '1') continue;
        slot.dataset.rendered = '1';
        const num = Number(slot.dataset.page);
        renderPageToCanvas(num, false)
          .then((canvas) => {
            if (version !== state.renderVersion) return;
            slot.style.width = canvas.style.width;
            slot.style.minHeight = canvas.style.height;
            slot.prepend(canvas);
          })
          .catch(() => {});
      }
    },
    { root: els.readerStage, rootMargin: '700px 0px' }
  );

  // Track currently visible page for scrubber & progress saving
  state.verticalPageTracker = new IntersectionObserver(
    (entries) => {
      let best = null;
      for (const entry of entries) {
        if (entry.isIntersecting) {
          if (!best || entry.intersectionRatio > best.intersectionRatio) {
            best = entry;
          }
        }
      }
      if (best) {
        const num = Number(best.target.dataset.page);
        if (num !== state.currentPage) {
          state.currentPage = num;
          updatePageIndicators();
        }
      }
    },
    { root: els.readerStage, threshold: [0.35, 0.6] }
  );

  slots.forEach((slot) => {
    state.verticalObserver.observe(slot);
    state.verticalPageTracker.observe(slot);
  });

  // Jump to current page
  const targetSlot = slots[state.currentPage - 1];
  if (targetSlot && state.currentPage > 1) {
    requestAnimationFrame(() => {
      targetSlot.scrollIntoView({ behavior: 'instant', block: 'start' });
    });
  }
}

// ==================== NAVIGATION ====================

function goToPage(pageNum) {
  if (!state.pdfDoc) return;
  const clamped = Math.min(Math.max(1, pageNum), state.totalPages);
  if (state.prefs.mode === 'vertical') {
    state.currentPage = clamped;
    updatePageIndicators();
    const slot = els.verticalFeed.querySelector(`.vertical-page-slot[data-page="${clamped}"]`);
    if (slot) slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (clamped === state.currentPage) return;
  state.currentPage = clamped;
  updatePageIndicators();
  renderCurrentView();
}

function stepForward() {
  if (!state.pdfDoc) return;
  if (state.prefs.mode === 'double') {
    const pages = getPagesForCurrentSpread();
    const next = pages[pages.length - 1] + 1;
    if (next <= state.totalPages) goToPage(next);
    else showToast('Você chegou à última página!');
  } else {
    if (state.currentPage < state.totalPages) goToPage(state.currentPage + 1);
    else showToast('Você chegou à última página!');
  }
}

function stepBackward() {
  if (!state.pdfDoc) return;
  if (state.prefs.mode === 'double') {
    const pages = getPagesForCurrentSpread();
    const prev = pages[0] - 1;
    if (prev >= 1) goToPage(prev);
  } else {
    if (state.currentPage > 1) goToPage(state.currentPage - 1);
  }
}

function navigateLeft() {
  if (state.prefs.direction === 'rtl') stepForward();
  else stepBackward();
}

function navigateRight() {
  if (state.prefs.direction === 'rtl') stepBackward();
  else stepForward();
}

// ==================== THUMBNAILS DRAWER ====================

function toggleThumbnails() {
  const willOpen = els.thumbsDrawer.classList.contains('hidden');
  els.thumbsDrawer.classList.toggle('hidden', !willOpen);
  els.btnThumbs.classList.toggle('active', willOpen);

  if (willOpen && state.activeComic && state.thumbsBuiltFor !== state.activeComic.id) {
    buildThumbnails();
  }
}

function buildThumbnails() {
  if (!state.pdfDoc || !state.activeComic) return;
  state.thumbsBuiltFor = state.activeComic.id;
  els.thumbsList.innerHTML = '';

  const comicId = state.activeComic.id;
  const activePages = getPagesForCurrentSpread();

  const thumbObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const item = entry.target;
        if (item.dataset.loaded === '1') continue;
        item.dataset.loaded = '1';
        const num = Number(item.dataset.page);
        renderThumb(num, item.querySelector('.thumb-canvas-wrap'), comicId);
      }
    },
    { root: els.thumbsList, rootMargin: '200px 0px' }
  );

  for (let i = 1; i <= state.totalPages; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `thumb-item ${activePages.includes(i) ? 'active' : ''}`;
    btn.dataset.page = String(i);
    btn.innerHTML = `
      <div class="thumb-canvas-wrap"></div>
      <span class="thumb-label">${i}</span>
    `;
    btn.addEventListener('click', () => {
      goToPage(i);
    });
    els.thumbsList.appendChild(btn);
    thumbObserver.observe(btn);
  }
}

async function renderThumb(pageNum, container, comicId) {
  if (!state.pdfDoc || state.activeComic?.id !== comicId) return;
  try {
    const page = await state.pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 140 / baseVp.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    if (state.activeComic?.id === comicId) {
      container.innerHTML = '';
      container.appendChild(canvas);
    }
  } catch {
    // ignore cancelled / closed
  }
}

// ==================== CONTROLS & EVENTS ====================

function setMode(mode) {
  if (state.prefs.mode === mode) return;
  state.prefs.mode = mode;
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  updatePageIndicators();
  renderCurrentView();
}

function toggleDirection() {
  state.prefs.direction = state.prefs.direction === 'ltr' ? 'rtl' : 'ltr';
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  showToast(
    state.prefs.direction === 'rtl'
      ? 'Modo Mangá (Direita → Esquerda)'
      : 'Modo HQ Ocidental (Esquerda → Direita)'
  );
}

function toggleFit() {
  state.prefs.fit = state.prefs.fit === 'height' ? 'width' : 'height';
  state.prefs.zoom = 1;
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  renderCurrentView();
}

function adjustZoom(delta) {
  const next = Math.min(2.5, Math.max(0.5, Number((state.prefs.zoom + delta).toFixed(2))));
  if (next === state.prefs.zoom) return;
  state.prefs.zoom = next;
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  renderCurrentView();
}

function resetZoom() {
  state.prefs.zoom = 1;
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  renderCurrentView();
}

function cycleTheme() {
  const order = ['dark', 'sepia', 'light'];
  const idx = (order.indexOf(state.prefs.theme) + 1) % order.length;
  state.prefs.theme = order[idx];
  savePrefs(state.prefs);
  applyReaderPrefsUI();
  const names = { dark: 'Fundo Escuro', sepia: 'Fundo Sépia', light: 'Fundo Claro' };
  showToast(names[state.prefs.theme]);
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await els.readerView.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast('Tela cheia não disponível neste navegador.');
  }
}

function bindEvents() {
  // Library file inputs & drag-drop
  els.fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) handleFiles(e.target.files);
  });

  els.btnPickFiles.addEventListener('click', (e) => {
    e.stopPropagation();
    els.fileInput.click();
  });

  els.btnLoadDemo.addEventListener('click', (e) => {
    e.stopPropagation();
    loadDemoComic();
  });

  els.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    els.fileInput.click();
  });

  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  // Global drag & drop on window
  ['dragenter', 'dragover'].forEach((evt) => {
    window.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    window.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.remove('drag-over');
    });
  });

  window.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  });

  // Search & Sort
  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderShelf();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderShelf();
  });

  // Reader toolbar
  els.btnBack.addEventListener('click', closeReader);

  els.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  els.btnDirection.addEventListener('click', toggleDirection);
  els.btnFit.addEventListener('click', toggleFit);
  els.btnZoomOut.addEventListener('click', () => adjustZoom(-0.2));
  els.btnZoomIn.addEventListener('click', () => adjustZoom(0.2));
  els.btnZoomReset.addEventListener('click', resetZoom);
  els.btnTheme.addEventListener('click', cycleTheme);
  els.btnThumbs.addEventListener('click', toggleThumbnails);
  els.btnCloseThumbs.addEventListener('click', toggleThumbnails);
  els.btnFullscreen.addEventListener('click', toggleFullscreen);

  // Page navigation buttons
  els.navPrev.addEventListener('click', navigateLeft);
  els.navNext.addEventListener('click', navigateRight);
  els.btnPrevPage.addEventListener('click', stepBackward);
  els.btnNextPage.addEventListener('click', stepForward);

  // Scrubber & direct page input
  els.pageScrubber.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    els.pageNumberInput.value = String(val);
    els.readerPageBadge.textContent = `${val} / ${state.totalPages}`;
  });
  els.pageScrubber.addEventListener('change', (e) => {
    goToPage(Number(e.target.value));
  });

  els.pageNumberInput.addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val)) goToPage(val);
    else els.pageNumberInput.value = String(state.currentPage);
  });

  // Click zones on stage (left 28% = left nav, right 28% = right nav, center = toggle HUD)
  els.readerStage.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    const rect = els.readerStage.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    if (state.prefs.mode !== 'vertical') {
      if (relX < 0.28) {
        navigateLeft();
        return;
      }
      if (relX > 0.72) {
        navigateRight();
        return;
      }
    }
    state.hudHidden = !state.hudHidden;
    els.readerView.classList.toggle('hud-hidden', state.hudHidden);
  });

  // Touch swipe for mobile/tablet
  let touchStartX = 0;
  let touchStartY = 0;
  els.readerStage.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  els.readerStage.addEventListener(
    'touchend',
    (e) => {
      if (state.prefs.mode === 'vertical' || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) navigateRight();
        else navigateLeft();
      }
    },
    { passive: true }
  );

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (!state.activeComic) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

    switch (e.key) {
      case 'ArrowRight':
      case 'd':
      case 'D':
        e.preventDefault();
        navigateRight();
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        e.preventDefault();
        navigateLeft();
        break;
      case ' ':
        if (state.prefs.mode !== 'vertical') {
          e.preventDefault();
          if (e.shiftKey) stepBackward();
          else stepForward();
        }
        break;
      case '1':
        setMode('single');
        break;
      case '2':
        setMode('double');
        break;
      case '3':
        setMode('vertical');
        break;
      case 'm':
      case 'M':
        toggleDirection();
        break;
      case 't':
      case 'T':
        toggleThumbnails();
        break;
      case 'f':
      case 'F':
        toggleFullscreen();
        break;
      case '+':
      case '=':
        adjustZoom(0.2);
        break;
      case '-':
        adjustZoom(-0.2);
        break;
      case '0':
        resetZoom();
        break;
      case 'Escape':
        if (!els.thumbsDrawer.classList.contains('hidden')) {
          toggleThumbnails();
        } else {
          closeReader();
        }
        break;
    }
  });

  // Re-render smoothly on window resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!state.activeComic || !state.pdfDoc) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderCurrentView();
    }, 180);
  });
}

// ==================== INIT ====================

async function init() {
  bindEvents();
  await refreshLibrary();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
