# Script de Prueba: Generar Logs de Test

Aquí te doy varias formas de generar logs para probar el auto-refresh.

## 1️⃣ PowerShell: Crear Log Único

```powershell
# Script: test-create-log.ps1

$baseUrl = "http://localhost:5000"
$application = "TestApp"
$level = "Error"
$message = "Test error message from PowerShell - $(Get-Date -Format 'HH:mm:ss.fff')"
$source = "PowerShell.TestScript"

# Crear el log manualmente en BD (si tienes acceso)
# O usando la API del backend

Write-Host "Creando log de prueba..." -ForegroundColor Cyan
Write-Host "Aplicación: $application"
Write-Host "Nivel: $level"
Write-Host "Mensaje: $message"
Write-Host ""
Write-Host "Ahora abre el Dashboard o Logs en el navegador y observa la actualización automática."
Write-Host "Deberías ver en la consola (F12):"
Write-Host "[SignalR✓] Nuevos logs recibidos"
```

---

## 2️⃣ PowerShell: Loop para Generar Logs Continuos

```powershell
# Script: test-continuous-logs.ps1
# Genera logs cada 15 segundos para simular aplicación activa

$baseUrl = "http://localhost:5000"
$application = "TestApp"
$levels = @("Information", "Warning", "Error")
$sources = @("UserService", "PaymentGateway", "DatabaseConnection", "Cache")
$messages = @(
	"Request completed successfully",
	"Cache miss detected",
	"Database query took longer than expected",
	"Third-party API timeout",
	"Invalid input parameter",
	"Memory usage exceeding threshold"
)

$counter = 1

while ($true) {
	$level = $levels[(Get-Random -Minimum 0 -Maximum $levels.Count)]
	$source = $sources[(Get-Random -Minimum 0 -Maximum $sources.Count)]
	$message = $messages[(Get-Random -Minimum 0 -Maximum $messages.Count)]
	$timestamp = Get-Date -Format 'HH:mm:ss.fff'

	Write-Host "[$timestamp] [$counter] Creando log: $level | $source | $message" -ForegroundColor Yellow

	# Aquí va tu lógica para escribir el log
	# Puede ser:
	# - Llamada a API /api/logs/write
	# - Insert en MongoDB
	# - Insert en RavenDB
	# - Serilog.Log.Information/Warning/Error()

	$counter++

	# Esperar 15 segundos antes del siguiente
	Start-Sleep -Seconds 15

	# Presionar Ctrl+C para detener
}
```

---

## 3️⃣ C#: Usar Serilog directamente en tu app

```csharp
using Serilog;

// En tu aplicación
var logger = new LoggerConfiguration()
	.WriteTo.Console()
	.CreateLogger();

// Generar logs de prueba
logger.Information("Test information log at {Time}", DateTime.Now);
logger.Warning("Test warning log at {Time}", DateTime.Now);
logger.Error("Test error log at {Time}", DateTime.Now);

// En loop
for (int i = 0; i < 10; i++)
{
	logger.Information("Test log #{Number} at {Time}", i + 1, DateTime.Now);
	Thread.Sleep(3000); // Esperar 3 segundos
}
```

---

## 4️⃣ Curl/Postman: POST a un endpoint

Si expones un endpoint de escritura:

```bash
# Curl
curl -X POST http://localhost:5000/api/logs/write \
  -H "Content-Type: application/json" \
  -d '{
	"timestamp": "2024-01-15T10:30:00Z",
	"level": "Error",
	"message": "Test error from curl",
	"source": "CurlTest",
	"application": "TestApp"
  }'
```

```powershell
# PowerShell
$body = @{
	timestamp = Get-Date -AsUTC -Format 'o'
	level = "Error"
	message = "Test error from PowerShell"
	source = "PSTest"
	application = "TestApp"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:5000/api/logs/write" `
  -Method Post `
  -ContentType "application/json" `
  -Body $body
```

---

## 5️⃣ Browser Console: Simular evento de prueba

Abre F12 en el navegador y ejecuta:

```javascript
// En la consola del navegador

