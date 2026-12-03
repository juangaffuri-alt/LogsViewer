from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

NAVY   = RGBColor(0x1F, 0x38, 0x64)
BLUE   = RGBColor(0x2E, 0x75, 0xB6)
GREEN  = RGBColor(0x70, 0xAD, 0x47)
RED    = RGBColor(0xC0, 0x00, 0x00)
GRAY   = RGBColor(0x59, 0x59, 0x59)

doc = Document()

# Base style
st = doc.styles["Normal"]
st.font.name = "Calibri"; st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")

for hname, sz, col in [("Heading 1", 16, NAVY), ("Heading 2", 13, BLUE)]:
    hs = doc.styles[hname]
    hs.font.name = "Calibri"; hs.font.size = Pt(sz); hs.font.color.rgb = col
    hs.font.bold = True

def para(text, bold=False, size=11, color=None, align=None, space_after=6):
    p = doc.add_paragraph()
    r = p.add_run(text); r.bold = bold; r.font.size = Pt(size)
    if color: r.font.color.rgb = color
    if align is not None: p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    return p

def bullets(items):
    for it in items:
        p = doc.add_paragraph(style="List Bullet")
        if isinstance(it, tuple):  # (bold-part, rest)
            r = p.add_run(it[0]); r.bold = True
            p.add_run(it[1])
        else:
            p.add_run(it)
        p.paragraph_format.space_after = Pt(3)

def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd"); shd.set(qn("w:val"), "clear")
    shd.set(qn("w:fill"), hexcolor); tcPr.append(shd)

