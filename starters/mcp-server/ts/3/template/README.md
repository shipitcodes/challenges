# {{project_name}}

Starter de Shipcode para construir **mcp-server** con {{track_slug}}.

Implementa cada etapa en `src/index.ts`. Lee un mensaje JSON por línea desde stdin, escribe únicamente respuestas JSON compactas en stdout y reserva stderr para diagnósticos. Responde cada línea en cuanto la procesas: un cliente MCP real mantiene stdin abierto y espera cada respuesta.

Requisito: Node.js 22 o posterior. Prueba localmente con `node src/index.ts`, usa `shipcode test` para evaluar la etapa actual y `shipcode submit` para registrar el resultado.
