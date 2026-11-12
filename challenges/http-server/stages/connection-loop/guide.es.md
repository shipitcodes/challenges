## Peticiones a trozos

Tu servidor ya entiende la línea de petición y las cabeceras, pero hasta ahora cada prueba enviaba la petición entera en una sola escritura. TCP no promete eso. En esta etapa las peticiones llegan partidas en varios envíos, a veces byte a byte, y tu servidor tiene que juntar las piezas antes de interpretarlas, poner un límite a lo que acumula y seguir vivo cuando un cliente se va a medias.

### Modelo mental: TCP es un flujo, no una secuencia de mensajes

TCP entrega un **flujo de bytes** en orden, sin fronteras. Si el cliente escribe `GET /echo/frag` y 100 ms después `mented HTTP/1.1\r\n…`, tu primera lectura puede devolver solo `GET /echo/frag`, o solo `GE`, o las dos escrituras juntas. Cada lectura devuelve «lo que haya llegado», entre 1 byte y el tamaño de tu búfer. La única frontera fiable es la del propio protocolo: la sección de cabeceras termina en la primera aparición de `\r\n\r\n`.

```mermaid
---
title: Acumular lecturas hasta encontrar el final de las cabeceras
---
flowchart TD
  read["leer del socket"] --> zero{"¿0 bytes?"}
  zero -->|"sí"| bye["el cliente cerró: cerrar sin responder"]
  zero -->|"no"| append["añadir al búfer de la conexión"]
  append --> found{"¿\r\n\r\n en el búfer?"}
  found -->|"sí, en los primeros 8192 bytes"| parse["analizar la petición"]
  found -->|"sí, pero más allá de 8192"| big["431 y cerrar"]
  found -->|"no"| limit{"¿búfer de 8192 bytes o más?"}
  limit -->|"sí"| big
  limit -->|"no"| read
```

### El contrato de esta etapa

1. Cada conexión tiene su propio búfer. Lee y añade al búfer hasta que contenga `\r\n\r\n`; busca el delimitador en **todo** el búfer, porque puede quedar partido entre dos lecturas (`…\r\n\r` en una y `\n` en la siguiente).
2. La **sección de cabeceras** son los bytes desde el inicio de la petición hasta ese `\r\n\r\n` incluido. Puede medir como máximo **8192 bytes**. Si mide más, o si ya acumulaste 8192 bytes sin encontrar el final, responde **431 Request Header Fields Too Large** y cierra sin esperar más datos:

```text
HTTP/1.1 431 Request Header Fields Too Large\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 32\r\n
Connection: close\r\n
\r\n
Request Header Fields Too Large\n
```

3. Si el cliente cierra la conexión (una lectura devuelve 0 bytes) antes de completar la sección, cierra tú también sin responder y sigue atendiendo a los demás clientes. No es un error del servidor.
4. Una vez completa la sección, todo lo anterior sigue igual: línea de petición, cabeceras, rutas y errores.

Una sección de exactamente 8192 bytes, contando el `\r\n\r\n` final, se acepta; una de 8193 recibe 431. El límite protege tu memoria: sin él, un cliente que nunca manda la línea en blanco haría crecer el búfer sin fin.

### Ejemplo

El escenario envía la línea de petición en dos trozos con una pausa:

```text
start
connect a
send a "GET /echo/frag"
sleep 100
send a "mented HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Cada envío aparece en la transcripción con sus propias líneas `a >`; la respuesta solo puede ser correcta si esperaste al segundo trozo:

```text
server start
a connect
a > GET /echo/frag
a > mented HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 10\r\n
a < Connection: close\r\n
a < \r\n
a < fragmented
a eof
```

Las pruebas de límite usan la repetición del lenguaje de escenarios para no escribir miles de bytes: `"p"*8115` son 8115 letras `p`.

### Pistas de implementación

- Separa «leer una petición completa» de «interpretar una petición». La primera función devuelve la sección de cabeceras (o «el cliente cerró», o «demasiado grande»); la segunda es la que ya tienes.
- Lee con un búfer de tamaño fijo (por ejemplo 4096 bytes) y añade lo leído a un búfer creciente de la conexión. No supongas que una lectura llena el búfer de lectura.
- Después de cada lectura comprueba el límite. Con un búfer de lectura de 4096 bytes, una sección de 8192 bytes necesita al menos dos lecturas.
- Los bytes que lleguen después de `\r\n\r\n` no forman parte de las cabeceras. Por ahora puedes ignorarlos (cierras la conexión al responder), pero no los mezcles con la sección: en las siguientes etapas serán el cuerpo y luego la petición siguiente.
- El 431 se envía y la conexión se cierra aunque queden bytes del cliente sin leer.

### Cómo probar localmente

Con curl no puedes partir una petición a voluntad, así que usa el arnés: copia el escenario de una prueba a un archivo y ejecútalo con el comando `run` del README. Prueba también a cambiar las pausas (`sleep`) para ver que tu servidor no depende del ritmo del cliente.

### Si algo falla

- **`a timeout` en «la línea en blanco llega partida»**: buscas `\r\n\r\n` solo en la última lectura. Búscalo en el búfer acumulado.
- **`fragmented` sale como `frag` o recibes un 400**: interpretas la petición después de la primera lectura en vez de esperar al final de las cabeceras.
- **Faltan cabeceras en `/headers`**: lo mismo, o descartas bytes al juntar los trozos.
- **`a timeout` en «cabeceras interminables»**: no compruebas el límite cuando todavía no encontraste el delimitador.
- **431 con una sección de exactamente 8192 bytes**: tu comparación tiene un error de uno; el límite incluye el `\r\n\r\n` y 8192 está permitido.
- **El cliente siguiente no recibe respuesta tras uno que se fue a medias**: tu servidor terminó o se quedó leyendo; una lectura de 0 bytes significa cerrar esa conexión y volver a `accept`.

### Criterios de aceptación

- Reúne una línea de petición que llega partida en dos envíos.
- Espera todas las cabeceras aunque lleguen partidas en varios envíos.
- Detecta la línea en blanco aunque `\r\n\r\n` llegue partido entre dos envíos.
- Atiende una petición cuya línea inicial llega byte a byte.
- Acepta una sección de cabeceras de exactamente 8192 bytes.
- Rechaza con 431 una sección de 8193 bytes.
- Responde 431 sin esperar más cuando llegan 20000 bytes sin línea en blanco.
- Sigue atendiendo después de un cliente que se va a mitad de la petición.
