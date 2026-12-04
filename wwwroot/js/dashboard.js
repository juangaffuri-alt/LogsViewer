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
            refreshDashboard();
        });

        document.addEventListener('signalr-statistics-updated', function(e) {
            console.log('[Dashboard] Estadísticas actualizadas vía SignalR');
            updateStatistics(e.detail);
        });

        document.addEventListener('signalr-top-errors-updated', function(e) {
            console.log('[Dashboard] Top errores actualizados vía SignalR');
            updateTopErrors(e.detail);
        });
    }

    // Setup auto-refresh basado en SignalR (con fallback a polling)
    function setupAutoRefresh() {
        // Subscribir a cambios vía SignalR
        if (window.SignalRConnectionManager) {
            window.SignalRConnectionManager.subscribeToDashboard(state.currentApplication);
            console.log('[Dashboard] Suscrito a DashboardHub para aplicación:', state.currentApplication || 'todas');
        }

        // Si SignalR no estuviera disponible, usar polling como fallback (cada 30 segundos)
        if (!state.autoRefreshInterval) {
            state.autoRefreshInterval = setInterval(function() {
                if (state.autoRefreshEnabled) {
                    refreshDashboard(true); // true = silent refresh
                }
            }, 30000);
        }
    }

    // Refresco automático del dashboard
    function refreshDashboard(silent) {
        silent = silent || false;
        console.log('[Dashboard] Refrescando...');

        // Cargar estadísticas
        loadStatistics(silent);

        // Cargar timeline
        loadTimeline(silent);

        // Cargar top errores
        loadTopErrors(10, silent);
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
                if (!silent) {
                    showNotification('Error al cargar estadísticas', 'error');
                }
            });
    }

    // Update statistics UI
    function updateStatistics(stats, silent) {
        silent = silent || false;

        // Actualizar KPIs
        var errorCount = document.querySelector('.kpi-value.error');
        var warningCount = document.querySelector('.kpi-value.warning');
        var infoCount = document.querySelector('.kpi-value.info');
        var totalCount = document.querySelector('.kpi-grid .kpi-card:last-child .kpi-value');

        if (errorCount) errorCount.textContent = stats.errorCount || 0;
        if (warningCount) warningCount.textContent = stats.warningCount || 0;
        if (infoCount) infoCount.textContent = stats.infoCount || 0;
        if (totalCount) totalCount.textContent = stats.totalLogs || 0;

        // Actualizar porcentajes
        var errorPercent = document.querySelector('.kpi-value.error').nextElementSibling.nextElementSibling;
        if (errorPercent) {
            errorPercent.textContent = (stats.errorPercentage || 0).toFixed(1) + '%';
        }

        var warningPercent = document.querySelector('.kpi-value.warning').nextElementSibling.nextElementSibling;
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

        if (!silent) {
            showNotification('Estadísticas actualizadas', 'success');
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

        if (!silent) {
            showNotification('Top errores actualizado', 'success');
        }
    }

    // Update level distribution chart
    function updateLevelDistributionChart() {
        if (typeof renderLevelDistributionChart === 'function') {
            renderLevelDistributionChart();
        }
    }

    // Mostrar notificación temporal
    function showNotification(message, type) {
        type = type || 'info';
        var alertClass = {
            'success': 'alert-success',
            'error': 'alert-danger',
            'info': 'alert-info',
            'warning': 'alert-warning'
        }[type] || 'alert-info';

        var alert = document.createElement('div');
        alert.className = 'alert ' + alertClass + ' alert-dismissible fade show';
        alert.style.position = 'fixed';
        alert.style.top = '20px';
        alert.style.right = '20px';
        alert.style.zIndex = '9999';
        alert.style.minWidth = '300px';
        alert.innerHTML = '' +
            message +
            '<button type="button" class="btn-close" data-bs-dismiss="alert"></button>';

        document.body.appendChild(alert);
        setTimeout(function() { alert.remove(); }, 4000);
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

