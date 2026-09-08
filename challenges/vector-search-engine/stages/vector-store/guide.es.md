# Estado consistente

Lee un objeto JSON por línea y emite una respuesta compacta por comando. `upsert` recibe un `id` de texto, un vector de números finitos y `metadata` opcional. La primera inserción fija la dimensión del almacén; las siguientes deben coincidir.

Un `upsert` con un id existente reemplaza vector y metadatos. `delete` devuelve `deleted:true` si existía y `deleted:false` si no. Un comando inválido informa `{"error":"..."}` y el proceso continúa.

## Criterios de aceptación

- Conservas el estado entre líneas hasta EOF.
- Reemplazar no duplica un id.
- Rechazas dimensiones distintas sin modificar el almacén.
