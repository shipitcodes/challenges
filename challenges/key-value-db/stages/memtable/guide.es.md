## Prepararse para el disco

Ya tienes un motor durable: un WAL con checksums que, tras un fallo, se reproduce en un mapa en memoria. Un motor LSM no conserva ese mapa para siempre; cada cierto tiempo lo escribe en disco como un archivo **ordenado**. Esta etapa convierte tu mapa en una **memtable**: una estructura ordenada que además recuerda los borrados. La harás visible con un comando nuevo de inspección, `memtable`.

## Dos ideas

**Orden.** Las claves se mantienen ordenadas por sus bytes, comparados como valores sin signo, en orden lexicográfico: compara byte a byte y, cuando una clave es prefijo de la otra, la más corta va primero. No es orden alfabético ni de idioma:

```text
Zebra    0x5a primero: las mayúsculas son menores que las minúsculas
apple    0x61
éclair   0xc3 0xa9: los bytes UTF-8 de las letras acentuadas son grandes
```

**Tombstones.** Un `delete` ya no elimina la entrada: la reemplaza por un **tombstone**, una marca que dice «esta clave está borrada». En cuanto haya datos en disco, un borrado que simplemente olvidara la clave dejaría resurgir un valor viejo del disco. El tombstone se registra aunque la clave nunca haya existido (los borrados son escrituras ciegas), y un `put` posterior lo vuelve a convertir en valor.

La memtable guarda una **entrada** por clave distinta, sea valor o tombstone. Sobrescribir una clave reemplaza su entrada; no agrega otra.

## El comando `memtable`

`memtable` (sin argumentos) imprime cada entrada en orden de clave, una por línea, y luego `end <cantidad>`:

```text
value <clave> <valor>
tombstone <clave>
end <cantidad>
```

```sh
kv data <<'EOF'
put a 1
put b 2
delete a
memtable
get a
EOF
```

```text
ok
ok
ok
tombstone a
value b 2
end 2
not_found
```

`memtable now` (con cualquier argumento) responde `error bad arguments`. Una memtable vacía imprime solo `end 0`.

Reproducir el WAL debe reconstruir exactamente la misma memtable, con sus tombstones: un registro de delete reproducido se vuelve tombstone.

```sh
kv data <<'EOF'
put b 2
put a 1
delete c
EOF
kv data <<'EOF'
memtable
EOF
```

```text
ok
ok
ok
value a 1
value b 2
tombstone c
end 3
```

Ninguna prueba de esta etapa guarda más de tres claves distintas. La siguiente etapa escribe la memtable en disco en cuanto tiene cuatro entradas, y las pruebas están pensadas para seguir pasando entonces.

## Cómo implementarlo

- Una [estructura ordenada](ref:ordered-map "Mantiene las entradas ordenadas por clave conforme las insertas") de bytes de clave a «valor o tombstone» encaja de forma natural. En Rust, `BTreeMap<Vec<u8>, Option<Vec<u8>>>` (`None` como tombstone) ya ordena por bytes. En Go, conserva un slice ordenado (búsqueda binaria para encontrar dónde insertar) o una skip list, o un mapa cuyas claves ordenas cuando necesitas orden. La [comparación por bytes](ref:compare-bytes "Comparación lexicográfica de secuencias de bytes como valores sin signo") viene incluida: `bytes.Compare` o la comparación de `string` en Go, `Ord` sobre `[u8]` en Rust.
- Las memtables de producción suelen ser skip lists, porque permiten lectores concurrentes mientras un escritor inserta; cualquier estructura ordenada cumple el contrato aquí.
- `get` sobre un tombstone responde `not_found`, igual que antes.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put éclair 3
put apple 2
put Zebra 1
delete apple
memtable
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `apple` antes de `Zebra`: usas una comparación que ignora mayúsculas o depende del idioma.
- `a` después de `ab`: tu comparación no pone primero al prefijo.
- Una clave borrada no aparece en el listado: eliminaste la entrada en lugar de guardar un tombstone.
- Tras reiniciar desaparece el tombstone: reproducir un registro de delete también debe crear un tombstone.

## Criterios de aceptación

- `memtable` lista las entradas en orden de clave.
- Una memtable vacía imprime `end 0`.
- Varios put a la misma clave dejan una entrada con el último valor.
- `delete` reemplaza el valor por un tombstone.
- Borrar una clave ausente también registra un tombstone.
- Un put después de delete convierte el tombstone en valor.
- Las claves se ordenan por bytes sin signo, no por idioma.
- Una clave va antes que las claves más largas que empiezan con ella.
- Reproducir el WAL reconstruye valores y tombstones.
- `memtable` no recibe argumentos.
