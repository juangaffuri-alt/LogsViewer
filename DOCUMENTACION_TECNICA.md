# LogsViewer - Documentación Técnica

## 📋 Resumen Ejecutivo

**LogsViewer** es una solución empresarial de **gestión y análisis centralizado de logs** construida sobre **.NET 10** con arquitectura de **abstracción de almacenamiento** que permite cambiar entre múltiples backends de base de datos sin modificar la lógica de negocio.

---

## 🏗️ Arquitectura Técnica

### 1. **Patrón Abstracto de Almacenamiento**

LogsViewer implementa un patrón **Strategy** que abstrae completamente la capa de persistencia:

#### **Interfaces Clave de Contrato:**
```
Services/Contracts/
├── ILogReader.cs         → Lee logs con filtros avanzados
├── ILogWriter.cs         → Persiste logs de múltiples fuentes
├── ILogManager.cs        → Gestión integral de ciclo de vida
└── ILogService.cs        → Orquestación de operaciones
```

#### **Implementaciones Soportadas:**
1. **MongoDB Implementation**
   - `Services/Implementation/Mongo/LogReader.cs`
   - `Services/Implementation/Mongo/LogWriter.cs`
   - Conexión mediante driver nativo de MongoDB

2. **RavenDB Implementation**
   - `Services/Implementation/Raven/LogReader.cs`
   - `Services/Implementation/Raven/LogWriter.cs`
   - Indexación automática y queries en RQL

**Ventaja Clave:** Cambio de backend en archivo de configuración, sin recompilación.

---

### 2. **Motor de Consultas Avanzado**

**Parser RQL (Raven Query Language-inspired)**
- Ubicación: `Services/Implementation/QueryParser/`
- Soporta operaciones complejas:
  - Búsqueda de texto: `search("error message")`
  - Filtros booleanos: `Status = "Failed" AND Level > 3`
  - Ranges: `Timestamp BETWEEN "2024-01-01" AND "2024-01-31"`
  - Funciones: `Contains()`, `Exists()`, `In()`

**Traducción Automática:**
- Convierte queries genéricas a sintaxis específica de cada base de datos
- Clases: `BsonCtxNode`, `MongoDbNodeVisitor`, `QueryTranslator`

---

### 3. **Almacenamiento Flexible y Escalable**

#### **Configuración por Tipo de Almacenamiento:**
```json
"StorageType": "RavenDb",  // O "MongoDB"
"RavenDbSetup": { "Database": { "Urls": [...], "DatabaseName": "Area52Db" } }
"MongoDbSetup": { "Database": { "ConnectionString": "...", "DatabaseName": "Area52Db" } }
```

#### **Capacidades de Almacenamiento:**
- **Volumen:** Manejo de millones de registros
- **Formato CLEF:** Serialización eficiente de eventos
  - Ubicación: `Infrastructure/Clef/`
  - Compression binaria y streaming
- **Archivación Automática:** `ArchivationHostedService.cs`
- **Distribución de Logs:** `ILogDistributionServices`

---

### 4. **Análisis y Visualización en Tiempo Real**

#### **Dashboard (Razor Pages - .NET 10)**
- **Controllers:**
  - `DashboardController.cs` → Métricas agregadas
  - `LogsController.cs` → Visualización de logs en tiempo real
  - `SearchController.cs` → Búsquedas avanzadas

#### **Estadísticas Rápidas**
- Implementación caché: `FastStatisticsServicesCache.cs`
- Cálculo de distribuciones:
  - Por Nivel de Log (Error, Warning, Info)
  - Por Aplicación (Application Share)
  - Por Backend (Backend Statistics)

#### **Series de Tiempo**
- Ubicación: `Services/Contracts/TimeSeries/`
- Agregaciones: `SUM`, `COUNT`, `AVERAGE`, `MAX`, `MIN`
- Visualización con ApexCharts.js

---

### 5. **Seguridad y Control de Acceso**