def table(headers, rows, widths=None, header_fill="1F3864"):
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Table Grid"; t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]; c.text = ""
        r = c.paragraphs[0].add_run(h); r.bold = True
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF); r.font.size = Pt(10)
        shade(c, header_fill)
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            c = t.rows[ri + 1].cells[ci]; c.text = ""
            r = c.paragraphs[0].add_run(str(val)); r.font.size = Pt(10)
            if ri % 2 == 1: shade(c, "EDF2F8")
    if widths:
        for ci, w in enumerate(widths):
            for row in t.rows: row.cells[ci].width = Inches(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t

def img(path, width=6.3, caption=None):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(path, width=Inches(width))
    if caption:
        c = doc.add_paragraph(); c.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = c.add_run(caption); r.italic = True; r.font.size = Pt(9); r.font.color.rgb = GRAY

# ================= PORTADA =================
for _ in range(5): doc.add_paragraph()
para("LogView", bold=True, size=40, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para("Visibilidad centralizada de logs para reducir MTTR y costos operativos",
     size=15, color=BLUE, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=20)
para("Propuesta para la Gerencia de Sistemas", size=12, color=GRAY, align=WD_ALIGN_PARAGRAPH.CENTER)
para("Diciembre 2026", size=11, color=GRAY, align=WD_ALIGN_PARAGRAPH.CENTER)
doc.add_page_break()

# ================= 1. RESUMEN EJECUTIVO =================
doc.add_heading("1. Resumen ejecutivo", level=1)
para("Cuando un monitoreo nos alerta de un error en producción, el reloj empieza a correr: hoy, "
     "el equipo debe conectarse por SSH a uno o más servidores, buscar en archivos dispersos y "
     "correlacionar manualmente lo que ocurrió en la aplicación, el servidor y la base de datos. "
     "Ese proceso toma entre 30 y 60 minutos por incidente.")
para("LogView resuelve ese problema eliminando la dispersión: todas las aplicaciones .NET del "
     "compañío escriben sus logs estructurados en un único almacén central, y cualquier miembro "
     "del equipo —desarrolladores, QA o soporte— los consulta desde el navegador en segundos, "
     "con filtros por nivel, aplicación, texto, rango temporal y propiedades de contexto.", bold=False)
table(
    ["Indicador", "Hoy (logs dispersos)", "Con LogView", "Mejora"],
    [
        ["Tiempo medio de resolución (MTTR)", "45–90 min", "5–15 min", "≈ 70%"],
        ["Acceso a logs de producción", "Solo devs con SSH", "Todo el equipo vía web", "Democratización"],
        ["Costo anual de plataforma", "$0 (pero horas perdidas)", "$0 licencias + mantenimiento", "Sin vendor lock-in"],
        ["Correlación multi-servidor", "Manual, archivo por archivo", "Una sola consulta filtrada", "Inmediata"],
    ],
    widths=[1.9, 1.7, 1.7, 1.2],
)

# ================= 2. EL PROBLEMA =================
doc.add_heading("2. El problema: logs desparramados en X servidores", level=1)
para("Las alertas llegan cuando algo ya está mal. Cada minuto adicional hasta entender el fallo "
     "es impacto directo para el negocio: clientes afectados, SLA incumplidos y horas de equipo "
     "senior bloqueadas. Con los logs distribuidos por servidor:", space_after=4)
bullets([
    ("Búsqueda lenta y artesanal: ", "SSH + grep sobre archivos rotados, distintos formatos y rutas en cada máquina."),
    ("Imposibilidad de correlación: ", "una transacción que toca 3 servicios deja rastros en 3 servidores distintos; armar la línea de tiempo es manual."),
    ("Cuello de botella de acceso: ", "solo un grupo reducido puede leer producción; QA y soporte escalan siempre a desarrollo."),
    ("Riesgo de pérdida de evidencia: ", "la rotación de archivos borra logs justo cuando alguien por fin llega a mirarlos."),
    ("Costo oculto recurrente: ", "horas-hombre de perfiles senior consumidas en tareas de búsqueda, no de solución."),
])
img("/workspace/docs/img/tti.png", caption="Figura 1 — Horas-hombre por evento operativo típico, antes y después de centralizar.")

# ================= 3. LA SOLUCIÓN =================
doc.add_heading("3. La solución: LogView", level=1)
para("Aplicación web propia (.NET) construida sobre la infraestructura que la compañía ya posee. "
     "Las aplicaciones publican sus logs estructurados (nivel, mensaje, excepción, application, "
     "machine, propiedades de contexto como userId, correlationId, requestId) y LogView ofrece:")
bullets([
    "Dashboard en tiempo real: distribución por nivel, series temporales de errores y top de fallos.",
    "Búsqueda avanzada instantánea: por texto, nivel, aplicación, máquina y rango de fechas, con paginación server-side.",
    "Contexto completo de cada log: propiedades JSON con resaltado de sintaxis y stack traces legibles.",
    "API expuesta: integración futura con alertas, chats o tableros sin tocar la base de datos.",
    "Unificación de fuentes: soporta tanto escritura propia como ingesta de Serilog/logfmt existente.",
])
img("/workspace/docs/img/mttr.png", caption="Figura 2 — Reducción estimada del MTTR por fase del incidente.")

# ================= 4. VS ELASTIC =================
doc.add_heading("4. Comparativa frente a Elasticsearch y otras herramientas", level=1)
para("Evaluamos las alternativas del mercado. Ninguna supera a LogView en relación valor/costo "
     "para nuestro tamaño y stack:")
table(
    ["Criterio", "LogView (propio)", "Elasticsearch self-hosted", "Datadog / SaaS", "Splunk"],
    [
        ["Licencias / suscripción", "$0", "$0 pero cluster dedicado", "$30–60K/año", "$50K+/año"],
        ["Infraestructura extra", "Ninguna (aprovecha lo actual)", "3+ nodos, JVM, tuning", "N/A (envía datos afuera)", "Indexers propios"],
        ["Tiempo hasta producción", "Días (ya desarrollado)", "Semanas–meses", "Días", "Semanas"],
        ["Curva de aprendizaje", "Nula: interfaz web simple", "Alta: KQL, mapeos, shards", "Media", "Alta: SPL"],
        ["Datos fuera de la empresa", "No (100% on-premise)", "No", "Sí (compliance a revisar)", "Sí"],
        ["Personalización", "Total (código propio)", "Limitada a plugins", "Nula", "Nula"],
        ["Costo operación/anual est.", "≈ $0.5K", "≈ $18K (servers + DBA)", "≈ $32K", "≈ $40K"],
    ],
    widths=[1.5, 1.35, 1.5, 1.25, 0.9],
)
img("/workspace/docs/img/costos.png", caption="Figura 3 — Costo total anual aproximado por alternativa (estimación conservadora).")
para("Puntos clave de la comparación:", bold=True, space_after=4)
bullets([
    ("Elasticsearch es una herramienta genérica de búsqueda: ", "requiere dimensionar shards, gestionar ciclos de vida de índices (ILM), monitorear el cluster y mantener conocimientos especializados. Para consultar logs de N aplicaciones .NET, es usar un avión para cruzar la calle."),
    ("Los SaaS (Datadog, Splunk Cloud, New Relic) cobran por volumen ingerido: ", "cada debug en producción aumenta la factura, un incentivo perverso a logging escaso justamente cuando más se necesita."),
    ("LogView elimina el dato externo: ", "la información sensible nunca sale de nuestros servidores —ventaja de compliance directa frente a cualquier SaaS."),
])
img("/workspace/docs/img/adopcion.png", caption="Figura 4 — Curva de adopción del equipo: interfaz conocida vs. lenguaje de consulta nuevo.")

# ================= 5. NOSQL =================
doc.add_heading("5. Justificación técnica: ¿por qué una base de datos NoSQL y no SQL Server?", level=1)
para("Es la pregunta natural, y la respuesta es que los logs no son datos relacionales: forzarlos "
     "a un esquema de tablas normalizadas pelea contra la naturaleza del problema.")
bullets([
    ("Estructura variable por diseño: ", "cada log lleva propiedades distintas según dónde se generó (userId en unos, orderId en otros, correlationId en todos). En SQL eso obliga a columnas fijas + una tabla EAV (entity-attribute-value) con joins costosos, o a un campo VARCHAR(MAX) indexable solo con full-text. En RavenDB, el documento guarda sus propiedades tal cual: schemaless por naturaleza."),
    ("Volumen append-only, escrituras masivas: ", "los logs solo se insertan; nunca se actualizan ni se hacen transacciones entre logs. SQL Server paga el costo de locking, transaction log y FKs en cada inserción —justo lo que satura un servidor bajo tormenta de errores. La BD documental acepta miles de escrituras/segundo sin penalizar lecturas concurrentes."),
    ("Consultas analíticas sin castigar la operación: ", "agregaciones tipo “errores por hora por aplicación” se sirven con índices map/reduce precomputados de RavenDB; en SQL requieren GROUP BY sobre tablas de millones de filas o la construcción de cubos/índices paralelos que hay que mantener."),
    ("Retención y borrado por lotes: ", "expirar logs de más de 30 días es trivial con periodic runners documentales; en SQL, DELETE masivos fragmentan índices, inflan el log de transacciones y pueden bloquear la tabla entera."),
    ("Escalado de lectura horizontal: ", "RavenDB permite réplicas de lectura para descargar el nodo primario; escalar SQL Server para lectura implica Always On con licenciamiento y operación adicionales."),
    ("Ya forma parte de nuestro stack: ", "la compañía opera RavenDB en producción. Introducir un motor nuevo (más aún uno relacional dedicado solo a logs) suma superficie de administración, backups y alta disponibilidad que hoy no tenemos que pagar."),
])
para("Importante — la arquitectura no depende del motor: ", bold=True, space_after=4)
para("El acceso a datos está aislado detrás de una interfaz (ILogStore) con implementaciones "
     "intercambiables: hoy RavenDB, y mañana MongoDB o incluso SQL Server sin tocar una línea de "
     "la aplicación web ni de las vistas. Cambiar de base de datos es reemplazar un adaptador y "
     "reconfigurar la conexión, no reescribir el producto. Esto mitiga de raíz el riesgo de "
     "quedarnos “casados” con una tecnología.")
table(
    ["Requisito de los logs", "SQL Server", "RavenDB (usado)"],
    [
        ["Propiedades variables por evento", "EAV o JSON en VARCHAR + full-text", "Documento nativo"],
        ["Escrituras altas sin locks", "Costoso (transaction log, locking)", "Diseñado para ello"],
        ["Agregaciones por hora/nivel/app", "GROUP BY pesado o índices dedicados", "Map/Reduce precomputado"],
        ["Expiración masiva de datos", "DELETE fragmenta y bloquea", "Periódicos por documentos/lotes"],
        ["Curva operativa extra", "Ninguna si ya existe", "Ninguna: ya está en producción"],
        ["Cambio de motor futuro", "—", "Intercambiable vía ILogStore"],
    ],
    widths=[2.2, 2.1, 2.1],
)

# ================= 6. IMPACTO =================
doc.add_heading("6. Impacto esperado en el negocio", level=1)
bullets([
    ("MTTR reducido ≈ 70%: ", "de 45–90 minutos a 5–15 por incidente crítico; menos exposición al cliente y menos riesgo de incumplimiento de SLA."),
    ("Liberación de talento senior: ", "búsqueda de logs deja de ser exclusiva de quienes tienen SSH; QA y Nivel 2 se autoatienden."),
    ("Decisiones basadas en datos: ", "series temporales y top de errores permiten priorizar deuda técnica con evidencia, no con percepciones."),
    ("Prevención: ", "picos de warning visibles en el dashboard permiten actuar antes de que se conviertan en caídas."),
    ("Costo marginal cero: ", "no se agregan licencias, nubes ni servidores nuevos; corre sobre infraestructura ya amortizada."),
])

# ================= 7. ROI =================
doc.add_heading("7. Retorno de la inversión (estimación conservadora)", level=1)
table(
    ["Concepto", "Base de cálculo", "USD/año"],
    [
        ["Horas senior recuperadas", "2 incidentes/semana × 40 min ahorrados × 45 sem × $60/h", "≈ $36,000"],
        ["Cost avoided SaaS equivalente", "Plan Datadog/Splunk para nuestro volumen", "≈ $30,000"],
        ["Costo LogView", "Mantenimiento interno + infraestructura existente", "(≈ $500)"],
        ["Beneficio neto estimado", "", "≈ $65,000/año"],
    ],
    widths=[1.9, 3.0, 1.1],
)
para("Payback: inmediato — el desarrollo ya fue realizado sobre la pila tecnológica actual; "
     "la inversión restante es operacional (despliegue y campaña de adopción interna).", bold=True)

# ================= 8. RIESGOS =================
doc.add_heading("8. Riesgos y mitigación", level=1)
table(
    ["Riesgo percibido", "Mitigación"],
    [
        ["“Solución casera” sin soporte", "Stack estándar del equipo (.NET); el mismo equipo la mantiene; código fuente disponible, sin dependencia de proveedor."],
        ["Volumen de logs descontrolado", "Política de retención configurable + periódicos automáticos; métricas de ingestión en el propio dashboard."],
        ["Dependencia de un motor de BD", "Capa ILogStore intercambiable: migración a otro motor no requiere reescribir la aplicación."],
        ["Crecimiento muy superior al previsto", "Si en el futuro el volumen excede lo razonable para self-hosted, la data ya está estructurada y centralizada: migrar a Elastic/SaaS sería exportar, no reconstruir."],
    ],
    widths=[2.3, 4.1],
)

# ================= 9. CIERRE =================
doc.add_heading("9. Conclusión", level=1)
para("LogView transforma los logs de un pasivo disperso en un activo centralizado. Resuelve el "
     "dolor diario de las alertas —poder leer al instante qué falló, dónde y por qué— sin sumar "
     "un solo dólar de licenciamiento, aprovechando la infraestructura y las competencias que la "
     "compañía ya tiene. Es la opción de menor riesgo, menor costo y mayor velocidad de adopción; "
     "y deja el camino abierto a soluciones de mercado en el futuro si el día de mañana el volumen "
     "las justificara.")
para("Solicitamos: aprobación para despliegue en producción y campaña de adopción interna "
     "(2 semanas) dirigida a desarrollo, QA y soporte.", bold=True, color=NAVY)

doc.save("/workspace/LogView_Propuesta_Gerencia.docx")
print("DOCX OK")
