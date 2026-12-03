# Photo Review Web

Sitio estático para buscar fotos idénticas o visualmente parecidas. El análisis ocurre en el navegador de cada visitante. La página no envía archivos a Vercel: solo sirve HTML, CSS y JavaScript.

## Publicar en Vercel sin GitHub (CLI)

1. Extraé esta carpeta en tu PC.
2. Instalá Node.js LTS, que incluye npm.
3. Abrí PowerShell en la carpeta PhotoReviewWeb.
4. Instalá Vercel CLI:

       npm install --global vercel

5. Iniciá sesión y crea una URL de prueba:

       vercel

   Respondé las preguntas para crear el proyecto. Vercel detecta el sitio estático; no necesita comando de build ni dependencias.
6. Abrí la URL de vista previa, elegí una carpeta pequeña y revisá que la página funcione.
7. Cuando quieras publicarla:

       vercel --prod

Vercel mostrará la URL pública. La guía oficial permite desplegar con CLI o conectar un repositorio Git. Para futuras actualizaciones, puedes volver a ejecutar vercel --prod o conectar GitHub desde el Dashboard.

## Cómo usar la página

1. Abrí la URL HTTPS.
2. Seleccioná una carpeta con el botón de carpeta. También podés elegir archivos manualmente.
3. Ajustá la sensibilidad y pulsá Analizar imágenes.
4. Revisá los pares y exportá el CSV de decisiones para conservar el progreso.

El selector de carpeta entrega los archivos al código de la página dentro del navegador. El navegador lee una imagen por vez para calcular SHA-256 (solo tamaños repetidos) y una huella visual. El contenido no se envía al servidor. El rendimiento depende de la PC y del navegador.

## Compatibilidad

El análisis visual usa createImageBitmap y Canvas. La lectura de HEIC depende de si el navegador puede decodificar ese formato; los archivos incompatibles aparecen en el CSV de errores. El umbral de similitud va de 3 a 7 bits de diferencia en una huella de 64 bits.

El sitio no borra archivos. Solo exporta decisiones a CSV. Podés importar una exportación después de volver a seleccionar la misma carpeta.

## Archivos

- index.html, styles.css, app.js: sitio web estático.
- vercel.json: configuración mínima de rutas.
- No se incluyen fotos, dependencias, ni claves.
