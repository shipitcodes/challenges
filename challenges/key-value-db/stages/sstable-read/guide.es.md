## Confía, pero verifica

Ya vuelcas la memtable a SSTables y lees claves desde ellas. Hasta ahora has confiado en cada byte de esos archivos. Los discos, los sistemas de archivos y los bugs pueden dañar una tabla mucho después de escribirla, y un lector que confía en bytes dañados falla con una longitud absurda o, peor, devuelve un valor incorrecto como si fuera bueno. En esta etapa **validas cada tabla al arrancar** y **verificas cada bloque que lees**.

## Validación al arrancar

Cuando una sesión abre una tabla (cada `NNNNNN.sst` del directorio), revisa su footer antes de leer cualquier comando:

- el archivo tiene al menos 20 bytes;
- sus últimos 4 bytes son `LSM1`;
- offset del índice ≤ offset del filtro ≤ tamaño del archivo − 20.

Si alguna revisión falla, la tabla no se puede ni ubicar: escribe `error: corrupt table <nombre de archivo>` en stderr (por ejemplo `error: corrupt table 000001.sst`), no escribas nada en stdout y termina con código 1. Una prueba recorta una tabla en un byte y espera:

```sh
kv data <<'EOF' || echo "exit=$?"
get a
EOF
```

```text
exit=1
```

con `error: corrupt table 000001.sst` en stderr. El arranque lee solo los footers (y, en etapas posteriores, el índice y el filtro); **no** lee los bloques de datos.

## Verificación de cada bloque que lees

Cuando `get` lee un bloque de datos, verifícalo antes de confiar en cualquier entrada:

1. El bloque está dentro de la zona de datos: `offset + 8 ≤ offset del índice`, y la longitud de su contenido `P` cumple `offset + 8 + P ≤ offset del índice`.
2. La CRC-32 de los `P` bytes del contenido coincide con los 4 bytes que siguen al contenido.
3. Cada entrada cabe dentro del contenido (su cabecera y sus `K + V` bytes).

Si alguna revisión falla, responde `error corruption` a ese comando y continúa con el siguiente. El resto de la tabla, y el resto de la sesión, siguen funcionando:

```sh
kv data <<'EOF'
put a aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
put b bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
put c cccccccccccccccccccccccccccccc
put d dddddddddddddddddddddddddddddd
EOF
printf 'X' | dd of=data/000001.sst bs=1 seek=107 conv=notrunc 2>/dev/null
kv data <<'EOF'
get c
get a
get d
put e 5
get e
EOF
```

Cada entrada ocupa aquí 40 bytes, así que la tabla tiene dos bloques de 88 bytes: `[a, b]` en el offset 0 y `[c, d]` en el offset 88. El byte 107 está dentro del valor de `c`. Salida esperada:

```text
ok
ok
ok
ok
error corruption
value aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
error corruption
ok
value 5
```

La verificación es **perezosa**: solo revisas los bloques que realmente lees. Un bloque dañado que nunca tocas no impide abrir la base, y `tables` sigue listando la tabla. Así se comportan los motores reales (LevelDB y RocksDB verifican los checksums de bloque al leer): revisar todos los bloques al arrancar haría que abrir una base grande fuera tan lento como leerla entera.

## Errores en los dos canales

- El daño que descubres **al responder un comando** es una respuesta dentro de la sesión, `error corruption`; la sesión continúa.
- El daño que impide abrir la base es **fatal**: `error: …` en stderr y código de salida 1.

## Cómo implementarlo

- Compara cada longitud con el espacio que queda **antes** de tomar un rango. Una longitud dañada como `ff ff ff 7f` debe producir `error corruption`, no un pánico.
- Concentra «leer y verificar el bloque de este offset» en una función que devuelva las entradas decodificadas o un error de corrupción; los escaneos y la compactación la reutilizarán.
- Lee el footer desde el final del archivo: su posición es `tamaño − 20`.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
put d 4
EOF
n=$(( $(wc -c < data/000001.sst) - 1 ))
dd if=data/000001.sst of=cut bs=1 count=$n 2>/dev/null
mv cut data/000001.sst
kv data <<'EOF' || echo "exit=$?"
get a
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- El programa entra en pánico con un índice fuera de rango: usaste una longitud antes de revisarla.
- `get a` falla aunque solo está dañado el segundo bloque: verificas todos los bloques al abrir, o lees bloques que no necesitas.
- Las pruebas fatales fallan con código 0: validas el footer de forma perezosa; debe ocurrir antes del primer comando.
- Un checksum dañado pasa inadvertido: calculas la CRC sobre bytes equivocados (cubre solo el contenido, no el prefijo de longitud).

## Criterios de aceptación

- Un get que lee un bloque dañado responde `error corruption` y la sesión continúa.
- Se detecta un checksum de bloque dañado.
- Una longitud de bloque fuera de la zona de datos es corrupción, no un fallo.
- Abrir la base no exige que todos los bloques sean válidos.
- Una tabla a la que le falta su último byte detiene el arranque con código 1.
- Un footer sin el número mágico `LSM1` detiene el arranque.
- Una tabla más corta que su footer detiene el arranque.
- Las tablas bastan para responder aunque se borre el WAL.
- Un valor vacío se lee de vuelta desde una tabla.
- Claves antes, entre y después de las de la tabla no se encuentran.
