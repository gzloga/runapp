# Roadmap de Mejoras — RunFuel (Running & Nutrición)

Hoja de ruta evolutiva para **RunFuel**, diseñada para partir del prototipo v1 e ir integrando progresivamente toda la base bibliográfica (*Science of Running*, *La guía definitiva para dominar tu nutrición* y `composicion_nutricional_alimentos.xlsx`).

---

## v1.0 — Prototipo base (Completado)
- [x] PWA instalable en iPhone desde Safari (`manifest.webmanifest`, `sw.js`, iconos iOS).
- [x] Motor nutricional (Harris-Benedict, TDEE, macros por objetivo y regla por estatura para proteína).
- [x] Contador diario de calorías con 279 alimentos de `composicion_nutricional_alimentos.xlsx` + entrada rápida.
- [x] Seguimiento diario de peso (media semanal + aviso efecto *whoosh*) e hidratación (`ml` + protocolo 5× orina clara).
- [x] Análisis de actividades de Strava por `% HRR`, ritmos `LT`, carga semanal (`RPE × min`) y regla de progresión `10–15 %`.
- [x] Modo Demo, entrada manual de carreras, conexión directa por Token (GitHub Pages) y soporte OAuth (Vercel/local).

---

## Fase 1 (v1.5) — Uso diario ultrarrápido en iPhone
Objetivo: reducir al máximo el tiempo necesario para registrar comidas cada día y mejorar la adherencia.

- [ ] **Alimentos favoritos y recientes**: mostrar automáticamente arriba del buscador los alimentos que más registras según la franja (desayuno, comida, cena, snacks).
- [ ] **Botón "Copiar día anterior" / "Copiar desayuno"**: duplicar comidas frecuentes con un solo toque.
- [ ] **Platos y recetas propias**: crear combinaciones reutilizables (p. ej. *"Porridge post-entreno"*, *"Ensalada habitual"*) sumando varios alimentos de la tabla y guardándolas en el catálogo personal.
- [ ] **Escáner de código de barras (cámara iPhone + Open Food Facts)**: escanear productos envasados que no figuren en el Excel para obtener sus kcal y macros por 100 g al instante.
- [ ] **Edición rápida de entradas**: poder ajustar los gramos o mover un alimento entre comidas sin tener que borrarlo y volverlo a añadir.

---

## Fase 2 (v2.0) — Planes de entrenamiento + Ciclado nutricional
Objetivo: conectar la planificación semanal de *Science of Running* con la modulación de carbohidratos de *La guía definitiva para dominar tu nutrición*.

- [ ] **Selector de los 7 planes de running** (`doc running/data/planes.json`):
  - Programas completos de 12 y 24 semanas (5K, 10K, Media Maratón y Maratón, principiante y avanzado).
  - Cálculo automático de ritmos personalizados (`E`, `S`, `LT`, `MP`, `HMP`, `10km`, `5km`, `VO2`, `AC`) a partir de tu test de umbral o marca reciente.
- [ ] **Sesión planificada en la pestaña "Hoy"**:
  - Desglose de bloques (`warmup`, `repeat`, `run`, `recovery`, `cooldown`) adaptado a tu ritmo objetivo.
  - Emparejamiento automático entre la actividad sincronizada de Strava y la sesión que tocaba ese día (cumplimiento plan vs. realidad).
- [ ] **Ciclado de carbohidratos automático** (`nutr/data/nutricion/timing_y_ciclado.json`):
  - Aumentar carbohidratos/calorías los días de tirada larga o series (hasta +20 %) y reducirlos en días de descanso manteniendo intacto el promedio calórico semanal.
  - Recomendación automática de ingesta pre-entreno (2–3 h antes), intra-entreno (`30–60 g CHO/h` si > 90 min) y ventana post-entreno (< 2 h).

---

## Fase 3 (v3.0) — Fuerza, movilidad y prevención de lesiones
Objetivo: aprovechar las 133 ilustraciones anatómicas y las guías de fuerza/movilidad/lesiones de *Science of Running*.

- [ ] **Rutinas guiadas pre y post carrera** (`doc running/data/tecnica_y_rutina.json` y `ejercicios_movilidad.json`):
  - Checklist interactivo con los 3 estiramientos dinámicos, 6 drills técnicos y 3 estiramientos de recuperación junto con sus ilustraciones.
- [ ] **Módulo de fuerza para corredores** (`doc running/data/ejercicios_fuerza.json` y `planificacion_fuerza.json`):
  - 18 ejercicios clasificados (*Pie y tobillo*, *Cadera y rodilla*, *Core*) con progresiones por niveles, descansos (2–3 min) e ilustraciones musculares.
- [ ] **Check-in post-entreno de dolor y fatiga (0–10)**:
  - Registro rápido tras cada sesión sincronizada.
  - **Alerta automática de umbral de dolor (> 3/10)**: detener progresión y recomendar ejercicios preventivos específicos desde `doc running/data/lesiones.json`.
- [ ] **Alertas tempranas de sobreentrenamiento** (`evaluacion_y_seguimiento.json`): vigilar subida de `RHR` matinal + caída de rendimiento o fatiga acumulada.

---

## Fase 4 (v4.0) — Nube, micronutrientes y automatización total
Objetivo: sincronización multidispositivo, seguimiento completo de salud del corredor y automatización sin fricción.

- [ ] **Sincronización en la nube (Supabase)**:
  - Guardar perfil, diario de comidas, peso, agua y entrenamientos con cuenta personal para usar la app indistintamente desde iPhone y PC sin perder datos al borrar caché.
- [ ] **Panel de micronutrientes clave para corredores**:
  - Aprovechar las columnas ya presentes en `composicion_nutricional_alimentos.xlsx` (Hierro, Calcio, Magnesio, Zinc, Sodio, Potasio, Vitamina D y C) para alertar de posibles déficits durante etapas de definición o alto kilometraje.
  - Resumen de adherencia de fruta/verdura y fibra + guía rápida de evidencia de suplementos (`nutr/data/nutricion/suplementos.json`: cafeína, creatina, nitratos/remolacha, hierro, vitamina D).
- [ ] **Webhooks de Strava (backend Vercel + Supabase)**:
  - Recepción automática de cada nueva carrera al guardar en el reloj, sin necesidad de abrir la app y pulsar *Sincronizar*.
- [ ] **Exportación / Gráficas avanzadas**: evolución de eficiencia aeróbica (relación ritmo vs. `% HRR` a lo largo de las semanas) y tendencia de peso mensual.
