## Expiración activa

Con la expiración perezosa, una clave vencida desaparece en el momento en que alguien la toca. Pero un caché lleno de claves que nadie vuelve a leer las mantendría todas en memoria para siempre. Redis lo resuelve con un segundo mecanismo, la **expiración activa**: una tarea periódica que encuentra claves vencidas y las borra en segundo plano. En esta etapa la añades, y `DBSIZE`, que cuenta lo que realmente está guardado, permite que las pruebas la vean funcionar.

### Modelo mental: un ciclo de limpieza pequeño, muchas veces por segundo

Redis ejecuta su limpieza 10 veces por segundo. Cada ronda toma una muestra de hasta 20 claves **que tienen plazo**, borra las que vencieron y, si muchas estaban vencidas, repite de inmediato; además limita cuánto puede durar una ronda, para que los clientes nunca la esperen. Como solo las claves con plazo son candidatas, guárdalas en su propia colección, aparte del diccionario principal: las claves persistentes nunca se inspeccionan.

```mermaid
---
title: Una ronda de expiración activa
---
flowchart TD
  inicio[Cada 100 ms] --> muestra[Tomar claves que tienen plazo]
  muestra --> revisa{¿Ya venció?}
  revisa -- sí --> borra[Borrar la clave]
  revisa -- no --> deja[Dejarla]
  borra --> mas{¿Muchas vencidas y queda tiempo?}
  deja --> mas
  mas -- sí --> muestra
  mas -- no --> espera[Volver a atender clientes]
```

Hacen falta los dos mecanismos: la expiración activa mantiene la memoria bajo control y la perezosa garantiza que ningún comando vea jamás una clave vencida, incluso entre dos rondas.

### El contrato

- Una clave vencida desaparece de la base aunque ningún comando la lea: como máximo un segundo después de su plazo, `DBSIZE` ya no la cuenta. Las pruebas lo revisan al menos 1.4 segundos después del plazo, con hasta 50 claves.
- Solo se borran claves vencidas. Las claves sin plazo y las claves cuyo plazo todavía no llega se quedan.
- Solo cuenta el plazo actual. Una clave **no** se borra por un plazo viejo si, después, `PERSIST` lo quitó, un `SET` sin opciones reemplazó el valor, `PEXPIRE` lo movió más adelante, o la clave se borró y se creó de nuevo.
- Las listas expiran igual que las cadenas.
- Los clientes siguen siendo atendidos mientras corre la limpieza.

La prueba `unread-keys-are-removed` escribe diez claves con un plazo de 500 ms y, sin leer ninguna, mira `DBSIZE` antes y después:

```text
A> SET k01 v PX 500
…
A> SET k10 v PX 500
A> DBSIZE
A< +OK\r\n
…
A< :10\r\n
-- sleep 2000
A> DBSIZE
A< :0\r\n
```

(Los `…` representan las líneas de `k02` a `k09`, escritas igual.) Y `recreated-key-survives-old-deadline` muestra la trampa de los registros viejos:

```text
A> SET k v PX 400
A< +OK\r\n
A> DEL k
A< :1\r\n
A> SET k w
A< +OK\r\n
-- sleep 1000
A> DBSIZE
A< :1\r\n
A> GET k
A< $1\r\nw\r\n
```

### Cómo implementarlo

- Mantén un conjunto (o mapa) de las claves que tienen plazo en este momento. Agrega la clave cuando obtiene uno; quítala con `PERSIST`, con un `SET` sin opciones, con `DEL` y cuando la clave vence o una lista se vacía.
- En cada ronda revisa claves de ese conjunto y borra las vencidas. Con los tamaños de estas pruebas puedes revisarlas todas en cada ronda; el muestreo de Redis es lo que lo mantiene rápido con millones de claves.
- Si usas un montículo de mínimos ordenado por plazo, sus entradas pueden quedar viejas: antes de borrar, compara la entrada con el plazo **actual** de la clave.
- Con un bucle de eventos, calcula el tiempo máximo de tu espera (`select`/`poll`) para que despierte en la siguiente ronda. Con hilos, ejecuta el ciclo en su propio hilo o goroutine de fondo, toma el candado en cada ronda y suéltalo entre rondas.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET short v PX 300
A: SET long v EX 100
A: SET forever v
sleep 1500
A: DBSIZE
EOF
```

Debe imprimir `:2`. Con solo expiración perezosa imprime `:3`.

### Depuración

- `unread-keys-are-removed` sigue mostrando `:10`: no hay limpieza en segundo plano, o nunca se ejecuta (en un bucle de eventos, una espera sin tiempo máximo se bloquea para siempre cuando no hay tráfico).
- `many-keys-are-removed` deja algunas claves: cada ronda revisa muy pocas claves y nunca repite.
- `overwrite-cancels-expiry` o `recreated-key-survives-old-deadline` pierden la clave: un registro de plazo viejo la borró. Revisa el plazo actual antes de borrar.
- `only-expired-keys-are-removed` borra claves persistentes: el ciclo trata «sin plazo» como cero.
- Las pruebas exceden el tiempo mientras corre la limpieza: el ciclo mantiene ocupado el candado (o el bucle) demasiado tiempo; limita cada ronda.

### Criterios de aceptación

- `unread-keys-are-removed`: diez claves vencidas que nadie lee desaparecen de `DBSIZE`.
- `only-expired-keys-are-removed`: las claves vencidas desaparecen y se quedan las persistentes y las que tienen tiempo restante.
- `many-keys-are-removed`: cincuenta claves vencidas se borran todas sin leerlas.
- `expired-lists-are-removed`: una lista vencida también desaparece.
- `persist-cancels-expiry`: una clave que recibió `PERSIST` no se borra.
- `overwrite-cancels-expiry`: una clave sobrescrita con un `SET` sin opciones no se borra por su plazo anterior.
- `extended-deadline-is-respected`: se respeta un plazo movido más adelante con `PEXPIRE`.
- `recreated-key-survives-old-deadline`: una clave borrada y recreada no hereda el plazo anterior.
