## Muchos clientes a la vez

Tu servidor separa comandos RESP, responde `PING` y `ECHO` e informa errores como Redis. Pero todavía atiende una conexión a la vez: mientras un cliente está conectado y en silencio, todos los demás esperan. Un Redis real atiende miles de conexiones al mismo tiempo. En esta etapa tu servidor debe hacer avanzar cada conexión de forma independiente.

### Modelo mental: un ciclo, muchas conexiones

Redis usa un solo hilo con un **bucle de eventos**. Le pregunta al sistema operativo qué sockets tienen datos ([poll](https://man7.org/linux/man-pages/man2/poll.2.html "Espera hasta que alguno de varios descriptores esté listo para leer o escribir"), `epoll`, `kqueue`), lee lo disponible de cada uno, lo agrega al buffer de esa conexión, ejecuta cada comando completo y vuelve a esperar. Ninguna lectura se bloquea, así que un cliente lento o callado nunca detiene a los demás. Como los comandos se ejecutan uno tras otro en el mismo hilo, nunca hay dos comandos tocando los datos al mismo tiempo.

```mermaid
---
title: Un bucle de eventos
---
flowchart TD
  esperar[Esperar a que algún socket esté listo] --> cual{¿Cuál?}
  cual -- socket que escucha --> aceptar[Aceptar y registrar la nueva conexión]
  cual -- un cliente --> leer[Leer los bytes disponibles en su buffer]
  leer --> ejecutar[Ejecutar cada comando completo y encolar su respuesta]
  ejecutar --> escribir[Escribir las respuestas a ese cliente]
  aceptar --> esperar
  escribir --> esperar
```

Puedes elegir cómo llegar ahí; las pruebas solo observan el comportamiento:

- **Bucle de eventos** con sockets no bloqueantes: el modelo de Redis. En Python, el [módulo estándar de multiplexado](ref:concurrency "Herramientas para atender varias conexiones desde un solo programa") te da `select`/`epoll` de forma portable.
- **Un hilo (o goroutine) por conexión**: cada uno se bloquea en sus propias lecturas. Es la opción natural en Go, cuyo runtime ya multiplexa las goroutines sobre un bucle de eventos, y en Rust, cuya biblioteca estándar tiene hilos pero no `poll`. Si usas hilos, protege los datos compartidos con un [candado](ref:mutex "Permite que un solo hilo a la vez use los datos protegidos") y mantenlo durante todo el comando, para que los comandos sigan ejecutándose de uno en uno, como en Redis. Eso importa desde la siguiente etapa, cuando las conexiones empiezan a compartir claves.

En cualquier caso, cada conexión conserva su propio buffer y su propio estado. Un comando parcial de `A` nunca debe mezclarse con los bytes de `B`.

### El contrato

- Una conexión abierta que no envía nada no impide atender a las demás.
- Un comando enviado a medias en una conexión no bloquea a las otras; se completa cuando llegan los bytes que faltan.
- Cada respuesta vuelve por la conexión que envió el comando, en el orden de esa conexión.
- Al menos veinte conexiones pueden estar abiertas al mismo tiempo y atenderse en cualquier orden.
- Un cliente que se va, de forma ordenada o abrupta (con respuestas que nunca leyó), solo afecta a su propia conexión. Los errores al leer o escribir en un socket deben cerrar esa conexión, nunca el servidor.

La prueba `partial-command-does-not-block` muestra la idea central: `B` recibe su respuesta mientras `A` sigue a mitad de su comando.

```text
A> "*2\r\n$4\r\nECHO\r\n$5\r\nhel"
B> ECHO world
B< $5\r\nworld\r\n
A> "lo\r\n"
A< $5\r\nhello\r\n
```

Y en `replies-go-to-their-connection` dos clientes envían comandos en pipeline y los leen en un orden distinto al de envío:

```text
A> ECHO a1
B> ECHO b1
A> ECHO a2
B< $2\r\nb1\r\n
A< $2\r\na1\r\n
A< $2\r\na2\r\n
```

### Cómo implementarlo

- Separa «manejar la conexión» de «ejecutar un comando». La función que ejecuta un comando recibe las palabras y devuelve los bytes de la respuesta; no toca sockets. El ciclo o cada hilo se encarga de leer, acumular y escribir.
- Con un bucle de eventos, registra el socket que escucha y cada socket de cliente; cuando un cliente tenga datos, lee una vez (no hasta el final), procesa los comandos completos y escribe. Si una escritura no puede enviar todo, guarda el resto y envíalo cuando el socket pueda escribir.
- Con hilos, inicia uno por cada conexión aceptada y deja que el hilo principal vuelva directo a `accept`.
- Un cliente que se desconecta de golpe hace que las lecturas o escrituras fallen con «connection reset» o «broken pipe». Trata esos errores como el fin de esa conexión. Go, Rust y Python ya ignoran la señal `SIGPIPE` en sockets, así que una escritura fallida devuelve un error en lugar de terminar el proceso.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
connect A
B: PING
raw A "*2\r\n$4\r\nECHO\r\n$2\r\nhi"
C: ECHO still-working
raw A "\r\n"
read A
EOF
```

También puedes abrir dos sesiones de `redis-cli -p 6380` a mano: con un servidor de una conexión a la vez, la segunda se queda esperando.

### Depuración

- `B< (timeout)` en `idle-connection-does-not-block`: tu servidor sigue ocupado con `A`. El ciclo principal no debe bloquearse en un solo cliente.
- `twenty-connections-at-once` solo responde a `C01` o se queda esperando en `C20`: atiendes a los clientes en el orden en que se conectaron, o aceptas un cliente nuevo solo cuando terminó el anterior.
- `interleaved-partial-pipelines` mezcla bytes de `A` y `B`: el buffer es compartido en lugar de ser por conexión.
- `abrupt-disconnect-with-unread-replies` termina con `the server exited unexpectedly`: un error al escribir o leer del cliente que se fue llegó hasta el servidor completo. Atrápalo por conexión.

### Criterios de aceptación

- `idle-connection-does-not-block`: mientras `A` está abierta y callada, `B` recibe `+PONG` y después también se atiende a `A`.
- `partial-command-does-not-block`: `B` recibe su `ECHO` mientras el comando de `A` está a medio enviar; `A` recibe su respuesta al completarlo.
- `replies-go-to-their-connection`: cada cliente recibe solo sus propias respuestas, en su orden.
- `twenty-connections-at-once`: veinte conexiones abiertas se atienden de la última a la primera.
- `closing-one-client-keeps-others`: cerrar `B` deja funcionando a `A`, `C` y a una nueva `D`.
- `abrupt-disconnect-with-unread-replies`: un cliente que se va sin leer sus respuestas no tumba el servidor.
- `interleaved-partial-pipelines`: dos clientes intercalan pipelines y fragmentos, y cada uno recibe sus respuestas intactas.
