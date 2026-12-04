# SignalR Auto-Refresh Implementation Guide

## Overview
Se ha implementado un sistema de actualización automática en tiempo real (real-time) para Dashboard y Logs usando SignalR. El sistema está diseñado para:

1. **Escuchar cambios de logs en tiempo real** sin necesidad de recargar (F5)
2. **Actualizar el dashboard automáticamente** con datos frescos
3. **Mantener los filtros y contexto** (aplicación, página actual) durante la actualización
4. **Funcionar en conexiones inestables** con reconexión automática
5. **Tener fallback a polling** cada 30 segundos si SignalR no está disponible

---

## Architecture

### Backend Components

#### 1. **Hubs** (`Hubs/LogsHub.cs` y `Hubs/DashboardHub.cs`)
- Gestionar suscripciones de clientes a grupos por aplicación
- Métodos para suscribirse/desuscribirse

#### 2. **LogNotificationService** (`Services/Implementation/LogNotificationService.cs`)
- Enviar notificaciones a través de SignalR cuando hay cambios
- Se inyecta en LogWriter u otros servicios para notificar eventos

#### 3. **Controllers** (actualizado)
- Todos los endpoints API ahora aceptan parámetro `application` para mantener contexto

### Frontend Components

#### 1. **signalr-manager.js**
- Cliente de SignalR que gestiona conexiones a ambos hubs
- Reconexión automática
- Dispara eventos custom de JavaScript

#### 2. **logs-viewer.js** (actualizado)
- Escucha eventos de SignalR
- Refresca tabla de logs sin recargar
- Mantiene página actual y filtros
- Polling de fallback cada 30 segundos

#### 3. **dashboard.js** (actualizado)
- Escucha eventos de actualización de dashboard
- Refresca estadísticas, timeline y top errores
- Actualiza KPIs en tiempo real
- Polling de fallback cada 30 segundos

---

## How It Works

### Real-Time Flow (SignalR)

```
LogWriter/Service
	↓
LogNotificationService.NotifyNewLogsAsync()
	↓
SignalR Hub (LogsHub/DashboardHub)
	↓
Groups (grouped by application)
	↓
Connected Clients (web browsers)
	↓
Custom Events (signalr-new-logs, signalr-statistics-updated, etc.)
	↓
logs-viewer.js / dashboard.js listeners
	↓
Fetch API to refresh data silently
	↓
DOM Updates
```

### Fallback Flow (Polling)

Si SignalR no está disponible:
- Dashboard refresca cada 30 segundos automáticamente
- Logs refresca cada 30 segundos automáticamente
- Se mantiene el contexto (filtros, página actual)

---

## Configuration & Setup

### 1. Enable SignalR in Your Startup

Ya está configurado en `Program.cs`:

```csharp
builder.Services.AddSignalR();
// ...
app.MapHub<LogsHub>("/hubs/logs");
app.MapHub<DashboardHub>("/hubs/dashboard");
```

### 2. Register ILogNotificationService

Ya está registrado en `Program.cs`:

```csharp
builder.Services.AddScoped<ILogNotificationService, LogNotificationService>();
```

### 3. Include Scripts in Your Views

La carpeta compartida (`_Layout.cshtml`) ya incluye:

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/microsoft-signalr/8.0.0/signalr.min.js"></script>
<script src="~/js/signalr-manager.js" asp-append-version="true"></script>
<script src="~/js/logs-viewer.js" asp-append-version="true"></script>
<script src="~/js/dashboard.js" asp-append-version="true"></script>
```

---

## Usage in Services

Para notificar sobre cambios en logs, inyecta `ILogNotificationService`:

```csharp
public class LogWriter
{
	private readonly ILogNotificationService _notificationService;

	public LogWriter(ILogNotificationService notificationService)
	{
		_notificationService = notificationService;
	}

