# Soland Frontend

Interfaz web de Soland, creada con Next.js 16, React 19 y Node.js 20.9 o posterior.

## Requisitos

- Node.js 22 LTS (mínimo compatible: 20.9) y npm.
- URL accesible del backend Soland para que la interfaz pueda consumir la API.

## Instalación y ejecución local

```powershell
npm ci
Copy-Item .env.local.example .env.local
# Ajusta NEXT_PUBLIC_API_URL a la URL de tu API; localmente suele ser http://localhost:8000
npm run dev
```

Abre <http://localhost:3000>. Para validar localmente:

```powershell
npm run lint
npm run build
npm run start
```

`NEXT_PUBLIC_API_URL` se incorpora en el bundle durante la compilación. Cámbiala antes de `npm run build` para cada entorno.

## Variables de entorno

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Sí para uso normal | URL base HTTPS/HTTP del backend, sin barra final. Es pública; no pongas credenciales ni secretos aquí. |
| `BACKEND_URL` | No | Alternativa usada por llamadas server-side si `NEXT_PUBLIC_API_URL` no está definida. En producción, debe ser alcanzable desde el proceso Next.js. |

Los valores de ejemplo están en `.env.local.example` y `.env.production.example`. `.env*` se ignora en Git excepto esos ejemplos; nunca subas archivos de entorno reales.

## Docker

Construye una imagen con la URL correcta de API (la variable pública se fija durante el build):

```powershell
docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t soland-frontend .
docker run --rm -p 3000:3000 soland-frontend
```

Abre <http://localhost:3000>. Para cambiar la API, reconstruye la imagen con el nuevo argumento. No se incluye una base de datos en este contenedor; despliega el backend y MySQL por separado. Docker Compose, el almacenamiento persistente y la recuperación de MySQL se documentan en el [README del backend](https://github.com/stephaniegsoland-ui/sistemasoland#backup-y-restauración-mysql).

## Despliegue

El proyecto puede desplegarse como aplicación Node.js (por ejemplo, Vercel o un host Node):

1. Configura Node.js 22, ejecuta `npm ci`, y usa `npm run build` / `npm run start`.
2. Configura `NEXT_PUBLIC_API_URL` con la URL pública HTTPS del backend **antes del build**.
3. Configura el dominio y TLS en el proveedor. En el backend permite el origen exacto del frontend en `CORS_ALLOWED_ORIGINS`.
4. Comprueba el sitio y valida el inicio de sesión y las llamadas a la API después de cada publicación.

En Daycohost u otro proveedor Node, configura `npm ci && npm run build` como build y `npm run start` como comando de inicio. Las credenciales y secretos pertenecen al backend/proveedor, nunca al frontend.

## Health checks, monitoreo y recuperación

Next.js no define una ruta de health check propia en esta aplicación. Supervisa la URL raíz (`/`) con una comprobación HTTP y alerta ante errores HTTP, timeouts o fallos de disponibilidad. Comprueba también `NEXT_PUBLIC_API_URL/health` para distinguir incidentes del frontend de los del backend.

Revisa los registros de build y ejecución del proveedor, errores HTTP y latencia; no registres tokens, cookies ni datos personales. Si la web falla tras un despliegue, revisa los logs y la configuración de URL/CORS, vuelve a desplegar la última versión conocida como estable y verifica inicio de sesión y operaciones principales. Para incidentes de datos sigue el procedimiento de backup y restauración MySQL en el [README del backend](https://github.com/stephaniegsoland-ui/sistemasoland#backup-y-restauración-mysql).

## CI

GitHub Actions ejecuta `npm ci` y una compilación de producción (incluida la verificación TypeScript) en pushes y pull requests a `main`/`master`. El proyecto aún no tiene un script de pruebas automatizadas; `npm run lint` está disponible para validación manual. Consulta **Actions** para el resultado de cada cambio.
