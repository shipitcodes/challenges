## El precio de escribir rápido

Ya tienes un camino de lectura completo: memtable, tablas en orden de búsqueda, filtros de Bloom, índice disperso y escaneos por rango. Pero cada volcado agrega una tabla y nada elimina ninguna. Las búsquedas de claves ausentes se vuelven más lentas con cada tabla, los valores sobrescritos siguen ocupando disco y el arranque abre cada vez más archivos. La **compactación** paga esa deuda: fusiona tablas en menos tablas más grandes y conserva solo la versión más reciente de cada clave. Esta etapa implementa una compactación **por niveles** determinista.

## Niveles

- **L0** guarda las tablas que producen los volcados. Sus rangos de claves pueden traslaparse.
- Cada nivel más profundo, **L1, L2, …**, guarda como mucho **una** tabla: una sola secuencia ordenada de claves. Un número de nivel menor son datos más nuevos.
- Capacidad, contada en entradas (tombstones incluidos): L1 guarda hasta 16, y cada nivel guarda 4 veces más que el anterior: 16, 64, 256…

## Cuándo se compacta

La compactación solo la dispara un volcado, dentro del mismo comando:

1. Después de un volcado, si L0 tiene **4 tablas**, fusiona todas las tablas L0 y la tabla L1 (si existe) en una nueva tabla **L1**.
2. Después, empezando con `n = 1`: mientras el nivel `n` tenga **más** entradas que su capacidad, fusiona la tabla del nivel `n` y la del nivel `n + 1` (si existe) en una nueva tabla del nivel `n + 1`, y sigue con `n + 1`.
3. Solo entonces el comando responde `ok`.

Cada salida se escribe exactamente como un volcado (bloques ordenados, índice, filtro, footer con su nivel; archivo temporal, sincronización, renombrado) y toma el siguiente id de tabla. Cuando la salida ya está en su lugar, borra los archivos de entrada. Escribir primero y borrar después mantiene la base legible si el proceso muere en medio: los datos simplemente existen dos veces.

### La regla de fusión

Para cada clave, conserva **solo la versión más reciente** entre las entradas: una tabla L0 con id mayor gana a una con id menor, cualquier tabla L0 gana a L1, y el nivel `n` gana al nivel `n + 1`. La salida contiene a los ganadores en orden de clave. En esta etapa conserva en la salida los tombstones ganadores; la siguiente etapa decide cuándo pueden irse.

## Un ejemplo completo

Dieciséis claves distintas `k01 … k16` (cuatro por volcado) producen `000001.sst … 000004.sst`; el cuarto volcado dispara la fusión en `000005.sst`:

```sh
i=1
while [ $i -le 16 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
printf 'tables\n' >> load
kv data < load | grep -v '^ok$'
ls data
```

```text
L1 000005.sst 16
end 1
000005.sst
wal.log
```

Otras dieciséis claves `k17 … k32` producen `000006 … 000009`. Su fusión con L1 escribe `000010.sst` en L1 con 32 entradas, que supera 16, así que L1 y el L2 (vacío) se fusionan en `000011.sst` en L2. `tables` muestra solo `L2 000011.sst 32`. Las siguientes 16 claves vuelven a llenar L1; tras 64 claves L2 tiene 64 entradas; la fusión que dejaría 96 entradas en L2 las empuja a L3.

```mermaid
---
title: Cascada de compactación
---
flowchart TD
  f[un volcado crea la 4.ª tabla L0] --> m1[fusionar todo L0 + L1 en una nueva tabla L1]
  m1 --> c1{¿L1 supera 16 entradas?}
  c1 -- no --> done[responder ok]
  c1 -- sí --> m2[fusionar L1 + L2 en una nueva tabla L2]
  m2 --> c2{¿L2 supera 64 entradas?}
  c2 -- no --> done
  c2 -- sí --> m3[fusionar L2 + L3 en una nueva tabla L3]
```

Los niveles deben sobrevivir a los reinicios: salen del footer de cada tabla. El orden de búsqueda de la etapa merged-reads (L0 de la más nueva a la más vieja, luego L1, L2…) ya cubre los niveles profundos.

## Por qué aquí la compactación es síncrona

Motores de producción como LevelDB y RocksDB compactan en **hilos en segundo plano**, para que una escritura no espere megabytes de fusión. Eso requiere maquinaria que este proyecto no evalúa: una vista consistente del conjunto de tablas para lectores concurrentes, contadores de referencias para no borrar archivos mientras se leen y frenos de escritura cuando L0 crece más rápido de lo que la compactación lo vacía. Aquí la compactación corre **dentro del comando que la disparó** y termina antes de que ese comando responda, lo que vuelve deterministas cada listado de `tables` y cada conteo de bytes. Si quieres experimentar con un hilo en segundo plano, el comportamiento observable debe ser el mismo: espera a que termine la compactación antes de la siguiente mutación, antes de `tables`, de `stat` y del final de la sesión.

## Cómo implementarlo

- Reutiliza el codificador de tablas del volcado: una salida de compactación es solo una tabla construida con entradas fusionadas.
- Para leer las entradas, recorre cada bloque de cada tabla a través del índice (verificando los bloques como siempre).
- Fusiona las entradas en orden de búsqueda (la más nueva primero) y conserva la primera versión de cada clave que encuentres; o aplícalas de la más vieja a la más nueva sobre un mapa ordenado.
- Actualiza la lista de tablas en memoria antes de borrar archivos, para que ninguna búsqueda apunte a una tabla borrada.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 32 ]; do printf 'put k%02d v%02d\n' $i $i; i=$((i+1)); done > load
printf 'tables\nget k01\nget k32\n' >> load
kv data < load | grep -v '^ok$'
ls data
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- L1 termina con menos claves de las esperadas: no incluiste la tabla L1 en la fusión de L0.
- Reaparecen valores viejos tras compactar: fusionaste las entradas con un orden de antigüedad equivocado.
- Quedan archivos viejos en `ls`: no borraste las entradas o quedó un archivo temporal.
- Ids inesperados: cada salida, incluida una tabla L1 intermedia que se fusiona de inmediato en L2, toma el siguiente id.
- La cascada se detiene demasiado pronto o demasiado tarde: las capacidades se cuentan en entradas y la condición es «más que», no «al menos».

## Criterios de aceptación

- La cuarta tabla L0 dispara una fusión en una tabla L1 y borra las de entrada.
- Tres tablas L0 no disparan la compactación.
- Las claves duplicadas conservan solo su versión más reciente.
- Todas las claves siguen legibles tras compactar y reiniciar.
- Una tabla L0 nueva gana sobre la tabla L1 compactada.
- Una tabla L1 con más de 16 entradas se fusiona en L2.
- Después de una cascada, la siguiente compactación vuelve a llenar L1.
- L2 guarda hasta 64 entradas antes de pasar a L3.
- Los niveles se recuperan de los footers de las tablas.
