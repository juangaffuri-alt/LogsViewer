/**
 * Prefs — Preferencias globales del cliente (persistidas en localStorage)
 *
 * Hoy gestiona "autoRefresh": si la actualización automática vía SignalR/polling
 * está habilitada o no. El toggle vive en el sidebar (_Layout) y es compartido
 * por Dashboard y Logs. Cualquier cambio se propaga:
 *   - dentro de la página mediante el evento 'prefs-changed'
 *   - a otras pestañas mediante el evento nativo 'storage'
 *
 * Uso:
 *   Prefs.get('autoRefresh')            -> true/false
 *   Prefs.set('autoRefresh', false)     -> persiste + notifica
 *   document.addEventListener('prefs-changed', e => { e.detail.key, e.detail.value })
 */
window.Prefs = (function () {
    'use strict';

    var PREFIX = 'logsviewer.pref.';
    var DEFAULTS = {
        autoRefresh: true
    };

    function get(key) {
        if (!(key in DEFAULTS)) return undefined;
        try {
            var raw = localStorage.getItem(PREFIX + key);
            if (raw === null) return DEFAULTS[key];
            return raw === 'true';
        } catch (e) {
            return DEFAULTS[key];
        }
    }

    function set(key, value) {
        try {
            localStorage.setItem(PREFIX + key, String(!!value));
        } catch (e) { /* storage no disponible */ }
        emit(key, !!value);
    }

    function emit(key, value) {
        document.dispatchEvent(new CustomEvent('prefs-changed', {
            detail: { key: key, value: value }
        }));
    }

    // Sincronizar con otras pestañas
    window.addEventListener('storage', function (e) {
        if (!e.key || e.key.indexOf(PREFIX) !== 0) return;
        var key = e.key.slice(PREFIX.length);
        if (key in DEFAULTS) {
            emit(key, e.newValue === 'true');
        }
    });

    return { get: get, set: set };
})();
