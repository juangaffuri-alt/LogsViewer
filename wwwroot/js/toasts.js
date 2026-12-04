/**
 * Toasts — Sistema global de notificaciones no intrusivas (estilo Kibana/Chrome DevTools)
 *
 * Reemplaza a SweetAlert / alert() para avisos: no bloquea la UI, no oscurece la pantalla,
 * no tapa los menús y permite interactuar con la página mientras están visibles.
 *
 * Uso:
 *   Toasts.show('3 logs nuevos', { type: 'info', action: { label: 'Ver', onClick: fn } })
 *   Toasts.success('Logs actualizados')
 *   Toasts.error('Error al actualizar')
 *   Toasts.info('Conectado en tiempo real')
 *   Toasts.warning('Se desactivó la actualización automática')
 *   Toasts.dismissAll()
 */
window.Toasts = (function () {
    'use strict';

    var MAX_VISIBLE = 4;
    var DEFAULT_DURATION = 4000;
    var container = null;

    var ICONS = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };

    function ensureContainer() {
        if (container && document.body.contains(container)) return container;
        container = document.createElement('div');
        container.className = 'toasts-container';
        container.setAttribute('aria-live', 'polite');
        container.setAttribute('role', 'status');
        document.body.appendChild(container);
        return container;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /**
     * Muestra un toast.
     * @param {string} message Texto del mensaje (se escapa).
     * @param {object} opts { type: 'success'|'error'|'warning'|'info', duration: ms (0 = persistente),
     *                        action: { label, onClick } botón de acción opcional }
     * @returns {object} handle con .dismiss()
     */
    function show(message, opts) {
        opts = opts || {};
        var type = ICONS[opts.type] ? opts.type : 'info';
        var duration = (typeof opts.duration === 'number') ? opts.duration : DEFAULT_DURATION;

        var el = ensureContainer();

        // Limitar cantidad visible: descartar el más antiguo
        var toasts = el.querySelectorAll('.toast-item');
        if (toasts.length >= MAX_VISIBLE) {
            dismissEl(toasts[0]);
        }

        var item = document.createElement('div');
        item.className = 'toast-item toast-' + type;
        item.innerHTML =
            '<i class="fa ' + ICONS[type] + ' toast-icon"></i>' +
            '<span class="toast-msg">' + escapeHtml(message) + '</span>' +
            (opts.action
                ? '<button type="button" class="toast-action">' + escapeHtml(opts.action.label) + '</button>'
                : '') +
            '<button type="button" class="toast-close" aria-label="Cerrar">&times;</button>';

        item.querySelector('.toast-close').addEventListener('click', function () {
            dismissEl(item);
        });

        if (opts.action) {
            item.querySelector('.toast-action').addEventListener('click', function () {
                try { opts.action.onClick(); } finally { dismissEl(item); }
            });
        }

        // Pausar el auto-dismiss mientras el mouse está encima (UX: poder leer/hacer click)
        var timer = null;
        item.addEventListener('mouseenter', function () { if (timer) clearTimeout(timer); });
        item.addEventListener('mouseleave', function () { scheduleDismiss(); });

        function scheduleDismiss() {
            if (duration > 0) {
                timer = setTimeout(function () { dismissEl(item); }, duration);
            }
        }

        el.appendChild(item);
        // Forzar reflow para animar entrada
        void item.offsetWidth;
        item.classList.add('show');
        scheduleDismiss();

        return {
            dismiss: function () { dismissEl(item); },
            update: function (newMessage) {
                var msg = item.querySelector('.toast-msg');
                if (msg) msg.textContent = newMessage;
            }
        };
    }

    function dismissEl(item) {
        if (!item || item.classList.contains('hide')) return;
        item.classList.remove('show');
        item.classList.add('hide');
        setTimeout(function () { item.remove(); }, 250);
    }

    function dismissAll() {
        if (!container) return;
        container.querySelectorAll('.toast-item').forEach(dismissEl);
    }

    return {
        show: show,
        success: function (m, o) { return show(m, Object.assign({ type: 'success' }, o)); },
        error: function (m, o) { return show(m, Object.assign({ type: 'error', duration: 6000 }, o)); },
        warning: function (m, o) { return show(m, Object.assign({ type: 'warning' }, o)); },
        info: function (m, o) { return show(m, Object.assign({ type: 'info' }, o)); },
        dismissAll: dismissAll
    };
})();
