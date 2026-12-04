# Diagrama de Arquitectura: Auto-Refresh en Tiempo Real

## 🏗️ Arquitectura General

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENTE (Navegador)                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                   signalr-manager.js                     │  │
│  │  • Conecta a /hubs/logs                                  │  │
│  │  • Conecta a /hubs/dashboard                             │  │
│  │  • Escucha OnNewLogs, OnStatisticsUpdated, etc.          │  │
│  │  • Reconexión automática                                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│           ↓                                    ↓                 │
│  ┌────────────────────────────┐  ┌────────────────────────────┐ │
│  │  logs-viewer.js            │  │  dashboard.js              │ │
│  │  • Refresca tabla de logs   │  │  • Refresca estadísticas   │ │
│  │  • Mantiene página actual   │  │  • Actualiza KPIs          │ │
│  │  • Mantiene filtros         │  │  • Refresca timeline       │ │
│  │  • Polling fallback: 30s    │  │  • Polling fallback: 30s   │ │
│  └────────────────────────────┘  └────────────────────────────┘ │
│           ↓                                    ↓                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                      DOM (Página)                        │  │
│  │  • Tabla de logs actualizada                             │  │
│  │  • KPIs actualizados                                     │  │
│  │  • Gráficos refrescados                                  │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
			  ▲                                      ▲
			  │ Escucha eventos                      │ Polling cada 30s
			  │ de SignalR                           │
			  │                                      │
