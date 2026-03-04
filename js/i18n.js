window.I18N = {
    lang: localStorage.getItem('nm_lang') || 'es',

    get(key) {
        if (!window.translations) return key;
        const dict = window.translations[this.lang] || window.translations['es'];
        const val = dict[key];
        if (val === undefined) {
            const fallback = window.translations['es'][key];
            if (fallback === undefined) console.warn(`[i18n] Missing key: "${key}"`);
            return fallback || key;
        }
        return val;
    },

    setLang(newLang) {
        if (newLang === 'en' || newLang === 'es') {
            this.lang = newLang;
            localStorage.setItem('nm_lang', newLang);
            document.documentElement.lang = newLang;
            this.updateDOM();
        }
    },

    updateDOM() {
        // Translates all elements with data-i18n
        const elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(el => {
            const key = el.getAttribute('data-i18n');
            const text = this.get(key);

            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                const isPlaceholder = el.hasAttribute('placeholder');
                if (isPlaceholder) {
                    el.setAttribute('placeholder', text);
                } else if (el.type === 'button' || el.type === 'submit') {
                    el.value = text;
                }
            } else {
                el.textContent = text;
            }
        });
    }
};

// Global translation accessor
window.t = function (key) {
    return window.I18N.get(key);
};
