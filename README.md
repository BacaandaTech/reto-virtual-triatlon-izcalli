# Reto Virtual — Triatlón Izcalli

Portal del participante preparado para Netlify.

## Qué incluye

- Acceso por correo + número de competidor.
- Modalidades:
  - TRIATLON: natación, ciclismo y carrera.
  - DUATLON: ciclismo y carrera.
  - SWIM_RUN: natación y carrera.
- Metas por disciplina y meta total.
- Registro de actividad por fecha, disciplina y kilómetros.
- Historial.
- Cálculo automático de kilómetros realizados, restantes y porcentaje.
- Persistencia de actividades y sesiones con Netlify Blobs.
- Diseño responsive, pensado primero para celular.
- Funcionalidad **Compartir mi avance** con generación de imagen PNG.
- Branding con logo Izcalli, logo Rayo Bike Team y paleta oficial:
  - `#6a1b32`
  - `#ef2559`
  - `#4fa121`
  - `#0064a9`

## Activos visuales

Los logos viven en `public/assets/`:

- `logo-izcalli-full.webp`
- `logo-izcalli-white.png`
- `logo-rayo-bike-white.png`
- `patrocinadores-tt.png`

## CSV maestro

El archivo está en:

`data/participants.csv`

Columnas obligatorias:

```csv
referencia,numero_competidor,nombre_completo,correo,modalidad,titulo_reto,nado_km,ciclismo_km,carrera_km,meta_km,activo
```

Reglas:

- `referencia` debe ser única.
- `numero_competidor` debe ser único.
- `modalidad`: TRIATLON, DUATLON o SWIM_RUN. El script también acepta variantes comunes con minúsculas/acentos.
- `meta_km` debe ser igual a `nado_km + ciclismo_km + carrera_km`.
- DUATLON debe tener `nado_km = 0`.
- SWIM_RUN debe tener `ciclismo_km = 0`.
- `activo`: TRUE/FALSE (también acepta SI/NO, YES/NO, 1/0).
- `titulo_reto` se muestra en el panel del participante y en la imagen de compartir.

Para actualizar participantes:
1. Reemplaza `data/participants.csv`.
2. Vuelve a desplegar el proyecto.
3. Las actividades ya guardadas en Netlify Blobs permanecen porque usan `referencia` como vínculo.

No cambies la `referencia` de una persona que ya tenga actividades.

## Publicar en Netlify

Esta versión usa Functions y Blobs, por lo que necesita que Netlify ejecute el build.

### Opción recomendada: GitHub

1. Descomprime esta carpeta.
2. Sube todo el contenido a un repositorio de GitHub.
3. En Netlify: **Add new project → Import an existing project**.
4. Selecciona el repositorio.
5. Netlify leerá `netlify.toml`.
6. Publica.

Build:
- comando: `npm run build`
- publish: `public`
- functions: `netlify/functions`

### Opción con Netlify CLI

Desde la carpeta del proyecto:

```bash
npm install
npx netlify login
npx netlify deploy --build --prod
```

## Prueba incluida

El CSV actual contiene:

- número: `001`
- correo: `rodrigo@mail.com`
- reto: `IRONMAN 70.3`

Úsalos para probar el acceso una vez publicado.

## Datos

Las actividades se guardan en el store `reto-activity-log`.
Las sesiones se guardan en `reto-sessions`.

Netlify Blobs persiste estos datos entre deploys del mismo sitio.

## Nota de seguridad

Correo + número de competidor es una validación ligera, adecuada al flujo solicitado, pero no equivale a autenticación fuerte. No almacenes información sensible adicional en el portal sin cambiar el sistema de acceso.

- La imagen de compartir incluye la franja de patrocinadores en la parte inferior.


## Ajuste de compartir v7

La tarjeta para compartir usa un lienzo fijo de **1080 × 1350 px (4:5)**.
En mobile y desktop se muestra siempre con la misma composición; sólo cambia la escala de vista previa.


## Ajuste de compartir v8

La exportación/compartido ya no depende de capturar el DOM. Ahora la imagen final se dibuja directamente en un **canvas fijo de 1080 × 1350 px**, con una composición idéntica en escritorio y móvil.


## Compatibilidad de título del reto

La columna recomendada es `titulo_reto`. Por compatibilidad, también se acepta `nombre_reto`, pero `titulo_reto` tiene prioridad.


## Ajuste v10

Las tarjetas de natación, ciclismo y carrera en la imagen para compartir usan colores sólidos oficiales, sin rectángulos interiores.
