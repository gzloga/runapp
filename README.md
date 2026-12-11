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

1. Importa el repositorio en [Vercel](https://vercel.com) (Root Directory: `app/runapp` si subes todo el repo, o déjalo vacío si el repo es `runapp`).
2. Añade estas 3 variables de entorno en Vercel (**Settings → Environment Variables**):
   - `STRAVA_CLIENT_ID`
   - `STRAVA_CLIENT_SECRET`
   - `VITE_STRAVA_CLIENT_ID` (el mismo Client ID, para mostrar el botón **"Conectar con mi Strava"** en 1 clic sin configuración manual)
3. En `strava.com/settings/api`, pon como **Authorization Callback Domain** el dominio que te asigne Vercel (por ejemplo `runapp-xxx.vercel.app`).
4. Abre esa URL desde cualquier iPhone y pulsa **Conectar con mi Strava**.

---

## Uso con familiares / amigos (múltiples cuentas de Strava)

- **Privacidad y datos independientes:** cada iPhone guarda su propio perfil, comidas, peso, agua y sesión de Strava en el almacenamiento local de su dispositivo (`localStorage`), sin mezclarse con los demás.
- **Límite de atletas en Strava API:** al crear una app nueva en `strava.com/settings/api`, Strava la deja por defecto en **Single Player Mode (1 solo atleta)**. Para que tus hermanos puedan conectar sus cuentas:
  1. En `strava.com/settings/api`, rellena los campos de tu app (nombre, categoría, descripción, icono) y pulsa el botón **Self-Service Upgrade** (gratuito, sin revisión manual) para subir el límite a **10 atletas**.
  2. Comparte la URL desplegada en **Vercel** (con `VITE_STRAVA_CLIENT_ID` configurado) para que cada hermano entre desde Safari, pulse **Conectar con mi Strava** e inicie sesión con su cuenta.

