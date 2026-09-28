# {{project_name}}

Starter de Shipcode para desarrollar **lisp-interpreter** con {{track_slug}}.

Implementa la capacidad de cada etapa en `src/index.ts`. El programa recibe una solicitud JSON por la entrada estándar, escribe una respuesta JSON compacta en stdout y reserva stderr para diagnósticos que incluyan la palabra `error`.

Requisitos: `node`. Ejecuta el comando configurado en `shipcode.yml` para una prueba local, `shipcode test` para evaluar la etapa actual y `shipcode submit` para registrar el resultado.