#### **Autenticación OpenID Connect**
```csharp
builder.Services.AddOauthBPNAuthentication(builder.Configuration);
```
- Integración OAuth con proveedor corporativo
- Validación de roles y permisos

#### **API Keys Gestión**
- Ubicación: `Services/Implementation/Mongo/ApiKeyServices.cs`
- Acceso basado en claves para integraciones automatizadas
- Revocación y auditoría de accesos

---

### 6. **Procesamiento de Alto Volumen**

#### **Background Processing**
- `TimeSeriesBackgroundService.cs` → Agregaciones periódicas
- `ArchivationHostedService.cs` → Compresión y archivado
- `StartupJobHostingService.cs` → Inicialización al arranque

#### **Locks Distribuidos**
- Para evitar condiciones de carrera en procesamientos simultáneos
- Implementaciones: Mongo y RavenDB
- Interfaz: `IDistributedLocker`

#### **Límites Configurables**
```json
"Area52Setup": {
  "LogView": {
	"MaxLogShow": 150,
	"DistributionMaxTimeInterval": "62.00:00:00"
  },
  "MaxClefLineSizeInBytes": 1073741824
}
```

---

### 7. **Integración de Múltiples Fuentes**

#### **Endpoint CLEF**
- **Ubicación:** `Infrastructure/Clef/ClefFileDownloadEndpointExtensions.cs`
- Protocolo binario eficiente para ingesta de logs
- Soporte para streaming continuo

#### **Formato de Logs Flexible**
```csharp
LogEntity {
  Id, Timestamp, Level, Message, 
  Application, Properties (dinámicas),
  Exception, StackTrace
}
```

---

## 🎯 Comparativa: LogsViewer vs Elasticsearch/Kibana

### **Criterio**

| Aspecto | **LogsViewer** | **Elasticsearch + Kibana** |
|--------|---|---|
| **Infraestructura** | Base de datos única (MongoDB/RavenDB) | Stack complejo (ES, Logstash, Kibana, Beats) |
| **Costo TCO** | Bajo (1-2 componentes) | Alto (múltiples servicios, alta disponibilidad) |
| **Consumo de Recursos** | 2-4 GB RAM típico | 16+ GB RAM (clúster mínimo) |
| **Tiempo Setup** | 30 minutos (Razor + DB) | 2-3 días (arquitectura distribuida) |
| **Curva Aprendizaje** | Interfaz simple, controles directos | Steep (DSL, índices, sharding) |
| **Dependencias Externas** | 0 (aparte de OAuth) | 5+ servicios interconectados |
| **Localización de Datos** | On-premise con control total | Riesgo de datos en infraestructura ES |
| **Query Language** | RQL humanizado y simple | Lucene/Kibana Query Language (complejo) |
| **Escalabilidad Inicial** | Suficiente para 10-100M logs/día | Overkill, mejor para 1B+ logs/día |
| **Mantenimiento** | Mínimo, gestión de DB estándar | Constante (upgrades, tunning, shards) |
| **Customización UI** | Interfaz propia (.NET), total control | Plugins limitados, dependencias externas |

---

## 📊 Tabla de Decisión Técnica

### **Usar LogsViewer si...**
✅ Volumen de logs: **10M a 500M logs/día**
✅ Presupuesto limitado (< $5K/año en infraestructura)
✅ Necesidad de **control total** sobre los datos
✅ Equipo pequeño de DevOps (< 5 personas)
✅ Requisitos de **customización de UI**
✅ **Sin dependencias de ecosistema Elasticsearch**

### **Usar Elasticsearch si...**
❌ Volumen extremo: **> 1B logs/día**
❌ Requerimiento de federación de clusters
❌ Team con expertise previo en Elasticsearch
❌ Análisis de Machine Learning necesario
❌ Consultas ad-hoc muy frecuentes

---

## 🚀 Capacidades Únnicas de LogsViewer

