/**
 * BBSImageViewer - Client Application
 * DOS-style ANSI art image viewer
 */

// xterm-256 color palette (pre-computed RGB hex values)
const XTERM256 = buildXterm256Palette();

function buildXterm256Palette() {
    const colors = [];

    // 0-7: Standard
    const std = ['#000000','#800000','#008000','#808000','#000080','#800080','#008080','#c0c0c0'];
    // 8-15: Bright
    const bright = ['#808080','#ff0000','#00ff00','#ffff00','#0000ff','#ff00ff','#00ffff','#ffffff'];
    colors.push(...std, ...bright);

    // 16-231: 6x6x6 color cube
    const vals = [0, 95, 135, 175, 215, 255];
    for (let r = 0; r < 6; r++)
        for (let g = 0; g < 6; g++)
            for (let b = 0; b < 6; b++)
                colors.push(`#${vals[r].toString(16).padStart(2,'0')}${vals[g].toString(16).padStart(2,'0')}${vals[b].toString(16).padStart(2,'0')}`);

    // 232-255: Grayscale
    for (let i = 0; i < 24; i++) {
        const v = (8 + i * 10).toString(16).padStart(2, '0');
        colors.push(`#${v}${v}${v}`);
    }

    return colors;
}


// ===== App State =====

const state = {
    sessionId: null,
    filename: null,
    imgWidth: 0,
    imgHeight: 0,
    zoom: 1.0,
    useBlocks: true,
    menuOpen: null,
    baseCols: 80,
    baseRows: 25,
};


// ===== DOM References =====

const els = {
    app: document.getElementById('app'),
    menuBar: document.getElementById('menu-bar'),
    welcomeScreen: document.getElementById('welcome-screen'),
    viewport: document.getElementById('viewport'),
    ansiCanvas: document.getElementById('ansi-canvas'),
    loading: document.getElementById('loading'),
    fileInput: document.getElementById('file-input'),
    dropZone: document.getElementById('drop-zone'),
    statusFile: document.getElementById('status-file'),
    statusDimensions: document.getElementById('status-dimensions'),
    statusZoom: document.getElementById('status-zoom'),
    statusMode: document.getElementById('status-mode'),
};


// ===== File Upload =====

async function uploadFile(file) {
    showLoading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
        const resp = await fetch('/api/upload', { method: 'POST', body: formData });
        if (!resp.ok) {
            const err = await resp.json();
            throw new Error(err.detail || 'Upload failed');
        }

        const data = await resp.json();
        state.sessionId = data.session_id;
        state.filename = data.filename;
        state.imgWidth = data.width;
        state.imgHeight = data.height;
        state.zoom = 1.0;

        // Calculate base dimensions to fit viewport
        calculateBaseDimensions();

        updateStatusBar();
        await renderImage();

        els.welcomeScreen.style.display = 'none';
        els.viewport.style.display = 'flex';
    } catch (err) {
        alert(`Error: ${err.message}`);
        showLoading(false);
    }
}


function calculateBaseDimensions() {
    // Estimate how many chars fit in the viewport
    const vw = els.viewport.clientWidth || 800;
    const vh = els.viewport.clientHeight || 600;
    const charW = 8.4;  // approximate char width in px at 14px font
    const charH = 14;    // line height

    state.baseCols = Math.floor(vw / charW) - 2;
    state.baseRows = Math.floor(vh / charH) - 2;

    // Clamp
    state.baseCols = Math.max(40, Math.min(state.baseCols, 200));
    state.baseRows = Math.max(20, Math.min(state.baseRows, 100));
}


// ===== Rendering =====

async function renderImage() {
    if (!state.sessionId) return;

    showLoading(true);

    try {
        const params = new URLSearchParams({
            zoom: state.zoom,
            blocks: state.useBlocks,
        });

        const resp = await fetch(`/api/render/${state.sessionId}?${params}`);
        if (!resp.ok) throw new Error('Render failed');

        const data = await resp.json();
        drawAnsiArt(data);
        updateStatusBar();
    } catch (err) {
        console.error('Render error:', err);
    } finally {
        showLoading(false);
    }
}


function drawAnsiArt(data) {
    const { cols, rows, cells } = data;
    const canvas = els.ansiCanvas;
    canvas.innerHTML = '';

    for (let y = 0; y < rows; y++) {
        const rowEl = document.createElement('span');
        rowEl.className = 'row';

        for (let x = 0; x < cols; x++) {
            const cell = cells[y * cols + x];
            const span = document.createElement('span');
            span.className = 'cell';
            span.textContent = cell.char || ' ';
            span.style.color = XTERM256[cell.fg] || '#ffffff';
            if (cell.bg > 0) {
                span.style.backgroundColor = XTERM256[cell.bg];
            }
            rowEl.appendChild(span);
        }

        rowEl.appendChild(document.createTextNode('\n'));
        canvas.appendChild(rowEl);
    }
}


// ===== Zoom =====

function zoomIn() {
    if (!state.sessionId) return;
    state.zoom = Math.min(state.zoom * 1.5, 10.0);
    renderImage();
}

function zoomOut() {
    if (!state.sessionId) return;
    state.zoom = Math.max(state.zoom / 1.5, 0.25);
    renderImage();
}

function zoomFit() {
    if (!state.sessionId) return;
    state.zoom = 1.0;
    calculateBaseDimensions();
    renderImage();
}


function toggleBlocks() {
    state.useBlocks = !state.useBlocks;
    updateStatusBar();
    if (state.sessionId) renderImage();
}


// ===== UI Helpers =====

function showLoading(show) {
    els.loading.classList.toggle('active', show);
}

