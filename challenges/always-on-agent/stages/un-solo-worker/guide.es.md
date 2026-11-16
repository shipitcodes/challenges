## Dos workers son demasiados

En producción, `butler work` lo lanza algo externo: un `cron` cada minuto, un webhook que recibe un mensaje. Tarde o temprano se lanzan dos a la vez: el `cron` dispara mientras la ejecución anterior sigue esperando al modelo. Si los dos atienden la misma bandeja, ambos toman el mismo evento, ambos responden y la persona recibe el mensaje dos veces. O uno sobrescribe lo que guardó el otro.

La regla del artículo es simple: **un solo worker activo por bandeja**. En esta etapa la garantizas con un candado de archivo, y además haces que el worker no se pierda los eventos que llegan mientras trabaja.

## El candado

- Antes de tocar la bandeja, `butler work` crea un archivo de candado dentro de `BUTLER_HOME` (por ejemplo `worker.lock`) con [creación exclusiva](ref:exclusive-create "Python: os.open con O_CREAT | O_EXCL · TypeScript: fs.openSync con la bandera 'wx'") y escribe adentro su PID.
- Si el archivo ya existe y el proceso de ese PID sigue vivo, otro worker está trabajando: escribe en stderr una línea que contenga `inbox busy` (por ejemplo `butler: inbox busy (worker 4242 is running)`), no imprimas nada en stdout, no toques la bandeja y termina con código **0**. Un `cron` que se encima con la ejecución anterior es normal, no un error.
- Para saber si un PID sigue vivo, envíale la [señal 0](ref:signal-zero "Python: os.kill(pid, 0) · TypeScript: process.kill(pid, 0)"): no le hace nada al proceso, solo falla si no existe. Un error de permisos significa que existe.
- Al terminar, por cualquier camino (bien, con una ejecución fallida o con un error), borra el candado. Usa `try`/`finally`.
- Valida el entorno antes de tomar el candado: un error de uso nunca deja un candado olvidado.

Un candado de un worker que murió sin borrarlo (el PID ya no existe) se resuelve en la siguiente etapa. Por ahora puedes tratarlo como ocupado.

## Eventos que llegan a mitad de una ejecución

Mientras el worker espera al modelo, `butler ingest` sigue registrando eventos: la bandeja no tiene candado para escribir, solo para atender. ¿Qué hace el worker con un evento que llega a mitad de una ejecución? El artículo menciona tres opciones: encolarlo para la siguiente ejecución, incluirlo en la actual o interrumpir y empezar de nuevo. Aquí eliges la primera:

- La ejecución en curso no cambia: su mensaje `user` ya se envió.
- Al terminar cada ejecución, el worker **vuelve a leer la bandeja** y sigue con el pendiente más antiguo. Solo termina cuando no queda ningún pendiente.

Volver a leer también te protege de un error clásico: si el worker guardara al final una copia de la bandeja que leyó al arrancar, borraría los eventos registrados mientras trabajaba.

## Retener al modelo falso

Para probar esto, el escenario necesita pausar al modelo justo mientras tu worker lo espera. El arnés ofrece tres ayudantes:

- `model-reply --hold` encola una respuesta que el modelo falso **retiene**: recibe la petición, la registra y no contesta hasta que se libere.
- `model-wait N` espera (hasta 10 segundos) a que llegue la petición número N.
- `model-release` libera las respuestas retenidas.

El escenario lanza el worker en segundo plano con su salida en archivos, espera la petición, hace lo que quiere probar y libera:

```sh
printf 'Hi' | butler ingest chat m1
model-reply --hold <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"send_message","arguments":"{\"text\":\"Hello!\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work > w1.out 2> w1.err &
pid=$!
model-wait 1
butler work
echo "second exit=$?"
model-requests messages 2
model-release
wait $pid || echo "worker exit=$?"
cat w1.out
butler outbox
```

Salida esperada:

```text
queued e1
second exit=0
request 2: not received
run s1 e1: sent m1
m1 pending "Hello!"
```

El segundo `butler work` no imprimió nada, no hizo ninguna petición (la petición 2 llegó después, del primer worker) y terminó con 0; en stderr dejó `inbox busy`. Así se ve un evento que llega a mitad de una ejecución, en la salida del worker:

```text
run s1 e1: sent m1
run s2 e2: nothing to send
```

`e2` llegó mientras el modelo retenía la primera petición, y el mismo worker lo atendió en una segunda ejecución antes de terminar.

## Pistas de implementación

- Para que nadie vea nunca un candado vacío, escribe tu PID y un salto de línea en un archivo temporal y [enlázalo](ref:link "Python: os.link · TypeScript: fs.linkSync") con el nombre del candado: el enlace es atómico y falla si el nombre ya existe. Borra el temporal después.
- Al borrar el candado, comprueba que sigue siendo tuyo (que contiene tu PID).
- Para volver a leer la bandeja, reutiliza la función que lista los eventos: cada vuelta del ciclo del worker parte de lo que hay en disco.

## Cómo probarlo localmente

Guarda el escenario de arriba en `/tmp/busy.sh` y ejecuta `sh harness/run.sh < /tmp/busy.sh`. Para ver el mensaje de ocupado, quita la redirección de stderr del primer worker o revisa `w1.err`. Después ejecuta `shipcode test`.

## Si una prueba falla

- `second-worker-exits-busy` muestra `request 2` del segundo worker o `run` dos veces: el candado no impide un segundo worker.
- `second-worker-exits-busy` muestra `second exit=1`: estar ocupado no es un error.
- `takes-events-that-arrive-mid-run` no muestra `run s2 e2`: vuelve a leer la bandeja al terminar cada ejecución.
- `ingest-while-busy` pierde `e2` al final: estás guardando una copia vieja de la bandeja.
- `releases-the-lock-at-exit` termina con `inbox busy`: borra el candado también cuando una ejecución falla.
- Una prueba se queda esperando hasta el tiempo límite: tu worker no termina, o el escenario espera una petición que nunca llega.

## Criterios de aceptación

- Un segundo worker sale con código 0 sin atender nada.
- Un evento que llega a mitad de una ejecución espera a la siguiente.
- Registrar eventos funciona mientras un worker atiende otros.
- Libera el candado al terminar, también tras un fallo.
- Mientras otro worker trabaja, los eventos nuevos quedan pendientes.
