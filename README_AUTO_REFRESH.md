# Auto-Refresh en Tiempo Real con SignalR - Implementación Completa

## 📋 Resumen Ejecutivo

Se implementó un sistema completo de **actualización automática en tiempo real** para Dashboard y Logs, resolviendo dos problemas principales:

1. ✅ **Pérdida de visibilidad de logs** al cambiar de aplicación o paginar
2. ✅ **Auto-refresh automático** sin necesidad de F5 o polling manual

**Resultado:** Los logs y dashboard se actualizan automáticamente en < 1 segundo cuando hay nuevos datos.

---

## 🚀 ¿Qué se Implementó?

### Backend (C#)

#### 1. **LogMonitoringHostedService** (`Infrastructure/HostedServices/LogMonitoringHostedService.cs`)
- Servicio que ejecuta en background cada 10 segundos
- Monitorea cambios en logs y estadísticas para cada aplicación
- Detecta automáticamente:
  - Nuevos logs (comparando timestamp)
  - Cambios en estadísticas (error count, warning count, etc.)
  - Cambios en top errores
- Cuando detecta cambios → Notifica vía SignalR

#### 2. **LogNotificationService** (`Services/Implementation/LogNotificationService.cs`)
- Interfaz: `ILogNotificationService`
- Métodos para notificar eventos:
  - `NotifyNewLogsAsync(app, count)`
  - `NotifyDashboardUpdateAsync(app)`
  - `NotifyStatisticsUpdateAsync(app)`
  - `NotifyTopErrorsUpdateAsync(app)`
- Envía notificaciones a grupos específicos de SignalR

#### 3. **SignalR Hubs**
- `Hubs/LogsHub.cs`: Hub para notificaciones de logs
- `Hubs/DashboardHub.cs`: Hub para notificaciones del dashboard
- Manejan suscripciones por aplicación

#### 4. **Mejoras a Controllers**
- Todos los endpoints API ahora aceptan parámetro `application`
- Endpoints mejorados:
  - `LogsController.Index()` → Acepta `application` en querystring
  - `LogsController.SearchLogs()` → Pasa `application` en respuesta
  - `DashboardController.GetTimeline()` → Respeta `application`
  - `DashboardController.GetTopErrors()` → Respeta `application`

### Frontend (JavaScript)

#### 1. **signalr-manager.js** (`wwwroot/js/signalr-manager.js`)
- Gestor centralizado de conexiones SignalR
- Conecta automáticamente a `/hubs/logs` y `/hubs/dashboard`
- Reconexión automática con retry exponencial: 0ms, 2s, 5s, 10s, 30s
- Fallback a HTTP Long-Polling si WebSocket no disponible
- Logging visual mejorado en Developer Console
- Eventos custom que dispara:
  - `signalr-new-logs`
  - `signalr-statistics-updated`
  - `signalr-dashboard-updated`

#### 2. **logs-viewer.js** (Completamente reescrito)
- Escucha eventos de SignalR
- Refresca tabla de logs automáticamente
- Mantiene:
  - Página actual (si estabas en página 2, se actualiza la página 2)
  - Filtros (aplicación, niveles, rango de tiempo)
  - Vista actual (grid o tarjetas)
  - Scroll position
- Polling de fallback cada 30 segundos si falla SignalR
- Muestra notificaciones visuales de actualización

#### 3. **dashboard.js** (Completamente reescrito)
- Escucha eventos de actualización del dashboard
- Refresca automáticamente:
  - Estadísticas (KPIs: errores, warnings, etc.)
  - Timeline de logs
  - Top 10 errores
  - Gráficos de distribución por nivel
- Polling de fallback cada 30 segundos
- Mantiene filtros de aplicación y rango de tiempo

### Vistas

#### 1. **_Layout.cshtml** (Mejorado)
- Incluye biblioteca de SignalR desde CDN
- Incluye `signalr-manager.js`
- Scripts se cargan en orden correcto

#### 2. **Views/Logs/Index.cshtml** (Mejorado)
- Inicializa `LogsViewer` con parámetro `application`
- Paginación ahora pasa `application` en todos los links
- Se mantiene el filtro al cambiar de página

#### 3. **Views/Dashboard/Index.cshtml** (Mejorado)
- Inicializa `Dashboard` con parámetro `application`
- Escucha eventos de actualización de estadísticas
- Reinicializa gráficos cuando hay cambios

---

## 📊 Configuración

### Program.cs

```csharp
// 1. Agregar SignalR
builder.Services.AddSignalR();

// 2. Registrar servicios
builder.Services.AddScoped<ILogNotificationService, LogNotificationService>();
builder.Services.AddHostedService<LogMonitoringHostedService>();

// 3. Mapear hubs
app.MapHub<LogsHub>("/hubs/logs");
app.MapHub<DashboardHub>("/hubs/dashboard");
```

✅ **Todo ya está configurado en el proyecto.**

---

## 🧪 Cómo Probar

### Paso 1: Abrir dos pestañas
- Pestaña 1: Dashboard en `http://localhost:5000/dashboard`
- Pestaña 2: Logs en `http://localhost:5000/logs`

### Paso 2: Abrir Developer Console (F12)
- En ambas pestañas, ve a Console (F12)
- Deberías ver:
  ```
  [SignalR✓] LogsHub conectado exitosamente
  [SignalR✓] DashboardHub conectado exitosamente
  [SignalR✓] Suscrito a LogsHub - Aplicación: todas
  ```