	public async Task WriteLogAsync(LogEntity log)
	{
		// ... escritura del log ...

		// Notificar a los clientes conectados
		await _notificationService.NotifyNewLogsAsync(log.Application, 1);
		await _notificationService.NotifyDashboardUpdateAsync(log.Application);
	}
}
```

---

## Events Dispatched

### LogsHub Events
- **OnNewLogs**: Nuevos logs disponibles
  ```javascript
  document.addEventListener('signalr-new-logs', (e) => {
	  console.log('Nuevos logs:', e.detail.logs);
  });
  ```

- **OnLogsUpdated**: Logs actualizados
  ```javascript
  document.addEventListener('signalr-logs-updated', (e) => {
	  console.log('Logs actualizado');
  });
  ```

### DashboardHub Events
- **OnDashboardUpdated**: Dashboard requiere actualización
- **OnStatisticsUpdated**: Estadísticas actualizadas
- **OnTopErrorsUpdated**: Top errores actualizados

---

## Troubleshooting

### SignalR Not Connecting

1. **Verificar que WebSocket está disponible** (algunos proxies lo bloquean)
2. **Ver logs en Developer Tools** (F12 → Console)
3. **Verificar que los hubs están mapeados** en Program.cs
4. **Verificar autenticación** (si requiere roles)

### Auto-Refresh Not Working

1. **Verificar que polling fallback está activo** (cada 30 segundos)
2. **Revisar Console del navegador** para errores
3. **Verificar que endpoints `/api/logs/stats`, `/api/logs/search` responden**
4. **Verificar que `window.currentApplication` está seteado** correctamente

### Performance Issues

Si hay demasiadas notificaciones:
1. Aumentar el intervalo de polling (en `logs-viewer.js` y `dashboard.js`)
2. Implementar debouncing en las notificaciones del servidor
3. Limitar frecuencia de notificaciones por segundo

---

## Customization

### Change Auto-Refresh Interval

En `logs-viewer.js`:
```javascript
this.autoRefreshInterval = setInterval(() => {
	if (this.autoRefreshEnabled) {
		this.refreshLogs(true);
	}
}, 30000);  // Cambiar a otro valor en ms
```

### Change SignalR Reconnect Strategy

En `signalr-manager.js`:
```javascript
state.logsConnection = new signalR.HubConnectionBuilder()
	.withUrl('/hubs/logs')
	.withAutomaticReconnect([0, 2000, 10000])  // Personalizar delays
	.build();
```

### Disable Auto-Refresh

```javascript
LogsViewer.autoRefreshEnabled = false;
Dashboard.autoRefreshEnabled = false;
```

---

## Flow Diagram

```
Dashboard / Logs Page Load
	↓
SignalRConnectionManager.init()
	↓
Conectar a /hubs/logs y /hubs/dashboard
	↓
Suscribirse a grupo de aplicación
	↓
Configurar auto-refresh polling (fallback)
	↓
Escuchar eventos de SignalR
	↓
Cuando llega evento:
	├─ Refresca datos vía API (/api/logs/search, /api/logs/stats, etc.)
	├─ Mantiene página actual y filtros
	├─ Actualiza DOM
	└─ Muestra notificación

Cuando no hay SignalR (fallback):
	└─ Polling automático cada 30s
```

---

## Testing

### Manual Testing

1. Abre Dashboard y Logs en dos pestañas
2. Genera un nuevo log (escribe en la base de datos)
3. Observa cómo se actualiza automáticamente en las pestañas
4. No debería necesitar F5

### Testing Polling Fallback

1. Desactiva WebSocket en Developer Tools (F12 → Network → "Disable cache" → ver WS)
2. Genera un nuevo log
3. El polling fallback debería actualizar en ~30 segundos

### Testing Reconnection

1. Pausa la conexión en Developer Tools (Throttling)
2. Resume después de un tiempo
3. Debería reconectar automáticamente

---

## Limitations & Future Improvements

### Current Limitations
1. Auto-refresh es "pull" (cliente pide datos), no "push" total
2. No hay sincronización entre pestañas abiertas del mismo usuario
3. No hay persistencia de estado entre recargas

### Possible Improvements
1. Agregar debouncing en cliente para reducir número de peticiones
2. Implementar sincronización entre pestañas con `SharedWorker` o `BroadcastChannel`
3. Agregar indicador visual de "actualización en progreso"
4. Implementar actualizaciones incrementales (solo cambios) en lugar de recargar todo
5. Agregar configuración de intervalo de auto-refresh desde Settings

---

## Support & Questions

Para problemas o mejoras, revisar:
- Logs en servidor (Serilog)
- Logs en navegador (DevTools Console)
- Network tab (ver llamadas a /api/logs/stats, etc.)
- WebSocket connection (verificar /hubs/logs y /hubs/dashboard)
