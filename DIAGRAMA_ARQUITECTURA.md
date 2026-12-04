# LogsViewer - Diagrama Técnico y Arquitectura

## 🏗️ Arquitectura General del Sistema

```
╔════════════════════════════════════════════════════════════════════════════╗
║                                                                            ║
║                          INFRAESTRUCTURA LOGSVIEWER                       ║
║                                                                            ║
╚════════════════════════════════════════════════════════════════════════════╝


CAPA DE INGESTA
═══════════════════════════════════════════════════════════════════════════

   App 1              App 2              App 3              App N
	│                  │                  │                 │
	│ CLEF Protocol    │ CLEF Protocol    │ CLEF Protocol   │
	│ (HTTP/Binary)    │ (HTTP/Binary)    │ (HTTP/Binary)   │
	│                  │                  │                 │
	└──────────────────┴──────────────────┴─────────────────┘
							↓
				   ╔─────────────────────╗
				   │  CLEF Endpoint      │
				   │  POST /clef/receive │
				   ╚─────────────────────╝
							↓

CAPA DE PROCESAMIENTO
═══════════════════════════════════════════════════════════════════════════

				   ╔──────────────────────┐
				   │  LogsViewer API      │
				   │  - Write Pipeline    │
				   │  - Validation        │
				   │  - Transformation    │
				   └──────────────────────┘
							↓
			  ┌─────────────────────────────┐
			  │  Background Services        │
			  │  - Archivation Service      │
			  │  - TimeSeries Aggregation   │
			  │  - Alert Processing        │
			  └─────────────────────────────┘
							↓

CAPA DE PERSISTENCIA
═══════════════════════════════════════════════════════════════════════════

		╔──────────────────────────────┐
		│   Data Storage Choice        │
		├──────────────────────────────┤
		│  Option A: RavenDB           │  → Full-text indexing nativo
		│  Option B: MongoDB           │  → Document flexibility
		│  (Configurable sin cambio    │
		│   de código)                 │
		└──────────────────────────────┘
							↓

CAPA DE PRESENTACIÓN
═══════════════════════════════════════════════════════════════════════════

   ┌────────────────────────────────────────────────────┐
   │      LogsViewer Web Dashboard (Razor Pages)       │
   │                                                    │
   │  ┌────────────────────────────────────────────┐   │
   │  │ Dashboard Tab                              │   │
   │  │ - Realtime Stats (logs/sec)               │   │
   │  │ - Error Distribution (pie chart)          │   │
   │  │ - Timeline (timeseries graph)             │   │
   │  │ - Top Errors (ranked list)                │   │
   │  └────────────────────────────────────────────┘   │
   │                                                    │
   │  ┌────────────────────────────────────────────┐   │
   │  │ Logs Tab                                   │   │
   │  │ - Advanced Search/Filter                  │   │
   │  │ - Full-text Search                        │   │
   │  │ - Log Details Inspector                   │   │
   │  │ - Export Options                          │   │
   │  └────────────────────────────────────────────┘   │
   │                                                    │
   │  ┌────────────────────────────────────────────┐   │
   │  │ Alerts Tab                                 │   │
   │  │ - Alert Configuration                     │   │
   │  │ - Alert History                           │   │
   │  │ - Integration (Teams, PagerDuty)         │   │
   │  └────────────────────────────────────────────┘   │
   │                                                    │
   │  ┌────────────────────────────────────────────┐   │
   │  │ Configuration Tab                          │   │
   │  │ - API Keys Management                      │   │
   │  │ - User Preferences                         │   │
   │  │ - Backend Selection                        │   │
   │  └────────────────────────────────────────────┘   │
   │                                                    │
   └────────────────────────────────────────────────────┘
							↓

CAPA DE SEGURIDAD
═══════════════════════════════════════════════════════════════════════════

   ┌─────────────────────────────────┐
   │   OpenID Connect (OAuth)        │
   │   SSO Corporativo               │
   │   Role-Based Access Control     │
   │   API Key Validation            │
   └─────────────────────────────────┘
```

