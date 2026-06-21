// =============================================================
// FUNÇÕES AUXILIARES
// =============================================================
window.escapeHtml = function(text) {
    if (!text) return '';
    return String(text).replace(/[&<>"]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        if (m === '"') return '&quot;';
        return m;
    });
};

window.randInt = function(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
};

window.shuffleArray = function(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
};

window.debounce = function(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
};

window.toast = function(message) {
    console.log('📢 TOAST:', message);
};

window.updateLastSyncTime = function() {
    const el = document.getElementById('last-sync-time');
    if (el) el.innerText = new Date().toLocaleTimeString('pt-BR');
};

console.log('✅ Helpers carregado');