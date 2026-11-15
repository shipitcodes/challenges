## Lo que deja un fallo

Ya reproduces `wal.log` al arrancar, suponiendo que cada byte está intacto. Un fallo real no respeta los límites de los registros: el proceso (o la máquina) puede morir a mitad de una escritura y dejar un **registro roto** al final del log, y un disco dañado puede alterar bytes. El checksum que ya escribes es la forma de notarlo. En esta etapa las pruebas dañan el log entre sesiones con [dd](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/dd.html "Copia una cantidad de bytes de un archivo a otro; conv=notrunc sobrescribe en su lugar") y esperan que tu siguiente sesión recupere el prefijo válido más largo.

```sh
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
dd if=data/wal.log of=cut bs=1 count=44 2>/dev/null
mv cut data/wal.log
kv data <<'EOF'
get a
get b
get c
EOF
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
```

Los tres registros ocupan 15 bytes cada uno, así que conservar 44 bytes rompe el último. Salida esperada (las tres primeras líneas son los `ok` de la primera sesión):

```text
ok
ok
ok
value 1
value 2
not_found
wal.log=30
```

## ¿Cuándo es válido un registro?

Lee los registros desde el offset 0. En una posición `p`, el registro es **válido** solo si se cumple todo esto:

1. Quedan al menos 13 bytes (la cabecera fija).
2. `K + V` no supera los bytes que quedan después de la cabecera. Calcúlalo con enteros de 64 bits: una longitud dañada puede acercarse a 2³², y dos de ellas pueden desbordar 32 bits.
3. La CRC-32 de los bytes `p+4 … p+13+K+V` coincide con el checksum guardado.
4. El tipo es 1 o 2.

## Recuperación: detenerse en el primer registro inválido

La reproducción aplica los registros válidos en orden y **se detiene en el primero inválido**. Todo lo que sigue se descarta, aunque los bytes posteriores formen registros intactos. Después, antes de leer cualquier comando, **recorta `wal.log` hasta el final del último registro válido**. La recuperación es silenciosa: no imprime nada y la sesión continúa con normalidad, también cuando la sesión solo lee.

A esta política se le llama _recuperación a un punto en el tiempo_ (RocksDB la ofrece como uno de sus [modos de recuperación del WAL](https://github.com/facebook/rocksdb/wiki/WAL-Recovery-Modes "Opciones de RocksDB para tratar registros del WAL dañados o rotos")). Detenerse es la opción honesta: después de un registro dañado no puedes confiar en sus longitudes para encontrar el siguiente, y saltar un hueco aplicaría escrituras posteriores sin una anterior, un estado que nunca existió.

### Por qué importa recortar

Imagina que reproduces bien pero dejas los bytes rotos en su lugar. El siguiente `put` se agrega **después de la basura**; en el próximo reinicio la reproducción vuelve a detenerse en la basura y la escritura nueva, ya confirmada, se pierde. Recortar primero garantiza que los registros nuevos siempre siguen a datos válidos:

```text
antes:     [put a 1][put b 2][put c|        44 bytes, cola rota
recuperar: [put a 1][put b 2]               recortado a 30
agregar:   [put a 1][put b 2][put d 4]      45 bytes, todos válidos
```

## Los casos que arman las pruebas

Con tres registros de 15 bytes en los offsets 0, 15 y 30 (campos: checksum `+0`, tipo `+4`, longitud de clave `+5`, longitud de valor `+9`, clave `+13`, valor `+14`):

- Recortado a 44 o 35 bytes: la cola está incompleta, así que se pierde `c`.
- Byte 44 (el valor de `c`) sobrescrito: el registro está completo, pero falla su checksum.
- Byte 29 (el valor de `b`) sobrescrito: la reproducción se detiene en `b`, así que también se pierde `c`, aunque sus bytes estén intactos. El log termina en 15 bytes.
- Bytes 35–38 en `ff ff ff ff`: la longitud de clave de `c` dice ocupar unos 4 GB. Trátalo como incompleto; nunca reserves un búfer a partir de una longitud sin verificar.
- Un log cuyos 7 bytes son `garbage`: ningún registro válido, base vacía y log recortado a 0.
- Un registro con checksum correcto pero tipo 9 detiene la reproducción.
- Un `delete` roto: el borrado nunca ocurrió, así que el valor anterior sigue ahí.

## Cómo implementarlo

- Haz que la reproducción devuelva el offset donde se detuvo; [recortar](ref:truncate "Cambia el tamaño de un archivo y descarta los bytes posteriores al nuevo final") es entonces una sola llamada: `File.Truncate` en Go, `File::set_len` en Rust.
- Después de recortar, asegúrate de que tu siguiente escritura caiga en el nuevo final del archivo.
- Deja la verificación de validez en una función: las pruebas de todas las etapas siguientes la seguirán ejercitando.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put a 1
put b 2
put c 3
EOF
printf 'X' | dd of=data/wal.log bs=1 seek=29 conv=notrunc 2>/dev/null
kv data <<'EOF'
get a
get c
put d 4
EOF
kv data <<'EOF'
get d
EOF
echo "wal.log=$(( $(wc -c < data/wal.log) ))"
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- El programa falla o se queda sin memoria con una longitud dañada: revisa el tamaño restante antes de tomar un rango o reservar memoria.
- Una escritura posterior a la recuperación desaparece en el siguiente reinicio: no recortaste, o recortaste pero seguiste escribiendo en el offset viejo.
- `c` sobrevive cuando `b` está dañado: saltas registros malos en lugar de detenerte.
- Falla la revisión del tamaño en una sesión de solo lectura: el recorte debe ocurrir al arrancar, no solo al escribir.

## Criterios de aceptación

- Un registro al que le falta su último byte se descarta y el WAL se recorta.
- Una cabecera de registro incompleta se descarta.
- Un registro completo con checksum incorrecto se descarta.
- La reproducción se detiene en el primer registro inválido aunque los siguientes estén intactos.
- Las escrituras posteriores a la recuperación no quedan ocultas tras los bytes descartados.
- Un WAL sin registros válidos recupera una base vacía.
- Una longitud imposible se trata como registro incompleto.
- Un registro con checksum válido pero tipo desconocido detiene la reproducción.
- Un delete incompleto deja el valor anterior.
- Las sesiones de solo lectura tras recuperar conservan el mismo estado.
