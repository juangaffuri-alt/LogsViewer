using LogsViewer.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace LogsViewer.Services.Implementation;

/// <summary>
/// Servicio para notificar cambios en logs y dashboard a través de SignalR.
/// Se usa desde LogWriter y otros servicios para triggear actualizaciones en tiempo real.
/// </summary>
public interface ILogNotificationService
{
    /// <summary>
    /// Notificar que hay nuevos logs para una aplicación específica.
    /// </summary>
    Task NotifyNewLogsAsync(string? application, int count);

    /// <summary>
    /// Notificar que el dashboard debe refrescarse para una aplicación.
    /// </summary>
    Task NotifyDashboardUpdateAsync(string? application);

    /// <summary>
    /// Notificar actualización de estadísticas.
    /// </summary>
    Task NotifyStatisticsUpdateAsync(string? application);

    /// <summary>
    /// Notificar actualización de top errores.
    /// </summary>
    Task NotifyTopErrorsUpdateAsync(string? application);
}

public class LogNotificationService : ILogNotificationService
{
    private readonly IHubContext<LogsHub> _logsHubContext;
    private readonly IHubContext<DashboardHub> _dashboardHubContext;
    private readonly ILogger<LogNotificationService> _logger;

    public LogNotificationService(
        IHubContext<LogsHub> logsHubContext,
        IHubContext<DashboardHub> dashboardHubContext,
        ILogger<LogNotificationService> logger)
    {
        _logsHubContext = logsHubContext;
        _dashboardHubContext = dashboardHubContext;
        _logger = logger;
    }

    public async Task NotifyNewLogsAsync(string? application, int count)
    {
        try
        {
            var groupName = GetApplicationGroup(application);
            var logs = new { count, application, timestamp = DateTime.UtcNow };

            await _logsHubContext.Clients
                .Group(groupName)
                .SendAsync("OnNewLogs", logs);

            _logger.LogInformation($"Notificación de nuevos logs enviada a {groupName}: {count} logs");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, $"Error notificando nuevos logs para {application}");
        }
    }

    public async Task NotifyDashboardUpdateAsync(string? application)
    {
        try
        {
            var groupName = GetDashboardGroup(application);
            var update = new { application, timestamp = DateTime.UtcNow };

            await _dashboardHubContext.Clients
                .Group(groupName)
                .SendAsync("OnDashboardUpdated", update);

            _logger.LogInformation($"Notificación de actualización de dashboard enviada a {groupName}");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, $"Error notificando actualización de dashboard para {application}");
        }
    }

    public async Task NotifyStatisticsUpdateAsync(string? application)
    {
        try
        {
            var groupName = GetDashboardGroup(application);
            var update = new { application, timestamp = DateTime.UtcNow };

            await _dashboardHubContext.Clients
                .Group(groupName)
                .SendAsync("OnStatisticsUpdated", update);

            _logger.LogInformation($"Notificación de estadísticas enviada a {groupName}");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, $"Error notificando estadísticas para {application}");
        }
    }

    public async Task NotifyTopErrorsUpdateAsync(string? application)
    {
        try
        {
            var groupName = GetDashboardGroup(application);
            var update = new { application, timestamp = DateTime.UtcNow };

            await _dashboardHubContext.Clients
                .Group(groupName)
                .SendAsync("OnTopErrorsUpdated", update);

            _logger.LogInformation($"Notificación de top errores enviada a {groupName}");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, $"Error notificando top errores para {application}");
        }
    }

    /// <summary>
    /// Generar nombre de grupo para logs basado en aplicación.
    /// </summary>
    private static string GetApplicationGroup(string? application)
    {
        return string.IsNullOrEmpty(application) 
            ? "all_applications" 
            : $"app_{application}";
    }

    /// <summary>
    /// Generar nombre de grupo para dashboard basado en aplicación.
    /// </summary>
    private static string GetDashboardGroup(string? application)
    {
        return string.IsNullOrEmpty(application) 
            ? "dashboard_all" 
            : $"dashboard_app_{application}";
    }
}
