using LogsViewer.Models.Filters;
using LogsViewer.Services.Contracts;
using LogsViewer.Services.Implementation;

namespace LogsViewer.Infrastructure.HostedServices;

/// <summary>
/// Servicio que monitorea cambios en logs y notifica a través de SignalR.
/// Se ejecuta en background y detecta cuando hay nuevos logs, estadísticas actualizadas, etc.
/// Esto es especialmente útil cuando los logs llegan de una API externa (Seq/Serilog).
/// </summary>
public class LogMonitoringHostedService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<LogMonitoringHostedService> _logger;

    // State: último timestamp y conteo conocido por aplicación
    private readonly Dictionary<string, LogsCheckpoint> _lastCheckpoints = new();
    private DateTime _lastCheck = DateTime.UtcNow;

    public LogMonitoringHostedService(
        IServiceScopeFactory scopeFactory,
        ILogger<LogMonitoringHostedService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("[LogMonitoring] Iniciando servicio de monitoreo de logs...");

        // Esperar un poco antes de empezar para que todo esté inicializado
        await Task.Delay(5000, stoppingToken);

        // Ejecutar monitoreo cada 10 segundos
        var timer = new PeriodicTimer(TimeSpan.FromSeconds(10));

        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    await MonitorLogsAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "[LogMonitoring] Error durante monitoreo");
                }
            }
        }
        finally
        {
            timer.Dispose();
            _logger.LogInformation("[LogMonitoring] Servicio de monitoreo detenido");
        }
    }

    private async Task MonitorLogsAsync(CancellationToken cancellationToken)
    {
        using var scope = _scopeFactory.CreateScope();
        var logService = scope.ServiceProvider.GetRequiredService<ILogService>();
        var notificationService = scope.ServiceProvider.GetRequiredService<ILogNotificationService>();

        // Obtener lista de aplicaciones
        var applications = await logService.GetDistinctApplicationsAsync();

        // Monitorear cada aplicación
        foreach (var app in applications)
        {
            try
            {
                await CheckApplicationChangesAsync(app, logService, notificationService, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"[LogMonitoring] Error monitoreando aplicación: {app}");
            }
        }

        // También monitorear "todas las aplicaciones"
        try
        {
            await CheckApplicationChangesAsync(null, logService, notificationService, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[LogMonitoring] Error monitoreando todas las aplicaciones");
        }

        _lastCheck = DateTime.UtcNow;
    }

    private async Task CheckApplicationChangesAsync(
        string? application,
        ILogService logService,
        ILogNotificationService notificationService,
        CancellationToken cancellationToken)
    {
        // Crear clave única para esta aplicación
        var key = string.IsNullOrEmpty(application) ? "__all__" : application;

        // Obtener checkpoint anterior
        if (!_lastCheckpoints.TryGetValue(key, out var lastCheckpoint))
        {
            lastCheckpoint = new LogsCheckpoint();
            _lastCheckpoints[key] = lastCheckpoint;
        }

        // Crear criteria para los últimos 1 minuto
        var criteria = new AdvancedSearchCriteria
        {
            Application = application,
            StartDate = DateTime.UtcNow.AddMinutes(-1),
            EndDate = DateTime.UtcNow
        };

        // Obtener logs recientes
        var recentLogs = await logService.GetRecentLogsAsync(50, criteria);

        if (!recentLogs.Any())
            return;

        // Obtener timestamp más reciente
        var latestTimestamp = recentLogs.Max(l => l.Timestamp);
        var currentCount = recentLogs.Count;

        // Detectar cambios
        bool hasChanges = false;

        // Si el timestamp cambió, hay logs nuevos
        if (latestTimestamp > lastCheckpoint.LastTimestamp)
        {
            _logger.LogInformation($"[LogMonitoring] Logs nuevos detectados en {key}: {latestTimestamp:O}");
            hasChanges = true;

            // Notificar nuevos logs
            var newLogsCount = recentLogs.Count(l => l.Timestamp > lastCheckpoint.LastTimestamp);
            await notificationService.NotifyNewLogsAsync(application, newLogsCount);
        }

        // Obtener estadísticas para detectar cambios
        var stats = await logService.GetStatisticsAsync(criteria);

        // Comparar con última conocida
        if (lastCheckpoint.LastErrorCount != stats.ErrorCount ||
            lastCheckpoint.LastWarningCount != stats.WarningCount ||
            lastCheckpoint.LastTotalCount != stats.TotalLogs)
        {
            _logger.LogInformation(
                $"[LogMonitoring] Cambios en estadísticas detectados en {key}: " +
                $"Errors: {lastCheckpoint.LastErrorCount}→{stats.ErrorCount}, " +
                $"Warnings: {lastCheckpoint.LastWarningCount}→{stats.WarningCount}");
            hasChanges = true;

            // Notificar cambios en estadísticas
            await notificationService.NotifyStatisticsUpdateAsync(application);
        }

        // Si hay cambios, notificar dashboard y logs
        if (hasChanges)
        {
            await notificationService.NotifyDashboardUpdateAsync(application);

            // Actualizar checkpoint
            lastCheckpoint.LastTimestamp = latestTimestamp;
            lastCheckpoint.LastErrorCount = stats.ErrorCount;
            lastCheckpoint.LastWarningCount = stats.WarningCount;
            lastCheckpoint.LastTotalCount = stats.TotalLogs;
            lastCheckpoint.LastCheck = DateTime.UtcNow;

            _logger.LogInformation($"[LogMonitoring] Notificaciones enviadas para {key}");
        }
    }

    /// <summary>
    /// Checkpoint para rastrear cambios en una aplicación
    /// </summary>
    private class LogsCheckpoint
    {
        public DateTime LastTimestamp { get; set; }
        public int LastErrorCount { get; set; }
        public int LastWarningCount { get; set; }
        public int LastTotalCount { get; set; }
        public DateTime LastCheck { get; set; } = DateTime.UtcNow;
    }
}
