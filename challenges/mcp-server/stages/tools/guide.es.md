# Herramientas descubribles

Implementa `tools/list` con dos descriptores, ordenados por nombre: `add` y `echo`. Copia exactamente sus nombres, descripciones y esquemas mostrados por las pruebas; un esquema es parte de la interfaz pública.

`tools/call` recibe `params.name` y `params.arguments`. `add` acepta dos números y representa la suma como texto JSON sin ceros innecesarios. `echo` acepta una cadena. Ambos devuelven `content` con un bloque de texto e `isError:false`.

No mezcles el error de protocolo con el error de una herramienta. En la etapa final, argumentos inválidos se convertirán en un resultado de herramienta con `isError:true`.

## Criterios de aceptación

- La lista y sus propiedades tienen orden estable.
- Las dos herramientas producen contenido MCP.
- El servidor conserva las etapas anteriores.
