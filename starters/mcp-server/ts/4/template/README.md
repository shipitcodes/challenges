# {{project_name}}

Bun 1.5+. Ejecuta `bun install` una vez para instalar los tipos de desarrollo. Usa `bun check` para revisar tipos, `bun lint src` para detectar problemas y `bun fmt src` para formatear el código.

Starter de Shipcode para construir **mcp-server** con {{track_slug}}.

Implementa cada etapa en `src/index.ts`. Lee un mensaje JSON por línea desde stdin, escribe únicamente respuestas JSON compactas en stdout y reserva stderr para diagnósticos. Responde cada línea en cuanto la procesas: un cliente MCP real mantiene stdin abierto y espera cada respuesta.

Requisito: Bun 1.5 o posterior. Prueba localmente con `bun src/index.ts`, usa `shipcode test` para evaluar la etapa actual y `shipcode submit` para registrar el resultado.
