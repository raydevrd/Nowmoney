/* ─── NOWMONEY — Device Mode Detection ─── */

const LS_KEY = 'nowmoney_view_mode'; // 'auto' | 'desktop' | 'mobile'

/**
 * Detect if the current environment should use desktop mode.
 * Desktop = width ≥ 900px AND not a portrait-only touch device.
 */
function shouldBeDesktop() {
    const w = window.innerWidth;
    const isLandscape = window.innerWidth > window.innerHeight;
    const isTouchOnly = 'ontouchstart' in window && !window.matchMedia('(pointer: fine)').matches;
    // Desktop/tablet in landscape: width ≥ 900px, or tablet (touch with large screen in landscape)
    return w >= 900 && (!isTouchOnly || (isTouchOnly && isLandscape && w >= 768));
}

/**
 * Apply body classes based on saved preference or auto-detect.
 */
export function applyViewMode() {
    const saved = localStorage.getItem(LS_KEY) || 'auto';
    let useDesktop;
    if (saved === 'desktop') {
        useDesktop = true;
    } else if (saved === 'mobile') {
        useDesktop = false;
    } else {
        useDesktop = shouldBeDesktop();
    }
    document.body.classList.toggle('desktop-mode', useDesktop);
    document.body.classList.toggle('mobile-mode', !useDesktop);
    return useDesktop ? 'desktop' : 'mobile';
}

/**
 * Manually set view mode. 'auto' | 'desktop' | 'mobile'
 */
export function setViewMode(mode) {
    localStorage.setItem(LS_KEY, mode);
    applyViewMode();
    // Update pill UI if it exists
    document.querySelectorAll('#view-mode-pills .cur-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
}

/**
 * Get the current saved preference.
 */
export function getViewModePref() {
    return localStorage.getItem(LS_KEY) || 'auto';
}

/**
 * Listen for window resize to auto-update (only when mode is 'auto').
 */
export function initViewModeListener() {
    applyViewMode();
    window.addEventListener('resize', debounce(() => {
        if ((localStorage.getItem(LS_KEY) || 'auto') === 'auto') {
            applyViewMode();
        }
    }, 250));
}

function debounce(fn, ms) {
    let t;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
}