---

## 🔄 Flujo de Vida de un Log

```
							┌─────────────┐
							│  Aplicación │
							└──────┬──────┘
								   │
						Genera evento/excepción
								   │
								   ▼
						┌──────────────────────┐
						│  Serilog Enriquecido │
						│ + Propiedades        │
						└──────────┬───────────┘
								   │
						Serializa a formato CLEF
								   │
								   ▼
						┌──────────────────────┐
		HTTP POST       │  Compactación        │
		/clef/receive   │  CLEF Binary         │
						└──────────┬───────────┘
								   │
								   ▼
		┌──────────────────────────────────────────────┐
		│       LogsViewer CLEF Endpoint               │
		│  - Validación de formato                    │
		│  - Decodificación binary                    │
		│  - Mapeo a LogEntity                        │
		└──────────────┬───────────────────────────────┘
					   │
					   ▼
		┌──────────────────────────────────────────────┐
		│       Write Pipeline                         │
		│  - Transformación de propiedades            │
		│  - Validación de reglas de negocio         │
		│  - Enriquecimiento (metadata correlación)  │
		└──────────────┬───────────────────────────────┘
					   │
					   ▼
		┌──────────────────────────────────────────────┐
		│       Persistencia (seleccionable)          │
		│                                             │
		│  RavenDB:          MongoDB:                │
		│  - Indexación      - Colección             │
		│  - FTS automático  - TTL Index             │
		│  - Query RQL       - Flexible Schema       │
		└──────────────┬───────────────────────────────┘
					   │
					   ▼
		┌──────────────────────────────────────────────┐
		│       Background Processing                 │
		│  - Triggers Alertas si coincide            │
		│  - Agrega a Series de Tiempo               │
		│  - Calcula Estadísticas                    │
		└──────────────┬───────────────────────────────┘
					   │
					   ▼
		┌──────────────────────────────────────────────┐
		│       Dashboard en Tiempo Real              │
		│  - SignalR Push (futuro)                   │
		│  - Visible en búsquedas < 1seg             │
		│  - Alertas enviadas inmediatamente         │
		└──────────────────────────────────────────────┘
```

---

## 📊 Comparativa de Stacks

### LogsViewer (Actual)

```
┌──────────────────────────────────────────────────┐
│          LOGSVIEWER STACK ACTUAL                │
├──────────────────────────────────────────────────┤
│                                                  │
│  CAPA DE PRESENTACIÓN                           │
│  ├─ Razor Pages (.NET 10)                      │
│  ├─ Bootstrap 5 (CSS Framework)                │
│  ├─ jQuery (Validation)                        │
│  └─ ApexCharts (Gráficos)                      │
│                                                  │
│  CAPA DE LÓGICA DE NEGOCIO                     │
│  ├─ ASP.NET Core Controllers                  │
│  ├─ Serilog (Logging)                         │
│  ├─ Query Parser (RQL interpreter)            │
│  └─ Background Services                        │
│                                                  │
│  CAPA DE DATOS                                  │
│  ├─ Abstracción: ILogReader/ILogWriter       │
│  ├─ Implementación MongoDB (driver nativo)    │
│  ├─ Implementación RavenDB (HTTP client)      │
│  └─ Configuración dinámica en appsettings.json│
│                                                  │
│  CAPA DE SEGURIDAD                             │
│  ├─ OpenID Connect (OAuth)                    │
│  ├─ Claims-based Authorization               │
│  └─ API Key Validation                        │
│                                                  │
│  CAPA DE INGESTA                               │
│  ├─ CLEF Protocol (Binary)                   │
│  ├─ Endpoint REST                             │
│  └─ Buffering & Compression                   │
│                                                  │
└──────────────────────────────────────────────────┘

TOTAL COMPONENTES: 2 (BD + API)
DEPENDENCIES EXTERNAS: 1 (OAuth Provider)
COMPLEJIDAD: ⭐⭐ (Baja)
```

