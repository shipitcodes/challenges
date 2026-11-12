## Snapshots en segundo plano y periódicos

`SAVE` funciona, pero detiene todo el servidor mientras escribe: con una base grande, cada cliente espera. Redis normalmente guarda con [BGSAVE](https://redis.io/docs/latest/commands/bgsave/ "Escribe un snapshot en segundo plano"), en segundo plano, y lo dispara por su cuenta mediante reglas `save`: «si hubo al menos N cambios en los últimos S segundos, toma un snapshot». En esta última etapa añades ambas cosas y tu servidor se convierte en el Redis prometido al inicio: un servidor TCP para muchos clientes, con expiración, transacciones y snapshots periódicos.

### Modelo mental: congelar los datos, escribir después

Un snapshot en segundo plano debe ser una foto **del instante en que llegó el comando**, aunque el archivo se escriba mientras los clientes siguen cambiando los datos. Redis lo logra con [fork](https://man7.org/linux/man-pages/man2/fork.2.html "Crea una copia del proceso; padre e hijo comparten las páginas de memoria hasta que uno escribe"): el proceso hijo ve la memoria congelada en ese momento y la escribe con calma. Sin `fork`, lo equivalente es **copiar** los datos (o codificar los bytes del snapshot) en el momento de `BGSAVE`, mientras ningún otro comando puede ejecutarse, y entregar esa copia a un [trabajo en segundo plano](ref:background-work "Ejecuta una tarea en paralelo con el resto del programa") que escribe el archivo.

Para saber cuándo guardar por su cuenta, el servidor lleva un **contador de cambios**: cada escritura le suma y un snapshot exitoso le resta los cambios que incluyó. Varias veces por segundo compara el contador y el tiempo desde el último snapshot con las reglas.

### El contrato

- `BGSAVE` responde `+Background saving started` de inmediato y escribe el snapshot en segundo plano, con el mismo formato y en el mismo lugar que `SAVE`. Los clientes siguen siendo atendidos mientras escribe.
- El snapshot contiene los datos **como estaban al ejecutarse `BGSAVE`**: las escrituras recibidas después no están en él.
- `--save "S N"` define una regla: cuando se acumulan al menos `N` cambios y pasan al menos `S` segundos desde el último snapshot exitoso (o desde que arrancó el servidor), se inicia automáticamente un snapshot en segundo plano. Varias reglas van en una sola cadena, `--save "3600 1 1 3"`, y basta con cualquiera de ellas. Sin `--save`, el servidor nunca guarda por su cuenta.
- Revisa las reglas al menos 10 veces por segundo. Las pruebas dejan al menos un segundo y medio de margen.
- Cada `SET` exitoso cuenta como un cambio; las pruebas solo cuentan `SET`s. (Como Redis, cuenta también los borrados, los elementos agregados o quitados de listas, los cambios de plazo y las claves vencidas.) Después de un snapshot exitoso, resta los cambios que incluyó para que la cuenta empiece de nuevo; los cambios que llegan mientras un `BGSAVE` escribe cuentan para el siguiente.
- Mientras corre un snapshot en segundo plano, Redis responde a otro `SAVE` o `BGSAVE` con `-ERR Background save already in progress`. Ese caso depende de los tiempos y no se evalúa.

La prueba `bgsave-is-point-in-time`:

```text
A> SET a 1
A< +OK\r\n
A> BGSAVE
A< +Background saving started\r\n
A> SET a 2
A< +OK\r\n
A> SET b new
A< +OK\r\n
-- sleep 1000
-- restart
A> GET a
A< $1\r\n1\r\n
A> EXISTS b
A< :0\r\n
```

`save-rule-triggers-snapshot`: con `--save "1 1"`, un cambio basta para guardar después de un segundo, sin ningún `SAVE`:

```text
-- restart --save "1 1"
A> SET a 1
A< +OK\r\n
-- sleep 3500
-- restart
A> GET a
A< $1\r\n1\r\n
```

`change-count-resets-after-save` revisa que el contador vuelva a empezar: después del snapshot automático, un solo `SET` no alcanza para la regla `"1 3"` y se pierde en la caída.

```text
-- restart --save "1 3"
A> SET a 1
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> SET c 3
A< +OK\r\n
-- sleep 3500
A> SET d 4
A< +OK\r\n
-- sleep 2500
-- restart
A> DBSIZE
A< :3\r\n
A> EXISTS d
A< :0\r\n
```

### Cómo implementarlo

- Divide tu `SAVE` en dos pasos: «codificar la base a bytes» y «escribir los bytes en un archivo temporal y renombrarlo». `BGSAVE` ejecuta el primer paso de inmediato y el segundo en segundo plano.
- Mantén una marca de «guardado en curso» y, cuando termine el trabajo en segundo plano, actualiza el contador y la hora del último snapshot. Hazlo con el mismo candado que los comandos, o desde el bucle de eventos.
- Interpreta `--save` como pares de enteros. Una cadena vacía significa que no hay reglas.
- Pon la revisión de reglas en el mismo ciclo periódico que la expiración activa: ya corre 10 veces por segundo.
- `restart` envía `SIGKILL`: una escritura en segundo plano interrumpida a la mitad no debe dañar el snapshot anterior. El archivo temporal más el renombrado de la etapa anterior ya lo garantizan.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
restart --save "1 2"
A: SET a 1
A: SET b 2
sleep 2500
restart
A: DBSIZE
A: BGSAVE
B: PING
EOF
```

Después del segundo `restart`, `DBSIZE` debería ser `:2`. A mano puedes arrancar tu servidor con `--save "5 1"`, escribir con `redis-cli`, esperar y mirar el archivo en `--dir`.

### Depuración

- `bgsave-is-point-in-time` devuelve `$1\r\n2\r\n`: el trabajo en segundo plano lee la base viva en lugar de una copia tomada al ejecutarse `BGSAVE`.
- `bgsave-replies-and-persists` excede el tiempo en `B`: `BGSAVE` escribe en primer plano y bloquea el servidor, o mantiene el candado mientras escribe.
- `save-rule-triggers-snapshot` no encuentra nada después del reinicio: las reglas nunca se revisan, no se interpretó `--save`, o el tiempo se mide desde el momento equivocado.
- `save-rule-needs-enough-changes` restaura claves después de dos `SET`: guardas cuando pasa el tiempo de cualquier regla, sin revisar su número de cambios.
- `change-count-resets-after-save` encuentra `d`: el contador no se redujo después del snapshot automático.

### Criterios de aceptación

- `bgsave-replies-and-persists`: `BGSAVE` responde de inmediato, otro cliente es atendido mientras tanto y los datos vuelven después de un reinicio.
- `bgsave-is-point-in-time`: `BGSAVE` guarda los datos como estaban al ejecutarse el comando.
- `save-rule-triggers-snapshot`: la regla `--save "1 1"` escribe un snapshot sin `SAVE`.
- `save-rule-needs-enough-changes`: con `--save "3600 1 1 3"`, dos cambios no se guardan y tres sí.
- `change-count-resets-after-save`: después de un snapshot automático la cuenta vuelve a empezar y un cambio posterior no se guarda.
