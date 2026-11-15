## TTL y expiración perezosa

Tu servidor guarda cadenas y listas con los tipos y errores de Redis. Los cachés, las sesiones y los candados necesitan claves que desaparezcan solas. En esta etapa las claves obtienen un **plazo**: añades [EXPIRE](https://redis.io/docs/latest/commands/expire/ "Fija un plazo a una clave, en segundos"), [PEXPIRE](https://redis.io/docs/latest/commands/pexpire/ "Fija un plazo a una clave, en milisegundos"), [TTL](https://redis.io/docs/latest/commands/ttl/ "Devuelve el tiempo de vida restante en segundos"), [PTTL](https://redis.io/docs/latest/commands/pttl/ "Devuelve el tiempo de vida restante en milisegundos"), [PERSIST](https://redis.io/docs/latest/commands/persist/ "Quita el plazo de una clave") y las opciones `EX`/`PX` de `SET`.

### Modelo mental: un plazo absoluto y una revisión en cada lectura

Guarda, junto a cada entrada, el **momento** en que vence como tiempo absoluto: milisegundos desde la época Unix ([el reloj del sistema](ref:unix-time "Hora actual en milisegundos desde 1970-01-01 UTC")), o «ninguno». No guardes «segundos restantes» ni descuentes con temporizadores: un solo número absoluto responde todas las preguntas y seguirá siendo válido después de un reinicio en las etapas de snapshots.

Una clave cuyo plazo ya pasó **ya no existe lógicamente**. Esta etapa implementa la _expiración perezosa_: antes de que un comando use una clave, revisa su plazo; si ya pasó, borra la clave en ese momento y continúa como si nunca hubiera existido. `GET` devuelve nulo, `EXISTS` 0, `TTL` -2, `LLEN` 0, `TYPE` none, y `SET … NX` puede crearla otra vez. La siguiente etapa añade la otra mitad: borrar las claves que nadie lee.

### El contrato

- `EXPIRE clave segundos` y `PEXPIRE clave milisegundos` fijan (o reemplazan) el plazo en _ahora + cantidad_. Responden `:1` si la clave existe y `:0` si no. Si la cantidad es 0 o negativa, el plazo ya pasó: la clave se borra de inmediato y la respuesta sigue siendo `:1`.
- `TTL clave` responde los segundos restantes y `PTTL clave` los milisegundos restantes. Ambos responden `:-2` si la clave no existe y `:-1` si no tiene plazo. `TTL` redondea al segundo **más cercano**, exactamente como Redis:

$$
\text{TTL} = \left\lfloor \frac{\text{ms restantes} + 500}{1000} \right\rfloor
$$

- `PERSIST clave` quita el plazo y responde `:1`; responde `:0` si la clave no existe o no tenía plazo.
- `SET clave valor EX segundos` y `SET clave valor PX milisegundos` guardan el valor con plazo. Un `SET` sin `EX`/`PX` **quita** cualquier plazo anterior. Las opciones no distinguen mayúsculas y se combinan con `NX`/`XX`.
- Errores, en este orden de revisión:
  - `EX` junto con `PX`, o `EX`/`PX` sin un valor después: `-ERR syntax error`.
  - Una cantidad que no es entera (en `EXPIRE`, `PEXPIRE`, `EX` o `PX`): `-ERR value is not an integer or out of range`.
  - `EX` o `PX` con 0 o un valor negativo: `-ERR invalid expire time in 'set' command`.
  - Ningún error escribe nada.
- Aridad: `ttl`, `pttl` y `persist` reciben una clave; `expire` y `pexpire` reciben una clave y una cantidad. Redis 7 también acepta las opciones `NX`, `XX`, `GT` y `LT` en `EXPIRE`; no forman parte de este proyecto.

La prueba `ttl-rounds-to-nearest-second` envía `SET` y `TTL` en pipeline para que no pase tiempo entre ellos: 2800 ms se redondean a 3 y 2300 ms a 2.

```text
A> SET a v PX 2800
A> TTL a
A< +OK\r\n
A< :3\r\n
A> SET b v PX 2300
A> TTL b
A< +OK\r\n
A< :2\r\n
```

`key-disappears-after-deadline` espera a que pase el plazo:

```text
A> SET k v
A< +OK\r\n
A> PEXPIRE k 800
A< :1\r\n
A> GET k
A< $1\r\nv\r\n
-- sleep 1600
A> GET k
A< $-1\r\n
A> TTL k
A< :-2\r\n
A> EXISTS k
A< :0\r\n
```

Los valores exactos en milisegundos dependen del reloj, así que las pruebas revisan `PTTL` con `range`: justo después de `EXPIRE k 100`, `PTTL` debe estar entre 99000 y 100000 y se imprime `(integer in 99000..100000)`. Cada prueba que depende del tiempo deja al menos medio segundo de margen.

### Cómo implementarlo

- Amplía tu función de búsqueda: si la entrada tiene plazo y `ahora >= plazo`, bórrala y devuelve «ausente». Todo comando que toca una clave pasa por esa función, así que la expiración perezosa cuesta una comparación.
- `DBSIZE` sigue contando lo que está guardado, incluidas las claves que vencieron pero nadie ha tocado. La siguiente etapa las hace desaparecer.
- Usa aritmética entera en milisegundos en todo momento; convierte los segundos de `EX` y `EXPIRE` multiplicando por 1000.
- Al interpretar `SET`, recorre primero todas las opciones para detectar errores de sintaxis y después valida la cantidad.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET k v EX 100
A: TTL k
range A 99000 100000 PTTL k
A: SET short v PX 300
sleep 600
A: GET short
A: SET k v EX 0
EOF
```

### Depuración

- `ttl-rounds-to-nearest-second` devuelve `:2` para 2800 ms: truncas en lugar de redondear. Para 2300 ms, `:3` significa que redondeas hacia arriba.
- `expire-sets-seconds` imprime `:99`: el mismo problema de redondeo, o guardaste el plazo en segundos y perdiste precisión.
- `set-clears-ttl` devuelve un `TTL` positivo: un `SET` sin opciones debe quitar el plazo anterior.
- `non-positive-expire-deletes` devuelve `:0` para `EXPIRE a 0`: la respuesta es `:1` porque la clave existía; después la clave ya no está.
- `expired-key-counts-as-missing` devuelve `$-1` para `SET … NX`: `NX` debe ver la clave vencida como ausente, así que revisa el plazo antes de revisar si existe.
- `invalid-expiry-arguments` termina con un `TTL` distinto de `-1`: un `SET` o `EXPIRE` inválido modificó la clave.

### Criterios de aceptación

- `ttl-without-expiry`: `TTL` y `PTTL` devuelven `-2` para claves ausentes y `-1` para claves sin plazo.
- `expire-sets-seconds`: `EXPIRE k 100` devuelve `:1`, `TTL` devuelve 100 y `PTTL` queda entre 99000 y 100000.
- `pexpire-sets-milliseconds`: `PEXPIRE k 50000` da un `TTL` de 50 y un `PTTL` entre 49000 y 50000.
- `expire-missing-key`: `EXPIRE` y `PEXPIRE` sobre una clave ausente devuelven `:0` y no la crean.
- `key-disappears-after-deadline`: después del plazo, `GET` devuelve nulo, `TTL` -2 y `EXISTS` 0.
- `set-with-ex-and-px`: `SET … EX`, `SET … PX` y `px` en minúsculas crean claves con plazo.
- `ttl-rounds-to-nearest-second`: 2800 ms informan 3 y 2300 ms informan 2.
- `set-clears-ttl`: un `SET` sin opciones quita el plazo anterior.
- `persist-removes-ttl`: `PERSIST` devuelve 1 cuando quita un plazo y 0 en otro caso.
- `expire-replaces-deadline`: cada `EXPIRE` nuevo reemplaza el plazo anterior.
- `non-positive-expire-deletes`: `EXPIRE a 0` y `PEXPIRE b -5` devuelven 1 y borran la clave.
- `invalid-expiry-arguments`: cantidades y combinaciones de opciones inválidas devuelven los errores de Redis y no cambian nada.
- `expiry-arity-errors`: `TTL`, `PTTL`, `EXPIRE`, `PEXPIRE` y `PERSIST` informan sus errores de aridad.
- `lists-can-expire`: una lista con plazo desaparece igual que una cadena.
- `expired-key-counts-as-missing`: `SET … NX` sobre una clave vencida la escribe otra vez, sin plazo.