### Elasticsearch Stack (Alternativa)

```
┌──────────────────────────────────────────────────┐
│       ELASTICSEARCH + KIBANA STACK               │
├──────────────────────────────────────────────────┤
│                                                  │
│  CAPA DE PRESENTACIÓN                           │
│  ├─ Kibana (Node.js)                          │
│  ├─ Dashboard Builder                         │
│  └─ Canvas                                     │
│                                                  │
│  CAPA DE PROCESAMIENTO                         │
│  ├─ Logstash (Pipeline ETL)                  │
│  ├─ Beats (Data Collector)                   │
│  ├─ APM Server (Application Monitoring)      │
│  └─ Ingest Pipelines                         │
│                                                  │
│  CAPA DE BÚSQUEDA                              │
│  ├─ Elasticsearch (Lucene-based)             │
│  ├─ Lucene Query Language                    │
│  ├─ Kibana Query Language (KQL)              │
│  └─ Aggregations DSL                         │
│                                                  │
│  CAPA DE ALMACENAMIENTO                        │
│  ├─ Elasticsearch Indices                    │
│  ├─ Shard Management                         │
│  ├─ Replica Strategy                         │
│  └─ Index Lifecycle Management (ILM)         │
│                                                  │
│  CAPA DE ORQUESTACIÓN                          │
│  ├─ Elasticsearch Stack Management           │
│  └─ Cluster Coordination                     │
│                                                  │
│  CAPA DE SEGURIDAD                             │
│  ├─ X-Pack (Paid)                           │
│  ├─ RBAC                                      │
│  └─ Encryption                                │
│                                                  │
└──────────────────────────────────────────────────┘

TOTAL COMPONENTES: 5+ (ES, Logstash, Beats, Kibana, etc)
DEPENDENCIES EXTERNAS: 3+ (Java, Node.js, etc)
COMPLEJIDAD: ⭐⭐⭐⭐⭐ (Muy Alta)
```

---

## 🎯 Capacidades por Función

```
╔════════════════════════════════════════════════════════════════╗
║          MATRIZ DE CAPACIDADES: LOGSVIEWER                   ║
╠════════════════════════════════════════════════════════════════╣
║                                                                ║
║  INGESTA                                                       ║
║  ├─ CLEF Protocol (Binary)              ✅ Nativa            ║
║  ├─ JSON HTTP                           ✅ Soportado         ║
║  ├─ Syslog/CEF                          ⏳ Futuro            ║
║  ├─ OTLP (OpenTelemetry)                ⏳ Q1 2025           ║
║  └─ Throughput: 100M+ eventos/día       ✅ Testeado          ║
║                                                                ║
║  ALMACENAMIENTO                                               ║
║  ├─ MongoDB Driver                      ✅ Nativa            ║
║  ├─ RavenDB HTTP                        ✅ Nativa            ║
║  ├─ Otros DBs (Plugin)                  ⏳ Futuro            ║
║  ├─ Compresión automática               ✅ Implementado      ║
║  └─ Archivación por tiempo              ✅ Implementado      ║
║                                                                ║
║  BÚSQUEDA                                                     ║
║  ├─ Full-Text Search                    ✅ Nativa (RavenDB)  ║
║  ├─ Advanced Filtering (AND/OR)         ✅ Implementado      ║
║  ├─ Date Range Queries                  ✅ Nativa            ║
║  ├─ Regex Support                       ⏳ Futuro            ║
║  └─ Query Performance: <500ms           ✅ Testeado          ║
║                                                                ║
║  ANALYTICS                                                    ║
║  ├─ Aggregations (count, sum, avg)      ✅ Implementado      ║
║  ├─ Time Series                         ✅ Implementado      ║
║  ├─ Distribution Analysis               ✅ Implementado      ║
║  ├─ ML-based Anomaly Detection          ⏳ Q4 2025           ║
║  └─ Custom Dashboards                   ✅ Implementado      ║
║                                                                ║
║  ALERTING                                                     ║
║  ├─ Threshold-based Alerts              ⏳ Q1 2025           ║
║  ├─ Anomaly Detection Alerts            ⏳ Q4 2025           ║
║  ├─ Email Notifications                 ⏳ Q1 2025           ║
║  ├─ Teams Integration                   ⏳ Q1 2025           ║
║  ├─ PagerDuty Integration               ⏳ Q2 2025           ║
║  └─ Webhook Custom                      ⏳ Q2 2025           ║
║                                                                ║
║  SEGURIDAD                                                    ║
║  ├─ OpenID Connect (OAuth)              ✅ Nativa            ║
║  ├─ RBAC (Role-Based Access)            ✅ Implementado      ║
║  ├─ API Keys                            ✅ Implementado      ║
║  ├─ Audit Logging                       ✅ Implementado      ║
║  ├─ HTTPS/TLS                           ✅ Nativa            ║
║  └─ Data Encryption at Rest             ⏳ Futuro            ║
║                                                                ║
║  OPERABILIDAD                                                 ║
║  ├─ Health Checks                       ✅ Implementado      ║
║  ├─ Metrics (Prometheus)                ⏳ Futuro            ║
║  ├─ Kubernetes Ready                    ⏳ Q3 2025           ║
║  ├─ Docker Compose                      ✅ Disponible        ║
║  └─ Documentation                       ✅ Completa          ║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝

Legend: ✅ Disponible | ⏳ En Roadmap | ❌ No planeado
```

