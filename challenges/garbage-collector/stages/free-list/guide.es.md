## Reutilizar los huecos

Ya tienes un recolector que deja bloques libres entre objetos vivos. Un recolector solo sirve si esos huecos se **reutilizan**: las siguientes asignaciones deben caer en ellos en lugar de crecer siempre al final. En esta etapa la política de asignación definida en la primera etapa se vuelve visible, y agregas una instrucción para inspeccionar la lista de libres.

## Primer ajuste con división

La regla no cambió desde la primera etapa; ahora hay varios bloques para elegir. La lista de libres está ordenada por dirección y, para asignar $S$ bytes:

1. Elige el **primer** bloque libre (el de dirección más baja) cuyo tamaño sea al menos $S$. Los bloques más grandes que estén más adelante no se consideran, aunque ajusten mejor.
2. Coloca el objeto al inicio de ese bloque.
3. Si el bloque medía $B > S$, el resto de $B - S$ bytes sigue libre a partir de $\text{dirección} + S$, justo después del objeto.
4. Si ningún bloque mide al menos $S$, el programa se detiene con `out of memory`.

Todo objeto ocupa al menos 16 bytes (cabecera más una palabra), así que **un resto de 8 bytes no puede alojar ningún objeto**. Queda como fragmento hasta que una recolección lo fusione con un vecino libre.

Es la política clásica de los asignadores que [dividen y fusionan bloques](https://sourceware.org/glibc/wiki/MallocInternals "glibc divide un bloque libre para atender una petición y fusiona bloques libres vecinos") (_split_ y _coalesce_). El barrido de la etapa anterior ya fusiona vecinos; el primer ajuste se encarga de dividir.

## La instrucción `free`

`free` imprime la lista de libres en orden de dirección en una sola línea:

```text
free: blocks=<n> bytes=<total> largest=<mayor> @<dirección>:<tamaño> ...
```

`blocks` es la cantidad de bloques libres, `bytes` su suma y `largest` el tamaño del mayor. Cada bloque sigue como ` @<dirección>:<tamaño>`. Sin memoria libre, la línea es `free: blocks=0 bytes=0 largest=0`.

## Fragmentación

La memoria libre puede ser abundante y aun así inútil. Una asignación falla cuando ningún bloque individual llega a $S$, aunque `bytes` sume más:

$$
\text{fragmentación} = 1 - \frac{\text{largest}}{\text{bytes}}
$$

Con tres huecos de 16 bytes, `bytes` es 48 pero `largest` es 16: fragmentación de 2/3, y un objeto de 24 bytes no cabe. El recolector no puede ayudar, porque los huecos no son contiguos; la última etapa, la compactación, resuelve justo esto.

## Ejemplos

Gana el hueco más bajo:

```text
heap 160
new r0 i
new r1 ii
new r2 i
new r3 ii
new r4 i
mov r1 nil
mov r3 nil
gc
free
new r5 ii
free
walk
```

```text
gc 1 full manual: marked=3/48 freed=2/48 used=48/160
free: blocks=3 bytes=112 largest=64 @16:24 @56:24 @96:64
free: blocks=2 bytes=88 largest=64 @56:24 @96:64
walk: used=72/160
  @0 record 16 [0]
  @16 record 24 [0, 0]
  @40 record 16 [0]
  @56 free 24
  @80 record 16 [0]
  @96 free 64
```

Bytes libres suficientes, pero ningún bloque bastante grande:

```text
heap 96
new r0 i
new r1 i
new r2 i
new r3 i
new r4 i
new r5 i
mov r0 nil
mov r2 nil
mov r4 nil
gc
free
new r0 ii
print r0
```

```text
gc 1 full manual: marked=3/48 freed=3/48 used=48/96
free: blocks=3 bytes=48 largest=16 @0:16 @32:16 @64:16
error: line 13: out of memory
```

## Cómo implementarlo

- Guarda los bloques libres en orden de dirección, en una lista aparte o escritos dentro de los propios bloques libres (el tamaño en la primera palabra). Con el orden por dirección, el primer ajuste es un recorrido lineal.
- Al dividir, actualiza el bloque en su lugar: su inicio avanza $S$ y su tamaño disminuye $S$. Si el tamaño llega a 0, quítalo de la lista.
- El barrido debe dejar la lista consistente con el heap: si llevas una lista aparte, reconstrúyela a partir de los tramos que cierra el barrido.

## Cómo probar localmente

```sh
printf 'heap 128\nnew r0 i\nnew r1 ii\nnew r2 i\nmov r1 nil\ngc\nnew r3 ii\nprint r3\nfree\n' | ./.shipcode/app
```

`r3` debe reutilizar la dirección `@16`.

## Pistas de depuración

- **El objeto nuevo va al final del heap:** sigues usando un puntero que solo avanza; recorre la lista de libres desde la dirección más baja.
- **El resto aparece antes del objeto:** el objeto siempre ocupa el inicio del bloque.
- **Desaparece un bloque de 8 bytes:** un fragmento sigue siendo memoria libre; debe aparecer en `walk` y en `free` hasta que se fusione.
- **Una asignación funciona con `largest` menor que el tamaño:** estás comparando contra el total libre en lugar de cada bloque.

## Criterios de aceptación

- Un bloque liberado se reutiliza en la misma dirección.
- El primer ajuste toma el hueco de dirección más baja que cabe.
- El primer ajuste salta los huecos demasiado pequeños.
- Asignar en un hueco mayor deja el resto justo después del objeto.
- Un resto de 8 bytes no puede alojar ningún objeto.
- Dos huecos fusionados alojan un objeto que ninguno cabría por separado.
- Bytes libres suficientes sin un bloque bastante grande es falta de memoria.
- La memoria se reutiliza en varias rondas de recolectar y asignar sin que el heap crezca.
- `free` describe correctamente un heap nuevo y un heap lleno.
