import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

NAVY   = "#1f3864"
BLUE   = "#2e75b6"
ORANGE = "#ed7d31"
GREEN  = "#70ad47"
GRAY   = "#a6a6a6"
RED    = "#c00000"

plt.rcParams.update({"font.size": 11, "axes.edgecolor": "#cccccc",
                     "axes.spines.top": False, "axes.spines.right": False})

# ---------- 1. MTTR: dispersos vs LogView ----------
fig, ax = plt.subplots(figsize=(7, 3.8))
tasks = ["Búsqueda de error\nen servidor", "Correlación\napp-servidor-BD", "Diagnóstico\nde causa raíz", "Verificación\nde corrección"]
before = [45, 30, 60, 20]   # minutos típico con logs dispersos
after  = [2, 3, 8, 5]       # minutos con LogView
y = np.arange(len(tasks))
h = 0.38
ax.barh(y + h/2, before, h, color=RED,   alpha=0.85, label="Logs dispersos en X servidores (antes)")
ax.barh(y - h/2, after,  h, color=GREEN, alpha=0.9,  label="LogView centralizado (después)")
for yy, v in zip(y + h/2, before):
    ax.text(v + 1, yy, f"{v} min", va="center", fontsize=9)
for yy, v in zip(y - h/2, after):
    ax.text(v + 1, yy, f"{v} min", va="center", fontsize=9)
ax.set_yticks(y); ax.set_yticklabels(tasks, fontsize=9)
ax.invert_yaxis()
ax.set_xlabel("Tiempo promedio por incidente (minutos)")
ax.set_title("Reducción del MTTR por fase del incidente", fontweight="bold", color=NAVY)
ax.legend(loc="lower right", frameon=False, fontsize=9)
ax.set_xlim(0, 72)
plt.tight_layout(); plt.savefig("/workspace/docs/img/mttr.png", dpi=150); plt.close()

# ---------- 2. Costo anual comparado ----------
fig, ax = plt.subplots(figsize=(7, 3.8))
opciones = ["LogView\n(sobre infraestructura actual)", "Elasticsearch\nself-hosted", "Datadog\n(SaaS)", "Splunk\nCloud"]
costos = [0.5, 18, 32, 40]  # miles USD/año estimados (logview = solo mantenimiento)
colores = [GREEN, ORANGE, RED, NAVY]
bars = ax.bar(opciones, costos, color=colores, width=0.55)
for b, v in zip(bars, costos):
    label = f"${v}K" if v > 0 else "$0.5K"
    ax.text(b.get_x() + b.get_width()/2, v + 0.8, label, ha="center", fontweight="bold")
ax.set_ylabel("Costo anual estimado (miles USD)")
ax.set_title("Costo total anual aproximado por plataforma", fontweight="bold", color=NAVY)
ax.set_ylim(0, 46)
ax.tick_params(axis="x", labelsize=9)
plt.tight_layout(); plt.savefig("/workspace/docs/img/costos.png", dpi=150); plt.close()

# ---------- 3. Curva de acumulación de conocimiento ----------
fig, ax = plt.subplots(figsize=(7, 3.6))
dias = np.arange(0, 31)
logview = 100 * (1 - np.exp(-dias / 2))     # productivo en <1 semana
elastic = 100 * (1 - np.exp(-(dias - 10) / 12)); elastic[elastic < 0] = 0
ax.plot(dias, logview, color=GREEN, lw=2.5, label="LogView (interfaz conocida, .NET)")
ax.plot(dias, elastic, color=ORANGE, lw=2.5, label="Elasticsearch (KQL, mapeos, pipeline)")
ax.axvline(7,  color=GREEN,  ls="--", lw=1, alpha=0.6)
ax.axvline(30, color=ORANGE, ls="--", lw=1, alpha=0.6)
ax.text(7.3,  20, "≈1 semana", fontsize=9, color=GREEN)
ax.text(30.3, 45, "≈1 mes",    fontsize=9, color=ORANGE)
ax.set_xlabel("Días desde la implementación")
ax.set_ylabel("% de productividad del equipo")
ax.set_title("Curva de adopción por parte del equipo", fontweight="bold", color=NAVY)
ax.legend(frameon=False, loc="lower right"); ax.set_ylim(0, 105); ax.set_xlim(0, 30)
plt.tight_layout(); plt.savefig("/workspace/docs/img/adopcion.png", dpi=150); plt.close()

# ---------- 4. TTI: horas-hombre por escenario ----------
fig, ax = plt.subplots(figsize=(7, 3.6))
esc = ["Incidente crítico\nproducción", "Bug report de QA\n(sin steps)", "Auditoría de rendimiento\n(picos de error)", "Onboarding soporte\nNivel 2"]
hh_before = [6.0, 3.5, 8.0, 16.0]
hh_after  = [1.2, 0.8, 2.5,  3.0]
x = np.arange(len(esc)); w = 0.38
b1 = ax.bar(x - w/2, hh_before, w, color=RED,   alpha=0.85, label="Antes (SSH + grep manual)")
b2 = ax.bar(x + w/2, hh_after,  w, color=GREEN, alpha=0.9,  label="Con LogView")
for bars in (b1, b2):
    for b in bars:
        ax.text(b.get_x()+b.get_width()/2, b.get_height()+0.15, f"{b.get_height():g}h",
                ha="center", fontsize=9)
ax.set_xticks(x); ax.set_xticklabels(esc, fontsize=9)
ax.set_ylabel("Horas-hombre por evento")
ax.set_title("Esfuerzo operativo: antes vs. después", fontweight="bold", color=NAVY)
ax.legend(frameon=False, fontsize=9); ax.set_ylim(0, 18)
plt.tight_layout(); plt.savefig("/workspace/docs/img/tti.png", dpi=150); plt.close()

print("Charts OK")
