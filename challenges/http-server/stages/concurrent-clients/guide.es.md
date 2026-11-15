## Clientes concurrentes

Tu servidor ya cumple todo el contrato de HTTP de este proyecto, pero atiende a un cliente cada vez: mientras espera los bytes de uno, los demás esperan en la cola de `listen`. Basta un cliente lento, o uno que se conecta y no dice nada, para congelar el servidor entero. En esta etapa haces que cada conexión avance por su cuenta.

### Modelo mental: el bloqueo está en la lectura

En tu ciclo actual, `accept` devuelve la conexión A y te quedas leyendo de A. Si A envía media petición y se calla, la lectura no vuelve y nunca llegas al siguiente `accept`, aunque B ya esté conectado con su petición completa. Para atender a B mientras A está inactivo, cada conexión necesita su propio hilo de ejecución, o un mecanismo que te avise de qué conexión tiene datos.

```mermaid
---
title: Un cliente lento con un servidor secuencial y con uno concurrente
---
sequenceDiagram
  participant A as Cliente A (lento)
  participant S as Servidor
  participant B as Cliente B
  A->>S: GET /echo/a HTTP/1.1 (a medias)
  B->>S: GET /echo/b (completa)
  Note over S: secuencial: sigue esperando a A y B no recibe nada
  S-->>B: concurrente: 200 b
  A->>S: resto de la petición
  S-->>A: 200 a
```

Hay tres modelos habituales; las pruebas aceptan cualquiera:

| Modelo               | Idea                                                                                                                                                                       | A tener en cuenta                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Un hilo por conexión | Después de `accept`, lanzas un hilo (o goroutine) que atiende esa conexión de principio a fin.                                                                             | El más sencillo. Cada conexión inactiva ocupa un hilo.              |
| Pool de hilos        | Un número fijo de hilos toma conexiones de una cola.                                                                                                                       | Limita recursos, pero N conexiones inactivas bloquean un pool de N. |
| E/S no bloqueante    | Un solo hilo usa [poll](ref:poll "Espera hasta que alguno de varios sockets esté listo para leer o escribir") (o `select`, `epoll`) y una máquina de estados por conexión. | Escala mejor, pero tu lectura incremental tiene que poder pausarse. |

En Go, una goroutine por conexión es lo idiomático y barato. En Python, Rust y C, un hilo por conexión es la opción más directa ([hilos](ref:threads "Crea hilos de ejecución que se ejecutan a la vez dentro del mismo proceso")).

### El contrato de esta etapa

1. Un cliente conectado que no envía nada, o que envió una petición o un cuerpo incompletos, no impide atender a los demás.
2. El servidor mantiene al menos **16 conexiones abiertas a la vez**, cada una con su petición a medias, y responde a cada una en cuanto se completa, en cualquier orden. Si usas un pool, que tenga al menos 16 hilos.
3. Cada conexión tiene su propio estado: su búfer, su petición y su respuesta. Dos clientes que alternan fragmentos reciben cada uno la respuesta a **su** petición.
4. El estado compartido (las notas de la API) es uno solo para todo el servidor: una nota creada desde una conexión es visible desde cualquier otra, incluidas las que ya estaban conectadas. Protege los accesos con un [mutex](ref:mutex "Un candado que garantiza que solo un hilo a la vez ejecuta una sección de código") para que dos `POST` simultáneos nunca reciban el mismo id.

Las respuestas no cambian: todo lo que aprendiste en las etapas anteriores sigue igual, y por ahora cada respuesta sigue cerrando su conexión.

### Ejemplo

A se conecta y se queda callado; B recibe su respuesta; después A envía su petición:

```text
start
connect a
connect b
send b "GET /echo/b HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv b eof
send a "GET /echo/a HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Con un servidor secuencial, `recv b eof` no recibe nada durante 5 s y la transcripción termina en `b timeout`, con un error del arnés en stderr. Con un servidor concurrente, B recibe `b` y luego A recibe `a`.

### Pistas de implementación

- El socket de escucha sigue en el hilo principal: `accept` en un ciclo y, por cada conexión, entrega el trabajo a un hilo nuevo o a la cola del pool. El hilo principal vuelve a `accept` de inmediato.
- Mueve a la función de la conexión todo lo que antes vivía dentro del ciclo: el búfer, la lectura de la petición, la respuesta y el cierre. Nada de eso puede ser global.
- Un error o una excepción en un hilo no debe tumbar el servidor: atrápalo en la función de la conexión y cierra solo esa conexión.
- En C, crea los hilos con `pthread_create` y libéralos con `pthread_detach`; pasa el descriptor del socket en memoria propia de cada hilo, no en una variable que el siguiente `accept` sobrescribe.
- Mantén el mutex solo mientras lees o modificas las notas, no mientras escribes en el socket.

### Cómo probar localmente

Abre una conexión lenta en una terminal y prueba con curl en otra:

```sh
python3 -c "import socket,time; s=socket.create_connection(('127.0.0.1',8080)); time.sleep(30)"
curl -i http://127.0.0.1:8080/echo/sigo-vivo
```

(Cualquier programa que abra una conexión y espere sirve; también puedes ejecutar el escenario de la prueba con el comando `run` del README.)

### Si algo falla

- **`b timeout`**: el servidor sigue bloqueado en la conexión A. Revisa que `accept` vuelva enseguida después de entregar la conexión a otro hilo.
- **Las respuestas se cruzan (`from-a` llega a B)**: hay un búfer o una variable de petición compartidos entre conexiones.
- **Con 16 clientes, los últimos hacen `timeout`**: tu pool tiene menos de 16 hilos o tu cola de `listen` es muy pequeña.
- **`404` al leer una nota recién creada desde otra conexión**: cada hilo tiene su propia lista de notas; debe haber una sola.
- **Fallos que aparecen y desaparecen**: acceso sin mutex a estado compartido, o una variable de la conexión que en realidad es global.

### Criterios de aceptación

- Atiende a B mientras A está conectado sin enviar nada.
- Atiende a B mientras A tiene la petición a medias.
- Atiende a B mientras el cuerpo de A está incompleto.
- Dos clientes que alternan fragmentos reciben cada uno su propia respuesta.
- Mantiene 16 clientes a medias y los atiende en orden inverso.
- Una nota creada por un cliente es visible para los clientes ya conectados.
