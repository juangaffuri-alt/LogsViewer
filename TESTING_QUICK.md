# 🎯 INSTRUCCIONES DE PRUEBA RÁPIDA

Sigue estos pasos **exactamente en orden** para verificar que todo funciona.

---

## PASO 1: Compilar y Ejecutar

```bash
# Abre PowerShell
cd C:\DESADEV\LogsViewer

# Compila
dotnet build

# Ejecuta
dotnet run
```

Espera a ver algo como:
```
info: Microsoft.AspNetCore.Hosting.Diagnostics[1]
	  Request starting HTTP/1.1 POST https://localhost:7xxx/...
[LogMonitoring] Iniciando servicio de monitoreo de logs...
```

---

## PASO 2: Abrir Navegador (2 Pestañas)

**Pestaña 1:** `https://localhost:5000/dashboard`
**Pestaña 2:** `https://localhost:5000/logs`

---

## PASO 3: Abrir Developer Console

En AMBAS pestañas:
- Presiona **F12**
- Ve a **Console**
- Deberías ver (en verde):

```
[SignalR✓] Inicializando conexiones...
[SignalR✓] LogsHub conectado exitosamente
[SignalR✓] DashboardHub conectado exitosamente
[SignalR✓] Suscrito a LogsHub - Aplicación: todas
[SignalR✓] Suscrito a DashboardHub - Aplicación: todas
```

✅ Si ves esto, SignalR está conectado. Continúa.

❌ Si NO ves esto, revisa:
1. ¿Está el servidor ejecutándose?
2. ¿Puerto correcto? (5000 o 5001)
3. ¿Abriste https?

---

## PASO 4: Generar un Log de Prueba

### OPCIÓN A: PowerShell (Recomendado)

Abre otra ventana de PowerShell:

```powershell
# Crear un log manualmente en BD

# Si usas MongoDB, pega esto:
# (Ajusta la conexión según tu setup)

# O simplemente, ve a tu aplicación real (si tiene Serilog)
# y genera un evento:
Write-Host "Genera un evento de error en tu app Serilog"
Write-Host "Por ejemplo, en tu app:"
Write-Host "  logger.Error('Test error message')"
Write-Host ""
Write-Host "Luego observa el navegador..."
```

### OPCIÓN B: Desde tu Aplicación

Si tienes una app que loguea con Serilog:
```csharp
using Serilog;

// En tu app
Log.Error("Test error from my app - {Time}", DateTime.Now);
```

### OPCIÓN C: Directamente en BD (si tienes acceso)

Inserta un documento en la colección de logs de MongoDB o RavenDB.

---

## PASO 5: Observar la Magia ✨

**En la consola del navegador (F12) deberías ver (en < 1 segundo):**

```
[SignalR✓] Nuevos logs recibidos: 1
[LogsViewer] Logs refrescados: 1
```

**En la pestaña de Logs:**
- ✅ Aparece el nuevo log en la tabla
- ✅ El contador de logs aumenta
- ✅ La página NO se recargó

**En la pestaña de Dashboard:**
- ✅ Los KPIs se actualizan
- ✅ El timeline se refresca
- ✅ La página NO se recargó

---

## ✅ Si TODO funciona

```
🎉 ¡ÉXITO!
   El sistema de auto-refresh está funcionando correctamente.

   • Logs se actualizan sin recargar
   • Dashboard se actualiza en tiempo real
   • Filtros se mantienen
   • Página actual se mantiene
```

---

## ❌ Si NO funciona (Troubleshooting)

### Error 1: Console muestra "LogsHub no está conectado"

**Causa:** Los hubs no están registrados

**Solución:**
```csharp
// Verifica Program.cs tenga:
builder.Services.AddSignalR();
app.MapHub<LogsHub>("/hubs/logs");
app.MapHub<DashboardHub>("/hubs/dashboard");
```

---

### Error 2: Console muestra conexión OK pero no se actualiza

**Causa:** LogMonitoringHostedService no está detectando cambios

**Solución:**
```csharp
// Verifica Program.cs tenga:
builder.Services.AddHostedService<LogMonitoringHostedService>();
```

Reinicia el servidor (`Ctrl+C`, luego `dotnet run`)

---

### Error 3: Console muestra errores de WebSocket

**Causa:** WebSocket está bloqueado (firewall, proxy)

**Solución:**
SignalR usa fallback automático a HTTP Long-Polling. Debería funcionar igual, solo más lento.

Verifica en F12 → Network → Busca conexiones a `/hubs/logs`

---

### Error 4: "Cannot find type or namespace 'ILogNotificationService'"

**Causa:** Falta include en LogMonitoringHostedService.cs

**Solución:**
```csharp
// Verificar que el archivo tenga:
using LogsViewer.Services.Implementation;
```

---

## 🔄 Prueba Avanzada: Cambiar de Aplicación

1. En Logs, abre el dropdown **"Aplicación"** en el sidebar
2. Selecciona otra aplicación (si existe)
3. En Console deberías ver:
   ```
   [SignalR✓] Desuscrito de LogsHub - Aplicación: todas
   [SignalR✓] Suscrito a LogsHub - Aplicación: OtraApp
   ```
4. Genera un log para esa aplicación
5. Verifica que se actualice correctamente

---

## 📊 Prueba de Stress: Generar Muchos Logs

```powershell
# PowerShell: Generar 10 logs en 10 segundos

$counter = 1
while ($counter -le 10) {
	Write-Host "Log $counter at $(Get-Date -Format 'HH:mm:ss')"

	# Aquí va la lógica para escribir el log
	# (Log.Information(), Insert a BD, etc.)

	$counter++
	Start-Sleep -Seconds 1
}
```

Observa en Console:
```
[SignalR✓] Nuevos logs recibidos: 1
[SignalR✓] Nuevos logs recibidos: 1
[SignalR✓] Nuevos logs recibidos: 1
...
```

Los logs deberían aparecer automáticamente en la tabla.

---

## 📞 Si Todavía No Funciona

1. **Lee:** `TESTING_AUTO_REFRESH.md` (más detalles)
2. **Lee:** `ARCHITECTURE_DIAGRAM.md` (entiende el flujo)
3. **Revisa logs del servidor:** En la ventana de PowerShell donde ejecutas `dotnet run`
4. **Revisa logs del navegador:** F12 → Console → Busca mensajes [SignalR]
5. **Revisa Network:** F12 → Network → Busca `/hubs/logs` (tipo WebSocket)

---

## 🎯 Checklist Final

- [ ] Servidor ejecutándose (`dotnet run`)
- [ ] Dashboard abierto en navegador
- [ ] Logs abierto en navegador
- [ ] F12 Console muestra [SignalR✓] conectado
- [ ] Generas un log (desde app, BD, PowerShell, etc.)
- [ ] Console muestra "[SignalR✓] Nuevos logs recibidos"
- [ ] Tabla de logs se actualiza sin recargar
- [ ] Dashboard se actualiza sin recargar
- [ ] ¡FUNCIONA! 🎉

---

## 🚀 ¡LISTO!

Si llegaste aquí y todo funciona, **¡felicidades!** 🎉

El sistema de auto-refresh en tiempo real está 100% operativo.

---

**¿Preguntas o problemas?** Consulta los archivos de documentación adjuntos.
