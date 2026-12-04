# Guía de Prueba: Auto-Refresh con SignalR

## 🔍 Cómo Probar el Auto-Refresh

### Paso 1: Abrir la Consola del Navegador
1. Abre **Dashboard** o **Logs** en tu navegador
2. Presiona **F12** para abrir Developer Tools
3. Ve a la pestaña **Console**

Deberías ver mensajes como estos:
```
[SignalR✓] LogsHub conectado exitosamente
[SignalR✓] DashboardHub conectado exitosamente
[SignalR✓] Suscrito a LogsHub - Aplicación: todas
[SignalR✓] Suscrito a DashboardHub - Aplicación: todas
```

---

### Paso 2: Generar Nuevos Logs

Tienes varias opciones:

#### **Opción A: Desde tu Aplicación con Serilog**
Si tienes una aplicación que registra logs en Seq, simplemente:
1. Genera un evento en tu aplicación (error, warning, info, etc.)
2. El log aparecerá en la base de datos

#### **Opción B: Escribir un Log Manual en la API**
Usa Postman, cURL o PowerShell para escribir un log:

```powershell
# PowerShell
$body = @{
	timestamp = [datetime]::UtcNow
	level = "Error"
	message = "Test message from PowerShell"
	source = "TestApplication"
	application = "MiApp"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5000/api/logs/write" `
  -Method Post `
  -ContentType "application/json" `
  -Body $body
```

#### **Opción C: Escribir en la Base de Datos Directamente**
Si tienes acceso a MongoDB o RavenDB, inserta un log directamente.

---

### Paso 3: Observar la Actualización

**En la Console del navegador:**
Deberías ver mensajes como:
```
[SignalR✓] Nuevos logs recibidos: 1
[LogsViewer] Logs refrescados: 1
[Dashboard] Estadísticas cargadas
```

**En la página:**
- Los **logs nuevos deberían aparecer** sin recargar
- El **contador de logs** debería aumentar
- Las **estadísticas (KPIs)** deberían actualizarse
- El **timeline** debería refrescarse

---

## 🧪 Troubleshooting

### Problema: La Console muestra "LogsHub no está conectado"

**Causas posibles:**
1. Los hubs no están mapeados correctamente en `Program.cs`
2. El servidor está usando HTTPS pero el cliente intenta HTTP
3. WebSocket está bloqueado (firewall, proxy)

**Soluciones:**
```bash
# Verificar que los hubs estén registrados
cd C:\DESADEV\LogsViewer
dotnet run

# En el navegador, ver si sale error en Network tab → WS (WebSocket)
```

---

### Problema: La Console muestra conexión exitosa pero no hay actualizaciones

**Esto significa que:**
1. ✅ La conexión SignalR está establecida
2. ✅ El cliente está suscrito
3. ❌ El servidor NO está enviando notificaciones

**Solución:** El `LogMonitoringHostedService` debe estar detectando cambios

```csharp
// En Program.cs, verificar que esté registrado:
builder.Services.AddHostedService<LogMonitoringHostedService>();
```

**Revisar logs del servidor:**
En la salida de consola del servidor, deberías ver:
```
[LogMonitoring] Iniciando servicio de monitoreo de logs...
[LogMonitoring] Logs nuevos detectados en app_MiApp: ...
[LogMonitoring] Notificaciones enviadas para app_MiApp
```

Si NO ves estos mensajes, el servicio no está detectando cambios.

---

### Problema: Los logs se actualizan pero muy lentamente

**El `LogMonitoringHostedService` chequea cada 10 segundos.**

Para cambiar el intervalo, edita `LogMonitoringHostedService.cs`:

```csharp
// Cambiar de 10 segundos a otro valor
var timer = new PeriodicTimer(TimeSpan.FromSeconds(10));  // ← Cambiar aquí
```

Opciones:
- 5 segundos: más rápido pero consume más CPU
- 10 segundos: balanceado
- 30 segundos: más lento pero consume menos recursos

---

## 📊 Monitoreo Avanzado

### Ver qué está monitoreando el servidor

En `LogMonitoringHostedService.cs`, habilitar más logging:

```csharp
_logger.LogInformation($"[LogMonitoring] Chequeando aplicación: {key}");

