# Datos dirigidos por la aplicación

Una herramienta ejecuta una acción; un recurso ofrece contexto que el cliente decide leer. Implementa `resources/list` con un único recurso de texto: `memo://welcome`.

`resources/read` recibe la URI y devuelve `contents`. Mantén la URI y el MIME type en la respuesta para que el cliente sepa interpretar el contenido. El texto exacto es `Welcome to Shipcode MCP.`.

## Criterios de aceptación

- La lista describe el recurso sin incluir todavía su contenido.
- La lectura devuelve URI, MIME type y texto.
- No accedes a red ni a archivos del host.