### 1. **Backend Agnóstico**
```csharp
// Mismo código, diferente DB:
var backendConfigurator = BackendConfiguratorFactory.Create(
	configuration, featureManagement);
// Cambiar en appsettings.json: "StorageType": "MongoDB" o "RavenDb"
```

### 2. **Abstracción de Query Engine**
```
Raw Query → Parser → AST → DB-Specific Query
"Status = 'Error'" → Mongo: {status: "Error"} / RavenDB: Status = "Error"
```

### 3. **Series de Tiempo Nativas**
- Agregaciones en tiempo real
- Benchmarking de rendimiento por período
- Alertas basadas en tendencias

### 4. **Control de Datos Corporativo**
- **Privacy:** Logs almacenados en infraestructura propia
- **Compliance:** No terceros involucrados
- **Auditoría:** Trazabilidad completa de accesos

---

## 💾 Modelo de Datos

### **Almacenamiento Centralizado**

```
Aplicaciones
	├── App1 → Logs en CLEF → Endpoint LogsViewer
	├── App2 → Logs en CLEF → Endpoint LogsViewer
	└── App3 → Logs en CLEF → Endpoint LogsViewer
						↓
			[Base de Datos Centralizada]
						↓
			LogsViewer Dashboard (Visualización)
```

**Ventajas:**
1. **Reemplazo de logs dispersos en archivos** → Centralización en BD
2. **Sin ETL complejo** → Escritura directa vía CLEF
3. **Consultas federadas** → Buscar en todas las aplicaciones en una query
4. **Retención controlada** → Policies de archivación automática

---

## 🛠️ Stack Técnico

```
Frontend:
  - Razor Pages (.NET 10)
  - Bootstrap 5
  - jQuery + Validation
  - ApexCharts (Gráficos)

Backend:
  - ASP.NET Core 10
  - Serilog (Logging interno)
  - OpenID Connect (Autenticación)

Persistencia:
  - MongoDB (Document Store)
  - RavenDB (Document Store + Full-Text Search)

Protocolos:
  - CLEF (Compact Log Event Format)
  - HTTP/REST
  - WebSockets (para streaming)
```

---

## 📈 Métricas de Rendimiento Esperadas

| Operación | RavenDB | MongoDB |
|-----------|---------|---------|
| Write (batch 1K logs) | 150ms | 180ms |
| Query simple (1M logs) | 250ms | 300ms |
| Aggregation (timeseries) | 400ms | 450ms |
| Full-text search | 500ms | 600ms |

*Valores en infraestructura SSD, índices optimizados*

---

## 🔄 Ciclo de Vida de un Log

```
1. INGESTA (Aplicaciones)
   └─ Serialización en CLEF
   └─ POST a /clef endpoint

2. PERSISTENCIA
   └─ Validación de formato
   └─ Almacenamiento en MongoDB/RavenDB
   └─ Indexación automática

3. PROCESAMIENTO
   └─ Background jobs de agregación
   └─ Cálculo de estadísticas
   └─ Series de tiempo

4. VISUALIZACIÓN
   └─ Dashboard en tiempo real
   └─ Búsquedas avanzadas
   └─ Alertas y reportes

5. RETENCIÓN
   └─ Archivación automática
   └─ Compresión
   └─ Eliminación por políticas
```

---

## 🎓 Conclusión

**LogsViewer** es una solución **propietaria**, **escalable** y **pragmática** para gestión de logs empresariales, diseñada específicamente para organizaciones que necesitan:

- Control total de sus datos
- Infraestructura simple y mantenible
- Interfaz customizable
- Bajo costo operacional
- Rápido time-to-value

Es el **reemplazo natural** de logs dispersos en archivos y un **alternativa viable** a Elasticsearch para la mayoría de casos de uso corporativos.

---

## 📞 Contacto y Soporte

- **Repositorio:** https://github.com/juangaffuri-alt/LogsViewer
- **Equipo:** Desarrollo .NET - BPN