if (!recentLogs.Any())
{
	_logger.LogInformation($"[LogMonitoring] Sin logs en {key}");
	return;
}
```

---

### Ver qué está pasando en el cliente

En `signalr-manager.js`, el `state.debugMode` está en `true` por defecto.

Deberías ver en Console todos los eventos:
```
[SignalR✓] LogsHub conectado exitosamente
[SignalR✓] Suscrito a LogsHub - Aplicación: todas
[SignalR✓] Nuevos logs recibidos: 1
[LogsViewer] Logs refrescados: 1
```

---

## 🔄 Flujo Completo de Datos

```
1. Nueva entrada en base de datos (logs)
   ↓
2. LogMonitoringHostedService detecta cambio (cada 10 seg)
   ↓
3. Llama a LogNotificationService.NotifyNewLogsAsync()
   ↓
4. SignalR Hub envía evento a grupo de clientes
   ↓
5. Navegador recibe evento (Console: "Nuevos logs recibidos")
   ↓
6. logs-viewer.js listener dispara
   ↓
7. Fetch a /api/logs/search con página actual
   ↓
8. DOM se actualiza con nuevos logs
   ↓
9. Notificación visual en la página
```

---

## ✅ Checklist de Configuración

- [ ] `LogMonitoringHostedService` está en `Program.cs` como `AddHostedService`
- [ ] `ILogNotificationService` está registrado como `AddScoped`
- [ ] Los hubs están mapeados en `Program.cs`: `MapHub<LogsHub>` y `MapHub<DashboardHub>`
- [ ] `signalr-manager.js` está incluido en `_Layout.cshtml`
- [ ] `logs-viewer.js` y `dashboard.js` están incluidos
- [ ] Developer Console muestra "[SignalR✓]" al abrir Dashboard/Logs
- [ ] Network tab muestra conexión a `/hubs/logs` (tipo: websocket)

---

## 📝 Notas Importantes

### El Polling de Fallback
Si SignalR falla, hay un **polling automático cada 30 segundos**:
- Esto asegura que siempre se actualice, aunque no funcione WebSocket
- Ver en `logs-viewer.js` línea: `setInterval(function() { ... }, 30000);`

### Cambio de Aplicación
Cuando cambias la aplicación en el dropdown:
1. Se desuscribe del grupo anterior
2. Se suscribe al grupo nuevo
3. Los logs se recargan para la nueva aplicación
4. Ver en Console: `Desuscrito de LogsHub - Aplicación: ...`
5. Ver en Console: `Suscrito a LogsHub - Aplicación: ...`

### Múltiples Pestañas
Cada pestaña es una conexión SignalR independiente:
- Pestaña 1 → Conexión LogsHub #1
- Pestaña 2 → Conexión LogsHub #2
- El servidor envía notificaciones a AMBAS

---

## 🚀 Resumen de lo Implementado

✅ **Backend:**
- `LogMonitoringHostedService`: Monitorea cambios en logs cada 10 segundos
- `LogNotificationService`: Envía notificaciones vía SignalR
- `LogsHub` y `DashboardHub`: Hubs para subscripciones

✅ **Frontend:**
- `signalr-manager.js`: Gestiona conexión y eventos
- `logs-viewer.js`: Refresca logs automáticamente
- `dashboard.js`: Refresca estadísticas automáticamente
- Fallback: Polling cada 30 segundos si falla WebSocket

✅ **Configuración:**
- Registrado en `Program.cs`
- Mapeado en rutas de hubs
- Incluido en vistas

---

## 🆘 Soporte

Si algo no funciona:
1. Abre **F12 → Console** y busca errores
2. Abre **F12 → Network** y busca conexión a `/hubs/logs`
3. Revisa los logs del servidor (`dotnet run`)
4. Verifica que `LogMonitoringHostedService` está registrado

¡Listo! 🎉
