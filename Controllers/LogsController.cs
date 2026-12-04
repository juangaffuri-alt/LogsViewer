using LogsViewer.Models;
using LogsViewer.Models.Filters;
using LogsViewer.Services;
using LogsViewer.Services.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Serilog;
using System.Text;

namespace LogsViewer.Controllers;

[Authorize(Roles = "Desarrollo")]
public class LogsController : Controller
{
    private readonly ILogService _logService;
    private readonly LogFilterPreferencesService _filterService;
    private readonly ILogger<LogsController> _logger;

    public LogsController(
        ILogService logService,
        LogFilterPreferencesService filterService,
        ILogger<LogsController> logger)
    {
        _logService = logService;
        _filterService = filterService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        [FromQuery] string? query = null,
        [FromQuery] string? application = null)
    {
        // 👇 timeRange y levels YA NO vienen del querystring: vienen de la cookie
        var prefs = _filterService.Get();

        // Si viene application en querystring, usa esa (permite cambio de app vía URL)
        // Si no, usa la de las preferencias guardadas
        var selectedApp = !string.IsNullOrEmpty(application) ? application : prefs.Application;

        var model = new LogsPageViewModel
        {
            CurrentPage = page < 1 ? 1 : page,
            PageSize = pageSize <= 0 ? 50 : pageSize,
            SearchQuery = query,
            TimeRange = prefs.TimeRange,          // ya es TimeRange
            SelectedLevels = prefs.Levels.ToList(), // HashSet → List
            Application = selectedApp,
            AvailableApplications = await _logService.GetDistinctApplicationsAsync()
        };

        try
        {
            var criteria = BuildCriteria(model);
            // El LogService ya trae las propiedades serializadas en PropertiesJson.
            model.Logs = await _logService.AdvancedSearchAsync(criteria);
            model.TotalCount = await _logService.AdvancedSearchCountAsync(criteria);

            return View(model);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error loading logs");
            return View(model);
        }
    }

    [HttpGet("api/logs/search")]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> SearchLogs(
        [FromQuery] string? query = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        [FromQuery] string? application = null)
    {
        try
        {
            var prefs = _filterService.Get();

            // Usar la aplicación pasada en querystring, o la de preferencias
            var selectedApp = !string.IsNullOrEmpty(application) ? application : prefs.Application;

            var tempModel = new LogsPageViewModel
            {
                CurrentPage = page,
                PageSize = pageSize,
                SearchQuery = query,
                TimeRange = prefs.TimeRange,
                SelectedLevels = prefs.Levels.ToList(),
                Application = selectedApp
            };
            var criteria = BuildCriteria(tempModel);

            var logs = await _logService.AdvancedSearchAsync(criteria);
            var totalCount = await _logService.AdvancedSearchCountAsync(criteria);

            return Json(new
            {
                success = true,
                logs,
                totalCount,
                totalPages = (totalCount + pageSize - 1) / pageSize,
                currentPage = page,
                application = selectedApp
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error searching logs");
            return Json(new { success = false, error = ex.Message });
        }
    }

    /// <summary>
    /// API: Obtener logs recientes
    /// </summary>
    [HttpGet("api/logs/recent")]
    public async Task<IActionResult> RecentLogs([FromQuery] int count = 10, [FromQuery] string? application = null)
    {
        try
        {
            var prefs = _filterService.Get();

            // Usar aplicación pasada o la de preferencias
            var selectedApp = !string.IsNullOrEmpty(application) ? application : prefs.Application;

            var criteria = new AdvancedSearchCriteria
            {
                Application = selectedApp,
                Levels = prefs.Levels.ToList(),
                StartDate = prefs.TimeRange.ToStartDate(),
                EndDate = DateTime.UtcNow
            };

            var logs = await _logService.GetRecentLogsAsync(count, criteria);
            return Json(new { success = true, logs });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting recent logs");
            return Json(new { success = false, error = ex.Message });
        }
    }

    /// <summary>
    /// API: Obtener estadísticas de logs
    /// </summary>
    [HttpGet("api/logs/stats")]
    public async Task<IActionResult> GetStats([FromQuery] string? application = null)
    {
        try
        {
            var prefs = _filterService.Get();

            // Usar aplicación pasada o la de preferencias
            var selectedApp = !string.IsNullOrEmpty(application) ? application : prefs.Application;

            var criteria = new AdvancedSearchCriteria
            {
                Application = selectedApp,
                Levels = prefs.Levels.ToList(),
                StartDate = prefs.TimeRange.ToStartDate(),
                EndDate = DateTime.UtcNow
            };

            var stats = await _logService.GetStatisticsAsync(criteria);
            return Json(new { success = true, stats });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting stats");
            return Json(new { success = false, error = ex.Message });
        }
    }

    /// <summary>
    /// API: Exportar logs en CSV
    /// </summary>
    [HttpPost("api/logs/export")]
    public async Task<IActionResult> ExportLogs([FromBody] ExportLogsRequest request)
    {
        try
        {
            var model = new LogsPageViewModel
            {
                CurrentPage = 1,
                PageSize = 10000, // Limitar exportación
                SearchQuery = request.Query,
                TimeRange = request.TimeRange,
                SelectedLevels = request.Levels?.Select(l => Enum.Parse<Models.Filters.LogLevel>(l, true)).ToList() ?? new()
            };
            var criteria = BuildCriteria(model);

            var logs = await _logService.AdvancedSearchAsync(criteria);

            var csv = GenerateCsv(logs);
            var bytes = Encoding.UTF8.GetBytes(csv);

            return File(bytes, "text/csv", $"logs-export-{DateTime.Now:yyyyMMdd-HHmmss}.csv");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error exporting logs");
            return BadRequest(new { error = ex.Message });
        }
    }

    private AdvancedSearchCriteria BuildCriteria(LogsPageViewModel model)
    {
        return new AdvancedSearchCriteria
        {
            Application = model.Application,
            Query = model.SearchQuery?.Trim().Trim('"').Trim(),
            Levels = model.SelectedLevels,
            StartDate = model.TimeRange.ToStartDate(),
            EndDate = null,
            Page = model.CurrentPage,
            PageSize = model.PageSize
        };
    }

    private static DateTime? GetStartDateFromTimeRange(string timeRange) => timeRange switch
    {
        "15m" => DateTime.UtcNow.AddMinutes(-15),
        "1h" => DateTime.UtcNow.AddHours(-1),
        "24h" => DateTime.UtcNow.AddHours(-24),
        "7d" => DateTime.UtcNow.AddDays(-7),
        "30d" => DateTime.UtcNow.AddDays(-30),
        _ => null // "custom" u otros valores no reconocidos: sin límite inferior
    };

    private static string GenerateCsv(List<LogViewModel> logs)
    {
        var sb = new StringBuilder();
        sb.AppendLine("timestamp,level,source,message");

        foreach (var log in logs)
        {
            sb.AppendLine(string.Join(",",
                EscapeCsvField(log.Timestamp.ToString("yyyy-MM-dd HH:mm:ss.fff")),
                EscapeCsvField(log.Level.ToString()),
                EscapeCsvField(log.Source),
                EscapeCsvField(log.Message)));
        }

        return sb.ToString();
    }

    private static string EscapeCsvField(string? field)
    {
        field ??= string.Empty;
        if (field.Contains(',') || field.Contains('"') || field.Contains('\n'))
        {
            return "\"" + field.Replace("\"", "\"\"") + "\"";
        }

        return field;
    }
}

public class ExportLogsRequest
{
    public string? Query { get; set; }
    public string[]? Levels { get; set; }
    public TimeRange TimeRange { get; set; } = TimeRange.All;
}