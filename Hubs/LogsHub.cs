using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace LogsViewer.Hubs;

/// <summary>
/// Hub de SignalR para notificaciones en tiempo real de cambios en logs.
/// Los clientes se conectan a este hub para recibir actualizaciones automáticas.
/// </summary>
[Authorize(Roles = "Desarrollo,Admin")]
public class LogsHub : Hub
{
    private readonly ILogger<LogsHub> _logger;

    public LogsHub(ILogger<LogsHub> logger)
    {
        _logger = logger;
    }

    public override async Task OnConnectedAsync()
    {
        _logger.LogInformation($"Cliente conectado a LogsHub: {Context.ConnectionId}");
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _logger.LogInformation($"Cliente desconectado de LogsHub: {Context.ConnectionId}");
        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Suscribir a cambios de logs para una aplicación específica.
    /// </summary>
    public async Task SubscribeToApplication(string? application)
    {
        var groupName = GetApplicationGroup(application);
        await Groups.AddToGroupAsync(Context.ConnectionId, groupName);
        _logger.LogInformation($"Cliente {Context.ConnectionId} suscrito a: {groupName}");
    }

    /// <summary>
    /// Desuscribir de cambios de logs.
    /// </summary>
    public async Task UnsubscribeFromApplication(string? application)
    {
        var groupName = GetApplicationGroup(application);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, groupName);
        _logger.LogInformation($"Cliente {Context.ConnectionId} desuscrito de: {groupName}");
    }

    /// <summary>
    /// Generar nombre de grupo basado en aplicación.
    /// Si application es null, retorna "all_applications".
    /// </summary>
    private static string GetApplicationGroup(string? application)
    {
        return string.IsNullOrEmpty(application) 
            ? "all_applications" 
            : $"app_{application}";
    }
}