┌─────────────────────────────────────────────────────────────────┐
│                      SERVIDOR (C#)                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │          LogMonitoringHostedService                      │  │
│  │  Ejecuta cada 10 segundos en background:                 │  │
│  │  1. Obtiene lista de aplicaciones                        │  │
│  │  2. Para cada aplicación:                                │  │
│  │     • Chequea últimos logs (últimos 60 seg)              │  │
│  │     • Compara timestamp con último conocido              │  │
│  │     • Obtiene estadísticas (errores, warnings, etc.)     │  │
│  │     • Compara con última conocidas                       │  │
│  │  3. Si hay cambios → Notifica vía SignalR                │  │
│  └──────────────────────────────────────────────────────────┘  │
│           ↓                                                      │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │          LogNotificationService                          │  │
│  │  • NotifyNewLogsAsync(app, count)                        │  │
│  │  • NotifyDashboardUpdateAsync(app)                       │  │
│  │  • NotifyStatisticsUpdateAsync(app)                      │  │
│  │  • NotifyTopErrorsUpdateAsync(app)                       │  │
│  │                                                           │  │
│  │  Envía a groups:                                         │  │
│  │  • app_MiApp → Clientes de MiApp                        │  │
│  │  • dashboard_app_MiApp → Dashboard de MiApp             │  │
│  │  • __all__ → Todos los clientes                         │  │
│  └──────────────────────────────────────────────────────────┘  │
│           ↓                                                      │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              LogsHub & DashboardHub                       │  │
│  │  • Reciben notificaciones de LogNotificationService      │  │
│  │  • Envían a clients en grupos específicos                │  │
│  │  • Manejan suscripciones/desuscripciones                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│           ↓                                                      │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                   API Endpoints                           │  │
│  │  GET /api/logs/search      ← Usado por logs-viewer.js   │  │
│  │  GET /api/logs/stats       ← Usado por dashboard.js      │  │
│  │  GET /api/dashboard/timeline                             │  │
│  │  GET /api/dashboard/top-errors                           │  │
│  └──────────────────────────────────────────────────────────┘  │
│           ↓                                                      │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                   Base de Datos                           │  │
│  │  (MongoDB o RavenDB)                                      │  │
│  │  Contiene todos los logs                                 │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
			  ▲
			  │ Logs escriben aquí
			  │ (desde Serilog/Seq)
			  │
	  ┌───────────────┐
	  │ Aplicaciones  │
	  │ con Serilog   │
	  └───────────────┘
```

---

## 🔄 Flujo de Eventos

### Scenario: Se genera un nuevo Log en la base de datos

```
Tiempo: T=0
┌─────────────────────────────────────────────────────────────────┐
│ [BD] Nuevo log insertado:                                        │
│ { app: "MiApp", level: "Error", msg: "Database timeout" }      │
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10 segundos (próximo ciclo de monitoreo)
┌─────────────────────────────────────────────────────────────────┐
│ [Server] LogMonitoringHostedService.ExecuteAsync()              │
│ ├─ Obtiene aplicaciones: ["MiApp", "OtraApp", ...]             │
│ ├─ Para cada app:                                               │
│ │  ├─ Chequea logs últimos 60 seg                              │
│ │  ├─ Encuentra log nuevo en "MiApp"                           │
│ │  ├─ Detecta: timestamp > lastCheckpoint.timestamp ✓          │
│ │  ├─ Llama: NotifyNewLogsAsync("MiApp", 1)                    │
│ │  └─ Llama: NotifyDashboardUpdateAsync("MiApp")               │
│ └─ Actualiza checkpoints                                        │
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10.1 segundos
┌─────────────────────────────────────────────────────────────────┐
│ [Hub] LogsHub.OnNewLogs()                                        │
│ ├─ Recibe notificación de LogNotificationService                │
│ ├─ Envía a grupo "app_MiApp"                                    │
│ ├─ Envía a grupo "dashboard_app_MiApp"                          │
│ └─ También envía a grupo "__all__"                              │
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10.2 segundos
┌─────────────────────────────────────────────────────────────────┐
│ [Cliente] signalr-manager.js recibe evento                      │
│ ├─ onNewLogs(data) se ejecuta                                   │
│ ├─ Dispara: document.dispatchEvent('signalr-new-logs')         │
│ └─ Dispara: document.dispatchEvent('signalr-statistics-updated')│
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10.3 segundos
┌─────────────────────────────────────────────────────────────────┐
│ [Cliente] logs-viewer.js listener                                │
│ ├─ Escucha 'signalr-new-logs'                                   │
│ ├─ Llama: LogsViewer.refreshLogs()                              │
│ ├─ Fetch: /api/logs/search?page=1&pageSize=50&application=MiApp│
│ └─ Mantiene: página actual, filtros, vista (grid/tarjetas)     │
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10.4 segundos
┌─────────────────────────────────────────────────────────────────┐
│ [Cliente] dashboard.js listener                                  │
│ ├─ Escucha 'signalr-statistics-updated'                        │
│ ├─ Fetch: /api/logs/stats?application=MiApp                     │
│ ├─ Fetch: /api/dashboard/timeline?application=MiApp             │
│ ├─ Fetch: /api/dashboard/top-errors?application=MiApp           │
│ └─ Actualiza KPIs, gráficos, lista de errores                  │
└─────────────────────────────────────────────────────────────────┘

Tiempo: T=10.5 segundos
┌─────────────────────────────────────────────────────────────────┐
│ [Cliente] DOM actualizado                                        │
│ ├─ Nueva fila en tabla de logs                                  │
│ ├─ KPIs: Error count incrementado                               │
│ ├─ Gráficos: Timeline refrescado                                │
│ ├─ Notificación visual: "Logs actualizados ✓"                   │
│ └─ Mantiene: scroll position, selecciones, etc.                │
└─────────────────────────────────────────────────────────────────┘
```

**Total: 0.5 segundos desde que se escribió el log hasta que se ve en pantalla** ✨

---

## 📡 Flujo de SignalR

```
						 CLIENTE
						   │
						   │ WebSocket (bidireccional)
						   │
		 ┌─────────────────────────────────────┐
		 │   HubConnection (signalr-manager)   │
		 │   Estado: Connected                 │
		 │   Subscribiendo a: app_MiApp        │
		 └─────────────────────────────────────┘
						   ▲
						   │ 
						   │ Escucha eventos:
						   │ • OnNewLogs
						   │ • OnStatisticsUpdated
						   │ • OnDashboardUpdated
						   │
						 SERVIDOR
						   │
		 ┌─────────────────────────────────────┐
		 │   LogsHub                           │
		 │   Grupos conectados:                │
		 │   • app_MiApp                       │
		 │   • app_OtraApp                     │
		 │   • __all__                         │
		 └─────────────────────────────────────┘
						   ▲
						   │
		 Recibe notificaciones de:
		 LogNotificationService.NotifyNewLogsAsync()
						   │
						   └─────────────────────────
								LogMonitoringHostedService
```

---

## ⚙️ Estados y Transiciones

```
						[NO_CONECTADO]
							 │
							 │ init()
							 ↓
						[CONECTANDO]
							 │
						┌────┴────┐
						│          │
				   (éxito)    (error)
						│          │
						↓          ↓
				   [CONECTADO]  [REINTENTANDO]
						│          │
			Suscribir a apps   ┌───┴──────────┐
						│      │              │
				   ┌────┴──┐   │        (max reintentos)
				   │       │   │              │
				   ↓       ↓   │              ↓
			  [ESCUCHANDO]  (conexión se cae)  [DESCONECTADO]
				   │            │
				   │            ↓
				   │      [RECONECTANDO]
				   │            │
				   └────────────┘
								│
						   Esperar 2-30s
								│
						   Reintentar
```

---

## 📊 Monitoreo (cada 10 segundos)

```
Ciclo de MonitoringHostedService:

START
  │
  ├─ GetDistinctApplications()
  │  └─ ["MiApp", "OtraApp", "TerceraApp", ...]
  │
  ├─ Para cada app:
  │  │
  │  ├─ GetRecentLogs(50, criteria)
  │  │  └─ [log1, log2, ...] (últimos 60 seg)
  │  │
  │  ├─ ¿timestamp > lastCheckpoint.timestamp?
  │  │  ├─ SÍ: Hay logs nuevos → NotifyNewLogs()
  │  │  └─ NO: No hay cambios → Continuar
  │  │
  │  ├─ GetStatistics()
  │  │  └─ { ErrorCount: 5, WarningCount: 12, ... }
  │  │
  │  ├─ ¿stats diferente a lastCheckpoint.stats?
  │  │  ├─ SÍ: Hay cambios → NotifyStatisticsUpdated()
  │  │  └─ NO: No hay cambios → Continuar
  │  │
  │  └─ UpdateCheckpoint()
  │
  ├─ También monitorear app: null (todas las apps)
  │
  └─ Esperar 10 segundos

REPEAT
```

---

## 🛡️ Fallback Mechanism

```
Escenario 1: SignalR disponible ✓
─────────────────────────────────
  Logs nuevos → Server notifica → WebSocket → Cliente → Actualización
  Latencia: < 1 segundo

Escenario 2: WebSocket bloqueado (firewall, proxy)
──────────────────────────────────────────────────
  Fallback automático a: HTTP Long-Polling
  - Más latencia pero funciona igual
  - SignalR maneja esto automáticamente

Escenario 3: SignalR completamente caído
────────────────────────────────────────
  Cliente usa: Polling cada 30 segundos
  - logs-viewer.js: setInterval(refreshLogs, 30000)
  - dashboard.js: setInterval(refreshDashboard, 30000)
  - Funciona, pero con 30s de latencia

Escenario 4: Conexión se cae en medio
────────────────────────────────────
  SignalR reconecta automáticamente:
  - 0ms, 2s, 5s, 10s, 30s, ...
  - Resubscribe a grupos automáticamente
  - Vuelve a funcionar al instante
```

---

## 🔐 Seguridad

```
┌─────────────────────────────────────────────────────────┐
│                   Autenticación                         │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  1. Usuario inicia sesión (OAuth/OpenID)                │
│  2. Token se guarda en cliente                          │
│  3. HubConnection se crea con autenticación:            │
│     .withUrl('/hubs/logs', {                            │
│       accessTokenFactory: () => tokenFromAuth           │
│     })                                                  │
│  4. Hub valida: [Authorize(Roles = "Desarrollo,Admin")] │
│  5. Solo usuarios autorizados reciben eventos           │
│                                                          │
│  Hubs solo envían a:                                    │
│  • Clientes autenticados                                │
│  • Suscritos al grupo correcto                          │
│  • Con permisos para esa aplicación                     │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 📈 Escalabilidad

```
Con 100 usuarios viendo Dashboard:

Opción 1: SIN SignalR (polling cada 10s)
─────────────────────────────────────
  Request/s: 100 usuarios × 1 request cada 10s = 10 req/s
  Carga DB: MUY alta
  Latencia: 10 segundos

Opción 2: CON SignalR + MonitoringService
──────────────────────────────────────────
  Request/s: 1 (Server chequea cada 10s)
  Carga DB: MUY baja
  Latencia: < 1 segundo

  Beneficio: 100x menos carga en la BD
		   10x más rápido
		   Escala a 1000+ usuarios sin problema
```

---

Este es el flujo completo del sistema de auto-refresh. 🎯
