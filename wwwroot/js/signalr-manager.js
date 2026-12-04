/**
 * SignalR Connection Manager
 * Gestiona la conexión con los hubs de SignalR para actualizaciones en tiempo real
 */

window.SignalRConnectionManager = (function () {
    'use strict';

    // State
    const state = {
        logsConnection: null,
        dashboardConnection: null,
        isConnecting: false,
        reconnectAttempts: 0,
        maxReconnectAttempts: 5,
        reconnectDelay: 2000,
        debugMode: true // Cambiar a false para ocultar logs
    };

    function log(message, type = 'info') {
        const timestamp = new Date().toLocaleTimeString();
        const styles = {
            info: '%c[SignalR]',
            success: '%c[SignalR✓]',
            error: '%c[SignalR✗]',
            warning: '%c[SignalR⚠]'
        };
        const colors = {
            info: 'color: #0066cc',
            success: 'color: #00aa00',
            error: 'color: #cc0000',
            warning: 'color: #cc6600'
        };

        if (state.debugMode) {
            console.log(`${styles[type]} ${message}`, colors[type]);
        }
    }

    // Initialize and connect to hubs
    async function init() {
        try {
            log('Inicializando conexiones...', 'info');
            await connectToLogsHub();
            await connectToDashboardHub();
        } catch (error) {
            log('Error al inicializar: ' + error.message, 'error');
        }
    }

    // Connect to Logs Hub
    async function connectToLogsHub() {
        try {
            if (state.isConnecting) {
                log('LogsHub: Ya estoy conectando...', 'warning');
                return;
            }
            state.isConnecting = true;

            state.logsConnection = new signalR.HubConnectionBuilder()
                .withUrl('/hubs/logs', {
                    skipNegotiation: false,
                    transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling
                })
                .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
                .withHubProtocol(new signalR.JsonHubProtocol())
                .build();

            // Setup event handlers
            state.logsConnection.on('OnNewLogs', onNewLogs);
            state.logsConnection.on('OnLogsUpdated', onLogsUpdated);

            state.logsConnection.onreconnecting((error) => {
                log('LogsHub reconectando...', 'warning');
            });

            state.logsConnection.onreconnected((connectionId) => {
                log(`LogsHub reconectado. ID: ${connectionId}`, 'success');
                state.reconnectAttempts = 0;
                // Resuscribir después de reconectar
                resubscribeToLogs();
            });

            state.logsConnection.onclose((error) => {
                log('LogsHub conexión cerrada', 'error');
                state.isConnecting = false;
                attemptReconnectLogs();
            });

            await state.logsConnection.start();
            log('LogsHub conectado exitosamente', 'success');
            state.isConnecting = false;
            state.reconnectAttempts = 0;
        } catch (error) {
            log('Error conectando LogsHub: ' + error.message, 'error');
            state.isConnecting = false;
            attemptReconnectLogs();
        }
    }

    // Connect to Dashboard Hub
    async function connectToDashboardHub() {
        try {
            if (state.isConnecting) {
                log('DashboardHub: Ya estoy conectando...', 'warning');
                return;
            }

            state.dashboardConnection = new signalR.HubConnectionBuilder()
                .withUrl('/hubs/dashboard', {
                    skipNegotiation: false,
                    transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling
                })
                .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
                .withHubProtocol(new signalR.JsonHubProtocol())
                .build();

            // Setup event handlers
            state.dashboardConnection.on('OnDashboardUpdated', onDashboardUpdated);
            state.dashboardConnection.on('OnStatisticsUpdated', onStatisticsUpdated);
            state.dashboardConnection.on('OnTopErrorsUpdated', onTopErrorsUpdated);

            state.dashboardConnection.onreconnecting((error) => {
                log('DashboardHub reconectando...', 'warning');
            });

            state.dashboardConnection.onreconnected((connectionId) => {
                log(`DashboardHub reconectado. ID: ${connectionId}`, 'success');
                state.reconnectAttempts = 0;
                // Resuscribir después de reconectar
                resubscribeToDashboard();
            });

            state.dashboardConnection.onclose((error) => {
                log('DashboardHub conexión cerrada', 'error');
                attemptReconnectDashboard();
            });

            await state.dashboardConnection.start();
            log('DashboardHub conectado exitosamente', 'success');
            state.reconnectAttempts = 0;
        } catch (error) {
            log('Error conectando DashboardHub: ' + error.message, 'error');
            attemptReconnectDashboard();
        }
    }

    // Subscribe to logs for a specific application
    async function subscribeToApplication(application) {
        if (!state.logsConnection || state.logsConnection.state !== signalR.HubConnectionState.Connected) {
            log('LogsHub no está conectado aún', 'warning');
            return;
        }

        try {
            await state.logsConnection.invoke('SubscribeToApplication', application);
            log(`Suscrito a LogsHub - Aplicación: ${application || 'todas'}`, 'success');
        } catch (error) {
            log('Error suscribiendo a LogsHub: ' + error.message, 'error');
        }
    }

    // Unsubscribe from logs for a specific application
    async function unsubscribeFromApplication(application) {
        if (!state.logsConnection || state.logsConnection.state !== signalR.HubConnectionState.Connected) {
            return;
        }

        try {
            await state.logsConnection.invoke('UnsubscribeFromApplication', application);
            log(`Desuscrito de LogsHub - Aplicación: ${application || 'todas'}`, 'info');
        } catch (error) {
            log('Error desuscribiendo de LogsHub: ' + error.message, 'error');
        }
    }

    // Subscribe to dashboard for a specific application
    async function subscribeToDashboard(application) {
        // Si no está conectado, esperar
        if (!state.dashboardConnection) {
            log('DashboardHub no está inicializado, esperando...', 'warning');
            await new Promise(resolve => {
                const checkInterval = setInterval(() => {
                    if (state.dashboardConnection && state.dashboardConnection.state === signalR.HubConnectionState.Connected) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 100);
                // Timeout después de 5 segundos
                setTimeout(() => {
                    clearInterval(checkInterval);
                    log('Timeout esperando DashboardHub', 'error');
                    resolve();
                }, 5000);
            });
        }

        if (!state.dashboardConnection || state.dashboardConnection.state !== signalR.HubConnectionState.Connected) {
            log('DashboardHub no está conectado aún', 'warning');
            return;
        }

        try {
            await state.dashboardConnection.invoke('SubscribeToDashboard', application);
            log(`Suscrito a DashboardHub - Aplicación: ${application || 'todas'}`, 'success');
        } catch (error) {
            log('Error suscribiendo a DashboardHub: ' + error.message, 'error');
        }
    }

    // Unsubscribe from dashboard for a specific application
    async function unsubscribeFromDashboard(application) {
        if (!state.dashboardConnection || state.dashboardConnection.state !== signalR.HubConnectionState.Connected) {
            return;
        }

        try {
            await state.dashboardConnection.invoke('UnsubscribeFromDashboard', application);
            log(`Desuscrito de DashboardHub - Aplicación: ${application || 'todas'}`, 'info');
        } catch (error) {
            log('Error desuscribiendo de DashboardHub: ' + error.message, 'error');
        }
    }

    // Handle new logs notification (payload: { count, application, timestamp })
    function onNewLogs(data) {
        data = data || {};
        log(`Nuevos logs recibidos: ${data.count || 1}`, 'success');
        document.dispatchEvent(new CustomEvent('signalr-new-logs', { detail: data }));
    }

    // Handle logs update notification
    function onLogsUpdated(data) {
        log('Logs actualizados vía SignalR', 'success');
        document.dispatchEvent(new CustomEvent('signalr-logs-updated', { detail: data }));
    }

    // Handle dashboard update notification
    function onDashboardUpdated(data) {
        log('Dashboard actualizado vía SignalR', 'success');
        document.dispatchEvent(new CustomEvent('signalr-dashboard-updated', { detail: data }));
    }

    // Handle statistics update
    function onStatisticsUpdated(stats) {
        log('Estadísticas actualizadas vía SignalR', 'success');
        document.dispatchEvent(new CustomEvent('signalr-statistics-updated', { detail: stats }));
    }

    // Handle top errors update
    function onTopErrorsUpdated(errors) {
        log('Top errores actualizados vía SignalR', 'success');
        document.dispatchEvent(new CustomEvent('signalr-top-errors-updated', { detail: errors }));
    }

    // ---- Live status indicator (sidebar) ----
    // Muestra el estado de la conexión en tiempo real: En vivo / Reconectando / Pausado / Sin conexión.
    function updateLiveStatus() {
        const el = document.getElementById('live-status');
        if (!el) return;

        const textEl = el.querySelector('.live-status-text');
        const autoRefresh = window.Prefs ? window.Prefs.get('autoRefresh') : true;
        const logsState = state.logsConnection ? state.logsConnection.state : 'Disconnected';
        const dashState = state.dashboardConnection ? state.dashboardConnection.state : 'Disconnected';

        let cls = 'is-live', text = 'En vivo';
        if (!autoRefresh) {
            cls = 'is-paused'; text = 'Pausado';
        } else if (logsState === 'Reconnecting' || dashState === 'Reconnecting') {
            cls = 'is-offline'; text = 'Reconectando…';
        } else if (logsState !== 'Connected' && dashState !== 'Connected') {
            cls = 'is-offline'; text = 'Sin conexión';
        }

        el.classList.remove('is-live', 'is-paused', 'is-offline');
        el.classList.add(cls);
        if (textEl) textEl.textContent = text;
    }

    function setupLiveStatus() {
        if (!document.getElementById('live-status')) return;
        updateLiveStatus();
        setInterval(updateLiveStatus, 2000);
        document.addEventListener('prefs-changed', updateLiveStatus);
    }

    // Reconnection logic for Logs Hub
    function attemptReconnectLogs() {
        if (state.reconnectAttempts < state.maxReconnectAttempts) {
            state.reconnectAttempts++;
            log(`Reintentando LogsHub (${state.reconnectAttempts}/${state.maxReconnectAttempts})...`, 'warning');
            setTimeout(() => {
                connectToLogsHub();
            }, state.reconnectDelay);
        } else {
            log('No se pudo reconectar LogsHub después de varios intentos', 'error');
        }
    }

    // Reconnection logic for Dashboard Hub
    function attemptReconnectDashboard() {
        if (state.reconnectAttempts < state.maxReconnectAttempts) {
            state.reconnectAttempts++;
            console.log(`[DashboardHub] Reintentando conexión (${state.reconnectAttempts}/${state.maxReconnectAttempts})...`);
            setTimeout(() => {
                connectToDashboardHub();
            }, state.reconnectDelay);
        } else {
            console.error('[DashboardHub] No se pudo reconectar después de varios intentos');
        }
    }

    // Resubscribe to logs after reconnection
    function resubscribeToLogs() {
        const app = window.currentApplication || null;
        subscribeToApplication(app);
    }

    // Resubscribe to dashboard after reconnection
    function resubscribeToDashboard() {
        const app = window.currentApplication || null;
        subscribeToDashboard(app);
    }

    // Public API
    return {
        init,
        subscribeToApplication,
        unsubscribeFromApplication,
        subscribeToDashboard,
        unsubscribeFromDashboard,
        getLogsConnection: () => state.logsConnection,
        getDashboardConnection: () => state.dashboardConnection
    };
})();

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        SignalRConnectionManager.init();
        setupSidebarAutoRefreshToggle();
        setupLiveStatus();
    });
} else {
    SignalRConnectionManager.init();
    setupSidebarAutoRefreshToggle();
    setupLiveStatus();
}

// Toggle global "Actualización automática" del sidebar.
// Persiste en localStorage vía Prefs; Dashboard y Logs reaccionan al evento 'prefs-changed'.
function setupSidebarAutoRefreshToggle() {
    const toggle = document.getElementById('toggle-autorefresh');
    if (!toggle || !window.Prefs) return;

    toggle.checked = Prefs.get('autoRefresh');

    toggle.addEventListener('change', () => {
        Prefs.set('autoRefresh', toggle.checked);
        if (window.Toasts) {
            if (toggle.checked) {
                Toasts.info('Actualización automática activada');
            } else {
                Toasts.warning('Actualización automática desactivada — refrescá manualmente con el botón "Actualizar"', { duration: 5000 });
            }
        }
    });
}