function updateStatusBar() {
    if (state.filename) {
        els.statusFile.textContent = state.filename;
        els.statusDimensions.textContent = `${state.imgWidth}x${state.imgHeight}`;
        els.statusZoom.textContent = `Zoom: ${Math.round(state.zoom * 100)}%`;
    } else {
        els.statusFile.textContent = 'No file loaded';
        els.statusDimensions.textContent = '';
        els.statusZoom.textContent = '';
    }
    els.statusMode.textContent = state.useBlocks ? 'Block' : 'ASCII';
}


function closeImage() {
    if (state.sessionId) {
        fetch(`/api/image/${state.sessionId}`, { method: 'DELETE' });
    }
    state.sessionId = null;
    state.filename = null;
    state.zoom = 1.0;
    els.ansiCanvas.innerHTML = '';
    els.viewport.style.display = 'none';
    els.welcomeScreen.style.display = 'flex';
    updateStatusBar();
}


// ===== Menu System =====

function openMenu(menuName) {
    closeAllMenus();
    const menuEl = document.getElementById(`menu-${menuName}`);
    const menuItem = document.querySelector(`.menu-item[data-menu="${menuName}"]`);
    if (menuEl && menuItem) {
        menuEl.classList.add('open');
        menuItem.classList.add('active');
        state.menuOpen = menuName;
    }
}

function closeAllMenus() {
    document.querySelectorAll('.dropdown-menu').forEach(m => m.classList.remove('open'));
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
    state.menuOpen = null;
}

function handleMenuAction(action) {
    closeAllMenus();
    switch (action) {
        case 'open':
            els.fileInput.click();
            break;
        case 'close-image':
            closeImage();
            break;
        case 'quit':
            closeImage();
            break;
        case 'zoom-in':
            zoomIn();
            break;
        case 'zoom-out':
            zoomOut();
            break;
        case 'zoom-fit':
            zoomFit();
            break;
        case 'toggle-blocks':
            toggleBlocks();
            break;
        case 'about':
            document.getElementById('dialog-about').classList.add('open');
            break;
        case 'keys':
            document.getElementById('dialog-keys').classList.add('open');
            break;
        case 'close-dialog':
            document.querySelectorAll('.dialog-overlay').forEach(d => d.classList.remove('open'));
            break;
    }
}


// ===== Event Listeners =====

// Menu bar clicks
els.menuBar.addEventListener('click', (e) => {
    const menuItem = e.target.closest('.menu-item');
    const menuOption = e.target.closest('.menu-option');

    if (menuOption) {
        handleMenuAction(menuOption.dataset.action);
        return;
    }

    if (menuItem) {
        const menuName = menuItem.dataset.menu;
        if (state.menuOpen === menuName) {
            closeAllMenus();
        } else {
            openMenu(menuName);
        }
    }
});

// Menu hover switching (when a menu is already open)
els.menuBar.addEventListener('mouseover', (e) => {
    if (!state.menuOpen) return;
    const menuItem = e.target.closest('.menu-item');
    if (menuItem && menuItem.dataset.menu !== state.menuOpen) {
        openMenu(menuItem.dataset.menu);
    }
});

// Close menus on outside click
document.addEventListener('click', (e) => {
    if (state.menuOpen && !e.target.closest('#menu-bar')) {
        closeAllMenus();
    }
});

// Dialog close buttons
document.querySelectorAll('[data-action="close-dialog"]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.dialog-overlay').forEach(d => d.classList.remove('open'));
    });
});

// Dialog overlay click to close
document.querySelectorAll('.dialog-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.remove('open');
    });
});

// File input change
els.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        uploadFile(e.target.files[0]);
    }
    e.target.value = '';  // allow re-selecting same file
});

// Drop zone
els.dropZone.addEventListener('click', () => els.fileInput.click());

els.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropZone.classList.add('drag-over');
});

els.dropZone.addEventListener('dragleave', () => {
    els.dropZone.classList.remove('drag-over');
});

els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) {
        uploadFile(e.dataTransfer.files[0]);
    }
});

// Also allow drop on the entire main area
document.getElementById('main-area').addEventListener('dragover', (e) => e.preventDefault());
document.getElementById('main-area').addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length > 0) {
        uploadFile(e.dataTransfer.files[0]);
    }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Close dialogs with Escape
    if (e.key === 'Escape') {
        document.querySelectorAll('.dialog-overlay.open').forEach(d => d.classList.remove('open'));
        closeAllMenus();
        return;
    }

    // Ctrl+O: Open file
    if (e.ctrlKey && e.key === 'o') {
        e.preventDefault();
        els.fileInput.click();
        return;
    }

    // Alt+X: Quit
    if (e.altKey && e.key === 'x') {
        e.preventDefault();
        closeImage();
        return;
    }

    // Alt+F: File menu
    if (e.altKey && e.key === 'f') {
        e.preventDefault();
        openMenu('file');
        return;
    }

    // Alt+V: View menu
    if (e.altKey && e.key === 'v') {
        e.preventDefault();
        openMenu('view');
        return;
    }

    // Alt+H: Help menu
    if (e.altKey && e.key === 'h') {
        e.preventDefault();
        openMenu('help');
        return;
    }

    // F1: Help
    if (e.key === 'F1') {
        e.preventDefault();
        handleMenuAction('keys');
        return;
    }

    // F5: Fit to screen
    if (e.key === 'F5') {
        e.preventDefault();
        zoomFit();
        return;
    }

    // +/= : Zoom in
    if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomIn();
        return;
    }

    // - : Zoom out
    if (e.key === '-') {
        e.preventDefault();
        zoomOut();
        return;
    }

    // Tab: Toggle blocks
    if (e.key === 'Tab') {
        e.preventDefault();
        toggleBlocks();
        return;
    }
});


// ===== Init =====
updateStatusBar();
