# {{project_name}}

Bun 1.5+. Ejecuta `bun install` una vez para instalar los tipos de desarrollo. Usa `bun check` para revisar tipos, `bun lint src` para detectar problemas y `bun fmt src` para formatear el código.

Starter de Shipcode para desarrollar **regex-engine** con {{track_slug}}.

Implementa la capacidad de cada etapa en `src/index.ts`. El programa recibe una solicitud JSON por la entrada estándar, escribe una respuesta JSON compacta en stdout y reserva stderr para diagnósticos que incluyan la palabra `error`.

Requisitos: Bun 1.5 o posterior. Ejecuta el comando configurado en `shipcode.yml` para una prueba local, `shipcode test` para evaluar la etapa actual y `shipcode submit` para registrar el resultado.
