## Borrados que algún día liberan espacio

Ya compactas L0 en niveles y bajas en cascada cuando un nivel se desborda, conservando cada tombstone ganador. Es correcto, pero las claves borradas nunca salen realmente del disco: una base en la que borras todo sigue guardando un tombstone por clave para siempre. Esta etapa agrega la regla que permite a la compactación **purgar** tombstones, y solo cuando es seguro.

## Cuándo puede irse un tombstone

Un tombstone existe para ocultar versiones anteriores de su clave. Esas versiones anteriores solo pueden vivir en niveles **más profundos** que el tombstone. Así que, cuando una fusión escribe su salida en el nivel `n`:

- Si **no existe ninguna tabla en un nivel más profundo que `n`**, nada abajo puede tener todavía la clave: descarta todo tombstone ganador. Las versiones anteriores que ocultaba ya no están, porque la fusión conserva solo la versión más reciente de cada clave.
- Si no, conserva el tombstone en la salida: un nivel más profundo puede tener todavía un valor que debe ocultar.

Si al descartar tombstones la salida queda **sin entradas**, no escribas ningún archivo; el nivel queda vacío. Los volcados nunca descartan tombstones: una tabla L0 siempre los conserva.

Descartar un tombstone demasiado pronto es el clásico error de _resurrección_: el tombstone desaparece y una búsqueda posterior encuentra el valor viejo en un nivel más profundo.

## Tres situaciones de las pruebas

**Nivel inferior.** Las claves `k01 … k15` y después `delete k01` producen cuatro volcados; la cuarta tabla contiene el tombstone. La fusión escribe L1, y no existe nada debajo de L1, así que el tombstone gana sobre `k01 = v01`, se descarta y L1 queda con 14 entradas:

```text
L1 000005.sst 14
end 1
not_found
```

**Datos debajo.** Primero 32 claves construyen `L2 000011.sst 32`. Después `delete k01` y 15 claves nuevas se fusionan en L1. Debajo existe L2 y tiene `k01`, así que el tombstone se conserva: `L1 000016.sst 16`, `L2 000011.sst 32`, y `get k01` responde `not_found` porque L1 se busca antes que L2.

**Llegar al fondo.** Cuando escrituras posteriores empujan esa tabla L1 hacia L2, L2 es el nivel más profundo: el tombstone y el `k01` viejo desaparecen juntos, y L2 termina con 62 entradas (32 + 15 + 16 − 1).

```mermaid
---
title: Descartar o conservar un tombstone ganador
---
flowchart LR
  win[la fusión elige un tombstone para la clave x] --> below{¿hay tablas más profundas que el nivel de salida?}
  below -- sí --> keep[escribir el tombstone]
  below -- no --> drop[descartarlo: no queda nada más viejo]
```

Borrar todas las claves y compactar no deja ninguna tabla: `tables` imprime `end 0` y el directorio contiene solo `wal.log`. Los tombstones de claves que nunca existieron se purgan igual.

## Cómo implementarlo

- Decide «¿esta salida es el fondo?» una vez por fusión, antes de escribir la salida, mirando los niveles de las tablas que no son entradas.
- Aplica el descarte después de elegir la versión más reciente, nunca antes: un put más nuevo que un tombstone debe sobrevivir a la fusión como valor.
- Maneja explícitamente la salida vacía: borra las entradas, no escribas nada y deja el nivel vacío.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 8 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
i=1
while [ $i -le 8 ]; do printf 'delete k%02d\n' $i; i=$((i+1)); done >> load
printf 'tables\nscan\n' >> load
kv data < load | grep -v '^ok$'
ls data
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- Una clave borrada vuelve tras una compactación posterior: descartaste un tombstone cuando todavía existía un nivel más profundo.
- Las cantidades de entradas salen una de más en el fondo: descartaste el tombstone pero conservaste el valor viejo que ocultaba.
- Aparece un archivo de tabla vacío: una salida con cero entradas no se escribe.
- Desaparece una clave escrita de nuevo: descartaste tombstones antes de elegir la versión más reciente de la clave.

## Criterios de aceptación

- Un tombstone que llega al nivel más profundo se elimina junto con el valor que oculta.
- Un tombstone se conserva mientras un nivel más antiguo pueda tener la clave.
- El tombstone conservado desaparece al fusionarse en el nivel inferior.
- Borrar todas las claves y compactar no deja tablas en disco.
- Los tombstones de claves que nunca existieron se purgan abajo.
- Un tombstone en L0 oculta un valor ya compactado en L1.
- Una clave escrita de nuevo después de purgarse se puede leer.
- Un put más reciente que un tombstone sobrevive a la fusión.
