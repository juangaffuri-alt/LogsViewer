/**
 * Dashboard Module
 * Handles dashboard rendering and interactions with real-time updates via SignalR
 */

var Dashboard = (function() {
    'use strict';

    // Dashboard state
    var state = {
        initialized: false,
        data: {},
        widgets: [],
        currentApplication: null,
        autoRefreshEnabled: true,
        autoRefreshInterval: null,
        timeRange: 'Last24Hours'
    };

    // Initialize dashboard
    function init(options) {
        options = options || {};
        state.currentApplication = options.application || null;
        state.timeRange = options.timeRange || 'Last24Hours';

        // Guardar aplicación actual para SignalR
        window.currentApplication = state.currentApplication;

        console.log('[Dashboard] Inicializando con aplicación:', state.currentApplication);
        state.initialized = true;

        setupSignalRListeners();
        setupAutoRefresh();
        renderDashboard();
    }

    // Setup listeners para eventos de SignalR
    function setupSignalRListeners() {
        document.addEventListener('signalr-dashboard-updated', function(e) {
            console.log('[Dashboard] Dashboard actualizado vía SignalR');
            if (!state.autoRefreshEnabled) return; // el toggle global pausa las actualizaciones
            refreshDashboard(true); // siempre silent: nada de popups en updates automáticos
        });

        document.addEventListener('signalr-statistics-updated', function(e) {
            console.log('[Dashboard] Estadísticas actualizadas vía SignalR');
            if (!state.autoRefreshEnabled) return;
            // El servidor envía solo { application, timestamp }, no las stats: recargar desde la API
            loadStatistics(true);
        });

        document.addEventListener('signalr-top-errors-updated', function(e) {
            console.log('[Dashboard] Top errores actualizados vía SignalR');
            if (!state.autoRefreshEnabled) return;
            // Idem: el payload no trae los errores, hay que recargarlos desde la API
            loadTopErrors(10, true);
        });
    }

    // Setup auto-refresh basado en SignalR (con fallback a polling)
    function setupAutoRefresh() {
        // Respetar la preferencia global "Actualización automática" del sidebar
        state.autoRefreshEnabled = window.Prefs ? window.Prefs.get('autoRefresh') : true;

        // El toggle global pausa/reanuda las actualizaciones en vivo
        document.addEventListener('prefs-changed', function(e) {
            if (e.detail.key !== 'autoRefresh') return;
            state.autoRefreshEnabled = e.detail.value;
            if (e.detail.value) {
                refreshDashboard(true); // aplicar de una vez lo pendiente
            }
        });

        subscribeToDashboardSafe();

        // Fallback: si SignalR no entrega eventos, polling cada 30 s (solo si auto-refresh activo)
        if (!state.autoRefreshInterval) {
            state.autoRefreshInterval = setInterval(function() {
                if (state.autoRefreshEnabled) {
                    refreshDashboard(true); // true = silent refresh
                }
            }, 30000);
        }
    }

    // Suscribirse al DashboardHub reintentando hasta que la conexión esté lista
    function subscribeToDashboardSafe(attempt) {
        attempt = attempt || 0;
        var mgr = window.SignalRConnectionManager;
        if (!mgr) {
            if (attempt < 50) setTimeout(function() { subscribeToDashboardSafe(attempt + 1); }, 200);
            return;
        }
        var conn = mgr.getDashboardConnection ? mgr.getDashboardConnection() : null;
        if (conn && conn.state === 'Connected') {
            mgr.subscribeToDashboard(state.currentApplication);
            console.log('[Dashboard] Suscrito a DashboardHub para aplicación:', state.currentApplication || 'todas');
            return;
        }
        if (attempt < 50) {
            setTimeout(function() { subscribeToDashboardSafe(attempt + 1); }, 200);
        } else {
            console.warn('[Dashboard] No se pudo suscribir a DashboardHub; queda el polling de respaldo.');
        }
    }

    // Refresco automático del dashboard
    function refreshDashboard(silent) {
        silent = silent || false;

        // Anti-throttle: evita ráfagas de refresco cuando llegan muchas señales seguidas
        var now = Date.now();
        if (now - (state.lastRefreshAt || 0) < 3000) return;
        state.lastRefreshAt = now;

        console.log('[Dashboard] Refrescando...');

        // Cargar estadísticas
        loadStatistics(true);

        // Cargar timeline
        loadTimeline(true);

        // Cargar top errores
        loadTopErrors(10, true);
    }

    // Load statistics
    function loadStatistics(silent) {
        silent = silent || false;
        var url = '/api/logs/stats';
        if (state.currentApplication) {
            url += '?application=' + encodeURIComponent(state.currentApplication);
        }

        fetch(url)
            .then(function(response) { return response.json(); })
            .then(function(data) {
                if (data.success && data.stats) {
                    console.log('[Dashboard] Estadísticas cargadas');
                    updateStatistics(data.stats, silent);
                }
            })
            .catch(function(error) {
                console.error('[Dashboard] Error cargando estadísticas:', error);
                if (!silent && window.Toasts) {
                    Toasts.error('Error al cargar estadísticas');
                }
            });
    }

    // Update statistics UI
    function updateStatistics(stats, silent) {
        silent = silent || false;

        // Guard: puede recibirse un payload de SignalR sin stats (solo { application, timestamp })
        // y esta vista puede no tener KPIs (ej. la página de Logs carga dashboard.js también).
        stats = stats || {};
        var errorCard = document.querySelector('.kpi-value.error');
        if (!errorCard && !document.querySelector('.kpi-grid')) return; // no hay KPIs en esta página

        // Actualizar KPIs
        var warningCount = document.querySelector('.kpi-value.warning');
        var infoCount = document.querySelector('.kpi-value.info');
        var totalCount = document.querySelector('.kpi-grid .kpi-card:last-child .kpi-value');

        if (errorCard) errorCard.textContent = stats.errorCount || 0;
        if (warningCount) warningCount.textContent = stats.warningCount || 0;
        if (infoCount) infoCount.textContent = stats.infoCount || 0;
        if (totalCount) totalCount.textContent = stats.totalLogs || 0;

        // Actualizar porcentajes (null-safe: antes crasheaba si el elemento no existía)
        var errorPercent = errorCard ? errorCard.parentElement.querySelector('.kpi-percent') : null;
        if (!errorPercent && errorCard && errorCard.nextElementSibling && errorCard.nextElementSibling.nextElementSibling) {
            errorPercent = errorCard.nextElementSibling.nextElementSibling;
        }
        if (errorPercent) {
            errorPercent.textContent = (stats.errorPercentage || 0).toFixed(1) + '%';
        }

        var warningPercent = warningCount ? warningCount.parentElement.querySelector('.kpi-percent') : null;
        if (!warningPercent && warningCount && warningCount.nextElementSibling && warningCount.nextElementSibling.nextElementSibling) {
            warningPercent = warningCount.nextElementSibling.nextElementSibling;
        }
        if (warningPercent) {
            warningPercent.textContent = (stats.warningPercentage || 0).toFixed(1) + '%';
        }

        // Actualizar gráfico de distribución
        if (window.levelDistribution) {
            window.levelDistribution = {
                error: stats.errorCount,
                warning: stats.warningCount,
                info: stats.infoCount,
                debug: stats.debugCount,
                trace: stats.traceCount
            };
            updateLevelDistributionChart();
        }
    }

    // Load timeline data
    function loadTimeline(silent) {
        silent = silent || false;
        var url = '/api/dashboard/timeline';
        if (state.currentApplication) {
            url += '?application=' + encodeURIComponent(state.currentApplication);
        }

        fetch(url)
            .then(function(response) { return response.json(); })
            .then(function(data) {
                if (data.success && data.data) {
                    console.log('[Dashboard] Timeline cargado');
                    updateTimelineChart(data.data, silent);
                }
            })
            .catch(function(error) {
                console.error('[Dashboard] Error cargando timeline:', error);
            });
    }

    // Update timeline chart
    function updateTimelineChart(data, silent) {
        silent = silent || false;
        if (window.timelineData) {
            window.timelineData = {
                timestamps: data.timestamps || [],
                error: data.errorCounts || [],
                warning: data.warningCounts || [],
                info: data.infoCounts || [],
                debug: data.debugCounts || []
            };
            // Reinicializar gráfico si existe la función
            if (typeof renderTimelineChart === 'function') {
                renderTimelineChart();
            }
        }
    }

    // Load top errors
    function loadTopErrors(limit, silent) {
        silent = silent || false;
        var url = '/api/dashboard/top-errors?limit=' + (limit || 10);
        if (state.currentApplication) {
            url += '&application=' + encodeURIComponent(state.currentApplication);
        }

        fetch(url)
            .then(function(response) { return response.json(); })
            .then(function(data) {
                if (data.success && data.errors) {
                    console.log('[Dashboard] Top errores cargados');
                    updateTopErrors(data.errors, silent);
                }
            })
            .catch(function(error) {
                console.error('[Dashboard] Error cargando top errores:', error);
            });
    }

    // Update top errors UI
    function updateTopErrors(errors, silent) {
        silent = silent || false;
        var container = document.querySelector('.top-errors-list');
        if (!container) return;

        container.innerHTML = '';
        (errors || []).slice(0, 10).forEach(function(error) {
            var errorItem = document.createElement('div');
            errorItem.className = 'error-item';
            errorItem.innerHTML = '' +
                '<div class="error-message">' + (error.message || error.Message || '') + '</div>' +
                '<div class="error-count">' +
                '  <span class="badge bg-danger">' + (error.count || error.Count || 0) + '</span>' +
                '  <span class="error-source">' + (error.source || error.Source || '') + '</span>' +
                '</div>';
            container.appendChild(errorItem);
        });

        if (!silent && window.Toasts) {
            Toasts.success('Top errores actualizado');
        }
    }

    // Update level distribution chart
    function updateLevelDistributionChart() {
        if (typeof renderLevelDistributionChart === 'function') {
            renderLevelDistributionChart();
        }
    }

    // Mostrar notificación temporal — delegado al sistema global de toasts (no intrusivo).
    // Mantiene la firma vieja por compatibilidad con código que aún la llame.
    function showNotification(message, type) {
        if (window.Toasts) {
            var fn = { success: 'success', error: 'error', warning: 'warning', info: 'info' }[type] || 'info';
            Toasts[fn](message);
            return;
        }
        console.log('[Dashboard] ' + type + ': ' + message);
    }

    // Render dashboard
    function renderDashboard() {
        console.log('[Dashboard] Renderizando...');
        // El dashboard se renderiza desde la vista Razor, aquí solo hacemos actualizaciones
    }

    // Initialize discover page
    function initDiscoverPage() {
        console.log('Initializing discover page...');
        var container = document.getElementById('discover-container');
        if (container) {
            container.innerHTML = '<div class="discover-content"><p>Discover page loaded successfully</p></div>';
        }
    }

    // Update dashboard data
    function updateData(newData) {
        state.data = newData;
        renderDashboard();
    }

    // Add widget
    function addWidget(widget) {
        state.widgets.push(widget);
    }

    // Get dashboard state
    function getState() {
        return state;
    }

    // Cleanup al descargar la página
    function destroy() {
        if (state.autoRefreshInterval) {
            clearInterval(state.autoRefreshInterval);
        }
        if (window.SignalRConnectionManager) {
            window.SignalRConnectionManager.unsubscribeFromDashboard(state.currentApplication);
        }
    }

    // Public API
    return {
        init: init,
        initDiscoverPage: initDiscoverPage,
        updateData: updateData,
        addWidget: addWidget,
        getState: getState,
        refreshDashboard: refreshDashboard,
        loadStatistics: loadStatistics,
        loadTimeline: loadTimeline,
        loadTopErrors: loadTopErrors,
        destroy: destroy
    };
})();

// Initialize dashboard when ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        Dashboard.init();
    });
} else {
    Dashboard.init();
}

// Cleanup when leaving page
window.addEventListener('beforeunload', function() {
    Dashboard.destroy();
});