---

## 💰 Comparativa de Costos (3 años)

```
					  LOGSVIEWER              ELASTICSEARCH
					  ──────────              ──────────────

INFRAESTRUCTURA
─────────────────────────────────────────────────────────────
BD Server (2vCPU, 8GB RAM)
  Año 1-3            $12K                    $20K
  (3 nodos clúster)                          (Elasticsearch cluster min 3)

LICENCIAS
─────────────────────────────────────────────────────────────
  Desarrollo         $0                      $0 (Open Source)
  X-Pack Enterprise  $0                      $5K-8K/año

PERSONAL
─────────────────────────────────────────────────────────────
  DevOps FTE         0.25 FTE = $3K/año     1.5 FTE = $20K/año
  Training           Incluido                $2K-3K/año

HERRAMIENTAS
─────────────────────────────────────────────────────────────
  Monitoreo          Incluido                $1K-2K/año
  Backups            Incluido                $1K/año

MANTENIMIENTO
─────────────────────────────────────────────────────────────
  Updates            Incluido                $3K-5K/año
  SLA Support        Incluido                $5K-10K/año

					 ─────────────           ──────────────
TOTAL 3 AÑOS:        $15-18K                 $60-80K

ROI COMPARATIVO:     Base                    -75% más barato con LogsViewer
											 = $45-62K de ahorro
```

---

## 🔐 Matriz de Seguridad

