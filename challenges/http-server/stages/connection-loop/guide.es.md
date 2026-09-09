## Lectura de conexión (Framing de peticiones)

En una conexión TCP real, los datos no llegan de un solo golpe: los paquetes de red llegan fragmentados en trozos pequeños (_chunks_). En esta etapa implementarás el mecanismo de acumulación que reconstruye una petición HTTP a partir de múltiples fragmentos.

### Modelo mental: Encontrar el final de las cabeceras

El protocolo HTTP delimita el final del encabezado con una secuencia inconfundible de 4 bytes: dos saltos de línea consecutivos (`\r\n\r\n`).
Tu programa debe acumular los fragmentos que recibe hasta que observe esa secuencia:

```text
Chunk 1: "GET / HTTP/1.1\r\nHost: ex"
Chunk 2: "ample\r\n\r\n"  <-- ¡Aquí aparece \r\n\r\n!
```

Cualquier dato que llegue _después_ de `\r\n\r\n` pertenece al cuerpo de la petición o a una siguiente solicitud en cola (_pipelining_).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"frame"` y un arreglo de fragmentos `chunks`. Tu programa debe concatenar los fragmentos y separar la petición HTTP de cualquier dato sobrante.

#### Formato de Entrada

```json
{
  "op": "frame",
  "chunks": ["GET / HTTP/1.1\r\nHost: ex", "ample\r\n\r\n"]
}
```

#### Formato de Salida

```json
{
  "request": "GET / HTTP/1.1\r\nHost: example\r\n\r\n",
  "remaining": ""
}
```

### Qué debes hacer paso a paso

1. **Validación inicial**: Parsea la entrada. Si `chunks` está vacío, no es un arreglo de cadenas, o `op` no es `"frame"`, emite `error` en stderr y sal con código 1.
2. **Acumula los fragmentos**: Inicializa un buffer o cadena acumuladora y ve agregando cada fragmento en el orden en que se recibieron.
3. **Detecta el límite de cabeceras**:
   - Busca el índice de la primera aparición de `"\r\n\r\n"`.
   - La subcadena desde el inicio hasta el final del `"\r\n\r\n"` (incluyendo esos 4 caracteres) es el campo `request`.
   - La subcadena que queda inmediatamente después es el campo `remaining`.
4. **Verifica completitud**: Si terminas de procesar todos los fragmentos y **nunca** apareció `"\r\n\r\n"`, la petición está incompleta: escribe un mensaje con `error` en stderr y termina con código 1.
5. **Emite la salida**: Escribe el objeto JSON compacto con `request` y `remaining` en stdout.

### Casos borde y errores comunes

- **Fragmento cortado a mitad de CRLF**: La secuencia `\r\n\r\n` puede quedar dividida entre dos fragmentos consecutivos (ejemplo: un fragmento termina en `\r\n\r` y el siguiente empieza con `\n`). Por eso debes buscar en el acumulado total.
- **Pipelining / Datos posteriores**: Si un chunk contiene datos después de `\r\n\r\n` (ejemplo: `GET / HTTP/1.1\r\n\r\nPIPELINED_DATA`), debes capturar `"PIPELINED_DATA"` en el campo `remaining`.

### Criterios de aceptación

- ✅ Reconstruye la cabecera completa hasta `\r\n\r\n`.
- ✅ Coloca datos sobrantes en `remaining`.
- ✅ Rechaza peticiones incompletas sin `\r\n\r\n` saliendo con código 1 y `error` en stderr.
