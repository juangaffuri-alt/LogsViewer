window.LogsViewer = {
    currentPage: 1,
    pageSize: 50,
    totalCount: 0,
    currentApplication: null,
    autoRefreshEnabled: true,   // reflejo de Prefs.get('autoRefresh') (toggle global del sidebar)
    autoRefreshInterval: null,
    pendingCount: 0,            // nuevos logs acumulados mientras el auto-refresh está pausado
    pendingToast: null,         // toast "N nuevos logs [Ver]" persistente
    lastRefreshAt: 0,           // anti-throttle de refrescos disparados por SignalR

    init: function (options) {
        if (options) {
            this.currentPage = options.currentPage || 1;
            this.pageSize = options.pageSize || 50;
            this.totalCount = options.totalCount || 0;
            this.currentApplication = options.application || null;
        }

        // Guardar aplicación actual para SignalR
        window.currentApplication = this.currentApplication;

        // Sincronizar con la preferencia global "Actualización automática" (sidebar)
        this.autoRefreshEnabled = window.Prefs ? window.Prefs.get('autoRefresh') : true;

        this.restoreViewMode();
        this.setupEventListeners();
        this.setupSignalRListeners();
        this.setupAutoRefresh();
        this.setupPrefsListener();
    },

    // Reacciona al toggle global del sidebar
    setupPrefsListener: function () {
        document.addEventListener('prefs-changed', (e) => {
            if (e.detail.key !== 'autoRefresh') return;
            this.autoRefreshEnabled = e.detail.value;

            if (e.detail.value) {
                // Al reactivar: aplicar de una vez los cambios pendientes
                const hadPending = this.pendingCount > 0;
                this.clearPendingBadge();
                if (hadPending) this.refreshLogs(true);
            } else {
                // Al desactivar: no perder los avisos ya recibidos — mostrarlos como pendientes
                this.refreshPendingBadge();
            }
        });
    },

    setupEventListeners: function () {
        document.getElementById('btn-refresh')?.addEventListener('click', () => {
            this.refreshLogs();
        });

        // Label "N logs nuevos" del sidebar (reemplaza al viejo popup): clic = refrescar y limpiar badge
        document.getElementById('pending-logs-label')?.addEventListener('click', () => {
            this.clearPendingBadge();
            this.refreshLogs(false);
        });

        this.startRelativeTimestamps();

        document.getElementById('btn-export')?.addEventListener('click', () => {
            this.exportCsv();
        });

        document.querySelectorAll('.view-toggle').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setViewMode(e.currentTarget.dataset.view);
            });
        });

        document.querySelectorAll('.btn-expand').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = document.getElementById(e.currentTarget.dataset.target);
                if (!target) return;
                target.hidden = !target.hidden;
                e.currentTarget.classList.toggle('expanded', !target.hidden);
            });
        });
    },

    // Setup listeners para eventos de SignalR
    setupSignalRListeners: function () {
        // El servidor envía { count, application, timestamp } (no el array de logs).
        document.addEventListener('signalr-new-logs', (e) => {
            const detail = e.detail || {};
            const count = Number(detail.count) || 1;
            console.log('[LogsViewer] Señal SignalR: ' + count + ' nuevos logs');

            if (this.autoRefreshEnabled) {
                this.refreshLogs(true); // silent refresh vía SignalR
            } else {
                // Modo manual: acumular como pendientes y avisar con un toast + badge
                this.pendingCount += count;
                this.refreshPendingBadge();
            }
        });

        document.addEventListener('signalr-logs-updated', (e) => {
            console.log('[LogsViewer] Logs actualizados vía SignalR');
            if (!this.autoRefreshEnabled) return;
            this.refreshLogs(true);
        });
    },

    // Setup auto-refresh basado en SignalR (con fallback a polling)
    setupAutoRefresh: function () {
        this.subscribeToLogsSafe();

        // Si SignalR no estuviera disponible, usar polling como fallback (cada 30 segundos)
        if (!this.autoRefreshInterval) {
            this.autoRefreshInterval = setInterval(() => {
                if (this.autoRefreshEnabled) {
                    this.refreshLogs(true); // true = silent refresh
                }
            }, 30000);
        }
    },

    // Suscribirse al LogsHub reintentando hasta que la conexión esté lista.
    // (init() corre antes de que SignalR termine de conectar; sin esto, la suscripción se perdía
    //  y OnNewLogs nunca llegaba -> el refresco automático no funcionaba.)
    subscribeToLogsSafe: function (attempt) {
        attempt = attempt || 0;
        const mgr = window.SignalRConnectionManager;
        if (!mgr) {
            if (attempt < 50) setTimeout(() => this.subscribeToLogsSafe(attempt + 1), 200);
            return;
        }
        const conn = mgr.getLogsConnection ? mgr.getLogsConnection() : null;
        if (conn && conn.state === 'Connected') {
            mgr.subscribeToApplication(this.currentApplication);
            console.log('[LogsViewer] Suscrito a LogsHub para aplicación:', this.currentApplication || 'todas');
            return;
        }
        if (attempt < 50) {
            setTimeout(() => this.subscribeToLogsSafe(attempt + 1), 200);
        } else {
            console.warn('[LogsViewer] No se pudo suscribir a LogsHub; queda el polling de respaldo.');
        }
    },

    // Refresco automático de logs manteniendo el contexto
    refreshLogs: function (silent = false) {
        // Anti-throttle: si llegan muchas señales seguidas, refrescar como máximo cada 3 s
        const now = Date.now();
        if (silent && now - this.lastRefreshAt < 3000) return;
        this.lastRefreshAt = now;

        const params = new URLSearchParams({
            page: this.currentPage,
            pageSize: this.pageSize,
            application: this.currentApplication || ''
        });

        if (document.querySelector('[name="SearchQuery"]')?.value) {
            params.append('query', document.querySelector('[name="SearchQuery"]').value);
        }

        fetch(`/api/logs/search?${params}`)
            .then(r => r.json())
            .then(data => {
                if (data.success) {
                    console.log('[LogsViewer] Logs refrescados:', data.logs.length);
                    this.updateLogsTable(data.logs);
                    this.totalCount = data.totalCount;
                    if (!silent) {
                        this.showNotification('Logs actualizados', 'success');
                    }
                }
            })
            .catch(error => {
                console.error('[LogsViewer] Error al refrescar logs:', error);
                if (!silent) {
                    this.showNotification('Error al actualizar logs', 'error');
                }
            });
    },

    // Actualizar tabla de logs sin recargar la página
    updateLogsTable: function (logs) {
        const tbody = document.querySelector('#logs-grid tbody');
        if (!tbody) return;

        // Limpiar tabla actual
        tbody.innerHTML = '';

        // Generar filas nuevas
        logs.forEach((log, i) => {
            const row = this.createLogRow(log, i);
            tbody.appendChild(row);
        });

        // Reinicializar event listeners
        this.setupEventListeners();
        this.startRelativeTimestamps();
    },

    // Crear fila de log
    createLogRow: function (log, index) {
        const tr = document.createElement('tr');
        tr.className = `log-row level-${log.level.toLowerCase()}`;

        const levelStyle = {
            'error': 'danger',
            'warning': 'warning',
            'information': 'info',
            'debug': 'secondary',
            'trace': 'dark'
        }[log.level.toLowerCase()] || 'light';

        tr.innerHTML = `
            <td><span class="log-level ${log.level.toLowerCase()}">${log.levelDisplay}</span></td>
            <td class="log-timestamp" title="${new Date(log.timestamp).toLocaleString()}">
                <span class="log-timestamp-relative" data-ts="${log.timestamp}">hace unos segundos</span>
            </td>
            <td class="log-app">${log.application || '-'}</td>
            <td class="log-source">${log.source || '-'}</td>
            <td class="log-message">${log.message || '-'}</td>
            <td class="log-actions">
                ${log.propertiesJson ? `<button type="button" class="btn-expand" data-target="props-${index}" title="Propiedades"><i class="fa fa-chevron-down"></i></button>` : ''}
            </td>
        `;

        return tr;
    },

    // Notificación cuando llegan nuevos logs vía SignalR (firma vieja, por compatibilidad)
    onNewLogsNotification: function (logs) {
        const count = Array.isArray(logs) ? logs.length : (Number(logs && logs.count) || 1);
        if (window.Toasts) Toasts.info(`${count} nuevo${count !== 1 ? 's' : ''} log${count !== 1 ? 's' : ''}`);
    },

    // Badge de "pendientes" en el sidebar (no intrusivo): reemplaza al viejo popup/alert
    updateSidebarPendingBadge: function () {
        const label = document.getElementById('pending-logs-label');
        if (!label) return;

        const badge = document.getElementById('pending-logs-badge');
        const textEl = label.querySelector('.pending-logs-text');
        const show = this.pendingCount > 0;

        label.hidden = !show;
        if (badge) {
            badge.textContent = show ? (this.pendingCount > 99 ? '99+' : this.pendingCount) : '';
            badge.hidden = !show;
        }
        if (textEl) {
            textEl.textContent = show
                ? `${this.pendingCount} log${this.pendingCount !== 1 ? 's' : ''} nuevo${this.pendingCount !== 1 ? 's' : ''}`
                : 'Ver logs nuevos';
        }
    },

    // Mostrar/actualizar el aviso de logs pendientes (label en el menú izquierdo + toast con acción)
    refreshPendingBadge: function () {
        this.updateSidebarPendingBadge();

        if (this.pendingCount <= 0) {
            if (this.pendingToast) { this.pendingToast.dismiss(); this.pendingToast = null; }
            return;
        }
        if (!window.Toasts) return;

        const text = `${this.pendingCount} nuevo${this.pendingCount !== 1 ? 's' : ''} log${this.pendingCount !== 1 ? 's' : ''} sin ver`;
        if (this.pendingToast) {
            // Actualizar el mismo toast en vez de acumular varios
            this.pendingToast.update(text);
            return;
        }
        this.pendingToast = Toasts.info(text, {
            duration: 0, // persistente hasta que el usuario haga clic o reactive el toggle
            action: {
                label: 'Ver',
                onClick: () => {
                    this.clearPendingBadge();
                    this.refreshLogs(false);
                }
            }
        });
    },

    clearPendingBadge: function () {
        this.pendingCount = 0;
        this.updateSidebarPendingBadge();
        if (this.pendingToast) { this.pendingToast.dismiss(); this.pendingToast = null; }
    },

    // Mostrar notificación temporal — delegado al sistema global de toasts (esquina inferior, no tapa menús)
    showNotification: function (message, type = 'info') {
        if (window.Toasts) {
            const fn = { success: 'success', error: 'error', warning: 'warning', info: 'info' }[type] || 'info';
            Toasts[fn](message);
            return;
        }
        console.log('[LogsViewer] ' + type + ': ' + message);
    },

    setViewMode: function (mode) {
        const grid = document.getElementById('logs-grid');
        const card = document.getElementById('logs-card');
        if (!grid || !card) return;

        grid.hidden = (mode === 'card');
        card.hidden = (mode !== 'card');

        document.querySelectorAll('.view-toggle').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === mode);
        });

        try { localStorage.setItem('logsViewMode', mode); } catch (e) { }
    },

    restoreViewMode: function () {
        let mode = 'grid';
        try { mode = localStorage.getItem('logsViewMode') || 'grid'; } catch (e) { }
        this.setViewMode(mode);
    },

    // Mantiene actualizados los timestamps relativos ("hace 3 min") de la grilla
    // y las tarjetas sin recargar la página. El valor absoluto queda en el title.
    startRelativeTimestamps: function () {
        const els = Array.from(document.querySelectorAll('.log-timestamp-relative[data-ts]'));
        if (!els.length) return;

        const fmt = (d) => {
            const s = Math.floor(d / 1000);
            if (s < 60) return `hace ${s} s`;
            const m = Math.floor(s / 60);
            if (m < 60) return `hace ${m} min`;
            const h = Math.floor(m / 60);
            if (h < 24) return `hace ${h} h`;
            return `hace ${Math.floor(h / 24)} d`;
        };

        const tick = () => {
            const now = Date.now();
            for (const el of els) {
                const ts = new Date(el.dataset.ts).getTime();
                if (isNaN(ts)) continue;
                const delta = now - ts;
                el.textContent = delta < 0 ? 'ahora' : fmt(delta);
            }
        };

        tick();
        setInterval(tick, 30000);
    },

    exportCsv: function () {
        const rows = [['Timestamp', 'Level', 'Source', 'Message', 'Exception']];
        document.querySelectorAll('#logs-grid tbody tr.log-row').forEach(tr => {
            const cells = tr.querySelectorAll('td');
            const exceptionRow = tr.nextElementSibling;
            const exceptionText = exceptionRow?.classList.contains('log-exception-row')
                ? exceptionRow.querySelector('pre')?.textContent || ''
                : '';

            rows.push([
                cells[1]?.textContent.trim() || '',
                cells[0]?.textContent.trim() || '',
                cells[2]?.textContent.trim() || '',
                cells[3]?.textContent.trim() || '',
                exceptionText
            ]);
        });

        const csv = rows
            .map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `logs-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
    },

    // Cleanup al descargar la página
    destroy: function () {
        if (this.autoRefreshInterval) {
            clearInterval(this.autoRefreshInterval);
        }
        if (window.SignalRConnectionManager) {
            window.SignalRConnectionManager.unsubscribeFromApplication(this.currentApplication);
        }
    }
};