# RunFuel — Prototipo PWA (Running + Nutrición)

Aplicación web móvil (PWA instalable en iPhone desde Safari) construida a partir de tu bibliografía de *Science of Running*, *La guía definitiva para dominar tu nutrición* y la tabla `composicion_nutricional_alimentos.xlsx` (279 alimentos).

## Funcionalidades incluidas en v1
- **Hoy**: Balance calórico diario (consumidas vs. objetivo), barras de Proteína / Carbos / Grasas, fibra, accesos rápidos de hidratación y peso, y resumen de carga semanal de running.
- **Entrenos (Strava)**: Clasificación automática de actividades por **% HRR** (Reserva de Frecuencia Cardiaca) o ritmo respecto al umbral `LT`, cálculo de carga (`RPE × minutos`), control de la regla del **10–15 % semanal**, y feedback específico (*Science of Running*). Incluye modo demo y entrada manual.
- **Diario (Comidas, Peso e Hidratación)**:
  - Buscador sobre **279 alimentos** de tu Excel (por ración o gramos) + entrada rápida manual.
  - Registro diario de peso con media semanal y detección de tendencia / efecto *whoosh*.
  - Contador de agua en ml + protocolo de **orina clara 5×/día**.
- **Perfil**: Cálculo de BMR (Harris-Benedict), TDEE, macros, zonas HRR y test de umbral de 30 minutos. Copia de seguridad exportar/importar JSON.

---

## Cómo abrirlo en local y en tu iPhone

1. En `app/`, ejecuta:
   ```bash
   npm run dev
   ```
2. Abre en Safari de tu iPhone la URL de red local que muestra Vite (por ejemplo `http://192.168.1.XX:5173`), pulsa **Compartir → Añadir a pantalla de inicio**.

---

## Despliegue en GitHub Pages

1. Sube la carpeta `app/` a un repositorio de GitHub (o todo el proyecto; el workflow `.github/workflows/deploy-pages.yml` detecta automáticamente tanto si el `package.json` está en la raíz como en `app/`).
2. En GitHub: **Settings → Pages → Source: GitHub Actions**.
3. En la app, ve a **Perfil → Conexión con Strava → Token (GH Pages)** y pega tu *Access Token* desde `https://www.strava.com/settings/api`.

## Despliegue con Strava OAuth completo (Vercel gratis)

Como GitHub Pages es estático y no puede guardar el `Client Secret` de Strava de forma segura, el proyecto incluye funciones serverless listas en `api/strava-token.ts` y `api/strava-activities.ts`:

1. Importa el repositorio en [Vercel](https://vercel.com) (Root Directory: `app` si subes todo el repo).
2. Añade las variables de entorno `STRAVA_CLIENT_ID` y `STRAVA_CLIENT_SECRET`.
3. En `strava.com/settings/api`, pon como **Authorization Callback Domain** tu dominio de Vercel (o tu dominio de GitHub Pages si usas `proxyBaseUrl`).
4. En **Perfil → Strava → OAuth (Vercel)** introduce tu `Client ID` y pulsa **Conectar con Strava**.