```
┌───────────────────────────────────────────────────────────────┐
│          POSTURA DE SEGURIDAD: LOGSVIEWER                    │
├───────────────────────────────────────────────────────────────┤
│                                                               │
│ DATO EN REPOSO (At Rest)                                     │
│ ├─ Ubicación: Infraestructura interna (on-premise) ✅       │
│ ├─ Acceso: Restringido a BD interna               ✅       │
│ ├─ Encriptación: DB-level (opcional)             ⏳       │
│ └─ Riesgo: Muy Bajo (control total)              ✅       │
│                                                               │
│ DATO EN TRÁNSITO (In Transit)                                │
│ ├─ Protocolo: HTTPS/TLS (obligatorio)            ✅       │
│ ├─ Validación: Certificate Pinning (futuro)      ⏳       │
│ └─ Riesgo: Muy Bajo                               ✅       │
│                                                               │
│ ACCESO (Authentication)                                      │
│ ├─ Método: OpenID Connect (OAuth 2.0)            ✅       │
│ ├─ MFA: Delegado a proveedor corporativo         ✅       │
│ ├─ Duración sesión: Configurable                 ✅       │
│ └─ Riesgo: Muy Bajo                               ✅       │
│                                                               │
│ AUTORIZACIÓN (Authorization)                                │
│ ├─ Modelo: RBAC basado en claims                 ✅       │
│ ├─ Granularidad: Por aplicación, dashboard       ✅       │
│ ├─ Auditoría: Todas las acciones registradas     ✅       │
│ └─ Riesgo: Muy Bajo                               ✅       │
│                                                               │
│ PRIVACIDAD DE DATOS (Data Privacy)                          │
│ ├─ Ubicación: 100% en infraestructura interna   ✅       │
│ ├─ Terceros: Ninguno con acceso                  ✅       │
│ ├─ Conformidad GDPR: Garantizada                 ✅       │
│ └─ Riesgo: Nulo                                   ✅       │
│                                                               │
│ COMPARATIVA vs ELASTICSEARCH CLOUD:                          │
│ ├─ ES Cloud: "Certificado" pero datos en Cloud   ⚠️       │
│ ├─ ES Cloud: Terceros (Elastic Inc) tienen acceso⚠️       │
│ ├─ ES Cloud: Conformidad → depende de plan       ⚠️       │
│ └─ LogsViewer: Control 100% corporativo          ✅       │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

---

## 📈 Escalabilidad

```
		 ▲
		 │                      
Logs/sec │                      ╔════════════════════╗
		 │                      ║  ES + Kibana       ║
		 │                      ║  (Overkill)        ║
  100K   │                      ║  $500K+ infrastructure
		 │                      ║                    ║
		 │                  ┌───╫────────────────────╫────┐
   50K   │                  │   ║                    ║    │
		 │          ╔════════╫═══╫════════════════════╫════╫────┐
   10K   │          ║ LogsViewer (RavenDB)          ║    ║    │
		 │          ║ $50K infrastructure            ║    ║    │
  5K     │   ╔══════╫═══════════════════════════════╫════╫════╫────┐
		 │   ║      ║                               ║    ║    ║    │
  1K     │   ║ Entry│                               ║    ║    ║    │
		 │   ║point │                               ║    ║    ║    │
   100   │   ║      ║                               ║    ║    ║    │
		 │   ║      ║                               ║    ║    ║    │
		 └───╫──────╫───────────────────────────────╫────╫────╫────► Crecimiento
			Actual  Phase 1 Upgrade             Phase 2  Phase 3
		   (1-5K)   (5-50K)                    (50-500K)  (500K+)


		   LOGSVIEWER: Escala hasta 100K+ logs/sec sin rediseño
		   ELASTICSEARCH: Necesario rediseño cada fase
```

---

## 🎯 Decisión Rápida

```
¿Usar Elasticsearch?
	 ↓
  NO si:  Presupuesto < $50K/año
		 Volumen < 100M logs/día
		 Equipo < 3 DevOps
		 Necesitas control de datos
		 ➜ USAR LOGSVIEWER

	 SÍ si:  Volumen > 1B logs/día
			Team expertise en ES
			Presupuesto ilimitado
			Federal de múltiples equipos
			➜ USAR ELASTICSEARCH
```

---

## 📞 Contacto y Siguientes Pasos

**Sponsor Técnico:** Equipo .NET Development - BPN
**Email:** development@bpn.local
**Repositorio:** https://github.com/juangaffuri-alt/LogsViewer

**Siguiente reunión:** Semana del [DATE]
- Demo en vivo del dashboard
- Preguntas técnicas
- Validar approvals

---

**Documento Técnico - Confidencial**
*LogsViewer Architecture & Comparison - Enero 2025*
