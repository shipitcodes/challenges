## ¿Cuánto costó realmente esa escritura?

Tu motor está completo: un WAL durable, volcados a SSTables verificadas con índice disperso y filtro de Bloom, lecturas combinadas y escaneos, y una compactación por niveles que purga tombstones. La última pregunta es la que decide los presupuestos de disco en producción: **por cada byte que escribe el usuario, ¿cuántos bytes escribe el motor?** Esa proporción es la **amplificación de escritura**. En esta etapa cuentas cada byte que escribe tu motor y lo reportas.

## Los contadores

Cinco nombres nuevos para `stat`, todos por sesión (empiezan en 0 en cada proceso nuevo):

- `user_bytes`: por cada `put` exitoso, longitud de la clave + longitud del valor; por cada `delete` exitoso, longitud de la clave.
- `wal_bytes`: el tamaño de cada registro agregado a `wal.log` (`13 + K + V`).
- `flush_bytes`: el tamaño de cada archivo de tabla escrito por un volcado.
- `compaction_bytes`: el tamaño de cada archivo de tabla escrito por una compactación, incluidas las salidas intermedias de una cascada.
- `write_amplification`: la proporción siguiente.

$$
\text{WA} = \frac{\text{wal\_bytes} + \text{flush\_bytes} + \text{compaction\_bytes}}{\text{user\_bytes}}
$$

Imprímela con exactamente dos decimales, **truncada** (no redondeada), con aritmética entera para que todos los lenguajes coincidan: calcula `q = (wal_bytes + flush_bytes + compaction_bytes) × 100 / user_bytes` con división entera e imprime `q / 100`, un punto y `q mod 100` con dos dígitos. Si `user_bytes` es 0, imprime `0.00`. Las lecturas, los comandos rechazados y el recorte del WAL que hace la recuperación no cuentan nada.

## Un ejemplo

```sh
kv data <<'EOF'
put a 1
put b 22
put c 333
put d 4444
stat user_bytes
stat wal_bytes
stat flush_bytes
stat compaction_bytes
stat write_amplification
EOF
echo "000001.sst=$(( $(wc -c < data/000001.sst) ))"
```

Los cuatro put llevan 14 bytes de usuario y agregan `15 + 16 + 17 + 18 = 66` bytes al WAL; el cuarto vuelca una tabla de 104 bytes. Así, `q = (66 + 104 + 0) × 100 / 14 = 1214`:

```text
ok
ok
ok
ok
user_bytes 14
wal_bytes 66
flush_bytes 104
compaction_bytes 0
write_amplification 12.14
000001.sst=104
```

Con valores pequeños la proporción parece terrible: cada escritura de 2 bytes paga 13 bytes de cabecera en el WAL más su parte del bloque, el índice, el filtro y el footer. Los motores reales usan valores de kilobytes y memtables de megabytes, pero la forma del costo es la misma.

## A dónde van los bytes

Con 96 claves distintas `k01 … k96` y valores de 3 bytes, la sesión escribe:

```chart
type: bar
title: Bytes escritos por 96 put
unit: bytes
datos del usuario: 576
WAL: 1824
volcados: 2784
compactación: 9439
```

La compactación domina: cada entrada se reescribe cuando L0 se fusiona en L1, otra vez cuando L1 baja en cascada a L2 y otra más al llegar a L3. Con niveles, cada nivel que cruza una entrada cuesta aproximadamente una reescritura más, por eso la amplificación de escritura crece con la cantidad de niveles. Las cargas con muchas sobrescrituras se comportan distinto: si las mismas 4 claves se escriben 64 veces, la compactación conserva solo 4 entradas y escribe muy poco.

Este es el clásico compromiso LSM. Los niveles (una secuencia por nivel, como aquí) mantienen baratas las lecturas y amplifican las escrituras; el _tiering_ (varias secuencias por nivel, como la compactación por tamaños de Cassandra) escribe menos y lee más. RocksDB expone estos contadores por la misma razón por la que tú acabas de hacerlo: para ajustar el tamaño de la memtable, la proporción entre niveles y el estilo de compactación frente a cargas reales.

## Cómo implementarlo

- Incrementa los contadores en el único lugar donde se escribe cada tipo de byte: el registro del WAL, el volcado y la salida de la compactación.
- Cuenta los tamaños de archivo con los bytes que realmente escribiste, no con una estimación.
- Usa enteros de 64 bits; multiplica antes de dividir.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
i=1
while [ $i -le 64 ]; do printf 'put k%d v%02d\n' $(( i % 4 )) $i; i=$((i+1)); done > load
printf 'stat compaction_bytes\nstat write_amplification\ntables\n' >> load
kv data < load | grep -v '^ok$'
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `flush_bytes` no coincide con `wc -c` de la tabla: contaste entradas o solo los bloques de datos.
- `compaction_bytes` sale demasiado bajo tras una cascada: cuenta cada salida de compactación, incluida la tabla L1 que se fusiona de inmediato en L2.
- `12.15` en lugar de `12.14`: redondeaste; la proporción se trunca con aritmética entera.
- Los contadores no están en cero en una sesión nueva: son por proceso y no deben guardarse.

## Criterios de aceptación

- `user_bytes` cuenta bytes de clave y valor; `wal_bytes` cuenta registros completos.
- `flush_bytes` coincide con el tamaño de la tabla volcada.
- `compaction_bytes` coincide con el tamaño de la salida de la compactación.
- Una sesión sin escrituras reporta cero y `0.00`.
- Los contadores de bytes empiezan en cero en cada sesión.
- Los comandos rechazados y las lecturas no escriben ni cuentan nada.
- Las cascadas entre niveles reescriben datos y elevan la amplificación.
- Sobrescribir las mismas claves mantiene pequeña la salida de compactación.
- Una carga mixta sobrevive a una cola de WAL rota y reporta un estado consistente.