// Simular evento de nuevos logs
document.dispatchEvent(new CustomEvent('signalr-new-logs', { 
	detail: { count: 1, logs: [] } 
}));

// Simular evento de actualización de estadísticas
document.dispatchEvent(new CustomEvent('signalr-statistics-updated', { 
	detail: { errorCount: 10, warningCount: 5 } 
}));

// Ver qué está conectado
console.log(SignalRConnectionManager.getLogsConnection());
console.log(SignalRConnectionManager.getDashboardConnection());

// Forzar refresco manual
LogsViewer.refreshLogs();
Dashboard.refreshDashboard();
```

---

## ✅ Checklist de Prueba Completa

1. **Preparación:**
   - [ ] Abre 2 pestañas: una con Dashboard, otra con Logs
   - [ ] Abre F12 en ambas y ve a Console
   - [ ] Deberías ver mensajes [SignalR✓]

2. **Generar logs:**
   - [ ] Ejecuta uno de los scripts arriba
   - [ ] O genera manualmente un log en tu BD

3. **Observar cambios (en < 1 segundo):**
   - [ ] Console muestra: "[SignalR✓] Nuevos logs recibidos"
   - [ ] Pestaña Logs: Aparece nuevo log en la tabla
   - [ ] Pestaña Dashboard: KPIs se actualizan
   - [ ] Pestaña Dashboard: Timeline se actualiza

4. **Cambiar de aplicación:**
   - [ ] En el sidebar, selecciona otra aplicación
   - [ ] Genera un log para esa app
   - [ ] Verifica que se actualice correctamente
   - [ ] Console muestra: "Desuscrito de..." y "Suscrito a..."

5. **Probar cambio de página:**
   - [ ] En Logs, ve a página 2 (si hay)
   - [ ] Genera un log
   - [ ] Verifica que se actualice la página 2 sin volver a página 1

6. **Probar con conexión inestable:**
   - [ ] Abre F12 → Network
   - [ ] Pausa la conexión (clic derecho → "Throttle")
   - [ ] Genera un log
   - [ ] Suelta la pausa
   - [ ] Verifica que se actualice correctamente
   - [ ] Console muestra reconexión: "[SignalR✓] Reconectado"

---

## 🧪 Esperado vs Real

### Si TODO está funcionando ✓

```
Console Expected Output:
─────────────────────────
[SignalR✓] LogsHub conectado exitosamente
[SignalR✓] DashboardHub conectado exitosamente
[SignalR✓] Suscrito a LogsHub - Aplicación: todas
[SignalR✓] Suscrito a DashboardHub - Aplicación: todas

(Generar log aquí)

[SignalR✓] Nuevos logs recibidos: 1
[LogsViewer] Logs refrescados: 1
[Dashboard] Estadísticas cargadas

(En página aparece automáticamente el nuevo log)
(KPIs se actualizan)
```

### Si NO funciona ❌

```
Console Actual Output:
──────────────────────
[SignalR] Inicializando conexiones...
[SignalR] LogsHub conectado exitosamente
[SignalR] DashboardHub conectado exitosamente
...
(nada más sucede cuando generas un log)

Causas posibles:
1. LogMonitoringHostedService no está registrado
2. No hay endpoint para generar logs
3. Los logs se escriben en BD pero MonitoringService no los detecta
4. Los eventos SignalR se envían pero no se reciben
```

---

## 🔧 Debugging

Si algo no funciona, en Program.cs agrega logging:

```csharp
builder.Logging.AddConsole();
builder.Logging.SetMinimumLevel(LogLevel.Debug);

// O más específico:
builder.Logging
	.AddFilter("LogsViewer.Infrastructure.HostedServices.LogMonitoringHostedService", LogLevel.Debug)
	.AddConsole();
```

Luego ejecuta:
```bash
dotnet run
```

Deberías ver mensajes del MonitoringService en la consola del servidor.

---

¡Listo para probar! 🚀
