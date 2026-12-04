using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace LogsViewer.Hubs;

/// <summary>
/// Hub de SignalR para notificaciones en tiempo real del dashboard.
/// Los clientes se conectan a este hub para recibir actualizaciones automáticas de estadísticas y gráficos.
/// </summary>
[Authorize(Roles = "Desarrollo,Admin")]
public class DashboardHub : Hub
{
    private readonly ILogger<DashboardHub> _logger;

    public DashboardHub(ILogger<DashboardHub> logger)
    {
        _logger = logger;
    }

    public override async Task OnConnectedAsync()
    {
        _logger.LogInformation($"Cliente conectado a DashboardHub: {Context.ConnectionId}");
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _logger.LogInformation($"Cliente desconectado de DashboardHub: {Context.ConnectionId}");
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Suscribir a cambios del dashboard para una aplicación específica.
    /// </summary>
    public async Task SubscribeToDashboard(string? application)
    {
        var groupName = GetDashboardGroup(application);
        await Groups.AddToGroupAsync(Context.ConnectionId, groupName);
        _logger.LogInformation($"Cliente {Context.ConnectionId} suscrito al dashboard: {groupName}");
    }

    /// <summary>
    /// Desuscribir de cambios del dashboard.
    /// </summary>
    public async Task UnsubscribeFromDashboard(string? application)
    {
        var groupName = GetDashboardGroup(application);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, groupName);
        _logger.LogInformation($"Cliente {Context.ConnectionId} desuscrito del dashboard: {groupName}");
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
