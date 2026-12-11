# Roadmap de Mejoras — RunFuel (Running & Nutrición)

Hoja de ruta evolutiva para **RunFuel**, diseñada para partir del prototipo v1 e ir integrando progresivamente toda la base bibliográfica (*Science of Running*, *La guía definitiva para dominar tu nutrición* y `composicion_nutricional_alimentos.xlsx`).

---

## v1.0 — Prototipo base (Completado)
- [x] PWA instalable en iPhone desde Safari (`manifest.webmanifest`, `sw.js`, iconos iOS).
- [x] Motor nutricional (Harris-Benedict, TDEE, macros por objetivo y regla por estatura para proteína).
- [x] Contador diario de calorías con 279 alimentos de `composicion_nutricional_alimentos.xlsx` + entrada rápida.
- [x] Seguimiento diario de peso (media semanal + aviso efecto *whoosh*) e hidratación (`ml` + protocolo 5× orina clara).
- [x] Análisis de actividades de Strava por `% HRR`, ritmos `LT`, carga semanal (`RPE × min`) y regla de progresión `10–15 %`.
- [x] Modo Demo, entrada manual de carreras, conexión directa por Token (GitHub Pages) y soporte OAuth multicuenta (Vercel/local).

---

## Fase 1 (v1.5) — Uso diario ultrarrápido en iPhone
- [x] **Alimentos favoritos y recientes**: sección destacada arriba del buscador y estrella para guardar favoritos.
- [x] **Botón "Copiar día anterior" / "Copiar ayer por franja"**: duplicar comidas frecuentes con un toque.
- [x] **Platos y recetas propias**: constructor de recetas reutilizables desde la tabla de 279 alimentos (`0.5×`, `1×`, `1.5×`).
- [x] **Edición rápida de entradas**: ajustar gramos o mover de comida sin borrar y volver a buscar.
- [ ] **Escáner de código de barras (cámara iPhone + Open Food Facts)**: pendiente para próxima iteración.

---

## Fase 2 (v2.0) — Planes de entrenamiento + Ciclado nutricional
- [x] **Selector de los 7 planes de running** (`doc running/data/planes.json`, 12 y 24 semanas).
- [x] **Sesión planificada en la pestaña "Hoy"** con bloques y ritmos personalizados según tu umbral `LT` + cruce automático con Strava.
- [x] **Ciclado de carbohidratos automático** (`nutr/data/nutricion/timing_y_ciclado.json`, manteniendo fluctuación ≤ 20 % y promedio semanal exacto) + pautas peri-entreno.
- [x] **Gráficas de progreso de running**: kilómetros semanales (6 semanas), eficiencia aeróbica (ritmo vs. `% HRR`) y distribución de tiempo por zonas.

---

## Fase 3 (v3.0) — Fuerza, movilidad y prevención de lesiones
- [x] **Rutinas guiadas pre y post carrera** (`ejercicios_movilidad.json`: 3 estiramientos dinámicos, 6 drills técnicos, 3 de recuperación) con ilustraciones lazy-loaded.
- [x] **Módulo de fuerza para corredores** (`ejercicios_fuerza.json`: 18 ejercicios por grupo muscular) con temporizador de descanso integrado (2–3 min).
- [x] **Check-in de dolor y fatiga (0–10)** + alerta automática si el dolor supera **3/10** enlazando con la guía de 8 lesiones (`lesiones.json`) y sus ejercicios preventivos.

---

## Fase 4 (v4.0) — Micronutrientes, nube y automatización
- [x] **Panel de micronutrientes clave para corredores** (Hierro, Calcio, Magnesio, Zinc, Sodio, Potasio, Vitamina C y Vitamina D extraídos del Excel) + **guía de suplementos con nivel de evidencia** (`suplementos.json`).
- [ ] **Sincronización en la nube (Supabase)**: pendiente si se requiere sincronizar datos entre varios dispositivos.
- [ ] **Webhooks automáticos de Strava**: pendiente para evitar exceder innecesariamente límites del plan gratuito.