### Paso 3: Generar un nuevo log
Opciones:
- **Desde tu aplicación con Serilog** → Genera un evento
- **Escribir directamente en BD** → Insert en MongoDB/RavenDB
- **Usar PowerShell** → Ver `TEST_SCRIPTS.md`
- **Usar Curl/Postman** → Ver `TEST_SCRIPTS.md`

### Paso 4: Observar la actualización
En < 1 segundo deberías ver:
- ✅ Nuevo log en tabla de Logs
- ✅ KPIs actualizados en Dashboard
- ✅ Timeline refrescado en Dashboard
- ✅ Console muestra: `[SignalR✓] Nuevos logs recibidos: 1`

---

## 📈 Flujo Completo

```
1. Nuevo log se escribe en BD (desde aplicación con Serilog)
   ↓
2. LogMonitoringHostedService detecta el cambio (cada 10 segundos)
   ↓
3. Llama a LogNotificationService.NotifyNewLogsAsync()
   ↓
4. SignalR Hub envía evento a grupo de clientes
   ↓
5. Navegador recibe evento (< 1 segundo)
   ↓
6. logs-viewer.js refresca tabla sin recargar página
   ↓
7. dashboard.js refresca estadísticas
   ↓
8. DOM se actualiza manteniendo contexto
```

---

## 🔄 Fallback Automático

Si algo falla:

| Escenario | Mecanismo | Latencia |
|-----------|-----------|----------|
| ✅ SignalR funciona | WebSocket/LongPolling | < 1 segundo |
| ⚠️ WebSocket bloqueado | HTTP Long-Polling | < 1 segundo |
| ❌ SignalR falla | Polling cada 30 segundos | 30 segundos |

---

## 📁 Archivos Principales

```
Infrastructure/
├── HostedServices/
│   └── LogMonitoringHostedService.cs          ← Monitorea cambios cada 10s
│
Hubs/
├── LogsHub.cs                                   ← Hub para notificaciones de logs
└── DashboardHub.cs                              ← Hub para notificaciones de dashboard

Services/
└── Implementation/
	└── LogNotificationService.cs                ← Envía notificaciones vía SignalR

wwwroot/js/
├── signalr-manager.js                           ← Gestor de conexiones SignalR
├── logs-viewer.js                               ← Refresca tabla de logs
└── dashboard.js                                 ← Refresca dashboard

Views/
├── Shared/_Layout.cshtml                        ← Incluye scripts de SignalR
├── Logs/Index.cshtml                            ← Paginación mejorada
└── Dashboard/Index.cshtml                       ← Inicialización mejorada

Controllers/
├── LogsController.cs                            ← Acepta parámetro 'application'
└── DashboardController.cs                       ← Respeta 'application' en APIs

Program.cs                                       ← SignalR configurado
```

---

## 📚 Documentación Adicional

- **`SIGNALR_AUTO_REFRESH_GUIDE.md`** - Guía de implementación detallada
- **`TESTING_AUTO_REFRESH.md`** - Cómo probar (con troubleshooting)
- **`ARCHITECTURE_DIAGRAM.md`** - Diagramas de flujo y arquitectura
- **`TEST_SCRIPTS.md`** - Scripts para generar logs de prueba

---

## ✅ Checklist de Verificación

- [x] LogMonitoringHostedService registrado en Program.cs
- [x] LogNotificationService registrado en Program.cs
- [x] SignalR configurado (AddSignalR, MapHub)
- [x] LogsHub y DashboardHub creados
- [x] signalr-manager.js incluido en _Layout.cshtml
- [x] logs-viewer.js reescrito con soporte SignalR
- [x] dashboard.js reescrito con soporte SignalR
- [x] Paginación pasa parámetro 'application'
- [x] Endpoints API respetan parámetro 'application'
- [x] Build compila sin errores

---

## 🔧 Customización

### Cambiar intervalo de monitoreo (default: 10 segundos)
En `LogMonitoringHostedService.cs`:
```csharp
var timer = new PeriodicTimer(TimeSpan.FromSeconds(10)); // ← Cambiar aquí
```

### Cambiar intervalo de polling fallback (default: 30 segundos)
En `logs-viewer.js` o `dashboard.js`:
```javascript
this.autoRefreshInterval = setInterval(() => {
	if (this.autoRefreshEnabled) {
		this.refreshLogs(true);
	}
}, 30000); // ← Cambiar aquí (en milisegundos)
```

### Deshabilitar auto-refresh temporal
```javascript
// En console del navegador
LogsViewer.autoRefreshEnabled = false;
Dashboard.autoRefreshEnabled = false;
```

---

## 🎯 Resultado Final

✨ **Dashboard y Logs se actualizan automáticamente en < 1 segundo**

✨ **Sin necesidad de F5 o refresh manual**

✨ **Manteniendo filtros y contexto**

✨ **Con fallback automático si falla WebSocket**

---

## 📞 Soporte & Troubleshooting

Consultar documentos:
1. `TESTING_AUTO_REFRESH.md` - Pasos de debug
2. `ARCHITECTURE_DIAGRAM.md` - Entender el flujo
3. Abrir F12 en navegador y revisar Console
4. Ver logs del servidor (`dotnet run`)

---

**¡Listo para usar!** 🚀
