## Eliminar los huecos

Ya tienes un recolector completo: marca, barre, reutiliza huecos, se dispara solo y separa generaciones. Queda un problema, que ya viste en la etapa de lista de libres: la memoria libre puede quedar partida en huecos demasiado pequeños, y una asignación falla aunque sobren bytes libres. La **compactación** lo resuelve juntando los objetos vivos al inicio del heap para que toda la memoria libre forme un solo bloque, como hace el [recolector de .NET](https://learn.microsoft.com/es-mx/dotnet/standard/garbage-collection/fundamentals "Después de marcar, .NET compacta los objetos supervivientes y actualiza todas las referencias a ellos").

Mover un objeto es la parte peligrosa: cada referencia a él, en registros, en la pila y en campos de otros objetos, debe cambiar a la dirección nueva, y no se puede olvidar ninguna.

## La instrucción `compact`

`compact` es una recolección completa que además mueve objetos:

1. **Marca** desde las raíces, como `gc`.
2. **Asigna direcciones nuevas.** Los objetos vivos, **en su orden actual de dirección**, reciben direcciones consecutivas a partir de `@0`; cada uno conserva su tamaño. Es una compactación _deslizante_: el orden relativo nunca cambia.
3. **Actualiza cada referencia**: las de los registros, las de las ranuras de la pila y los campos puntero de los objetos vivos. `nil` sigue siendo `nil`; los enteros no cambian, aunque parezcan direcciones.
4. **Mueve** cada objeto a su dirección nueva con todo su contenido: cabecera, campos y bytes de las cadenas. La basura desaparece.
5. Toda la memoria restante queda como **un solo bloque libre** al final (ninguno si el heap está lleno).

En modo generacional, `compact` sigue siendo una recolección completa: los jóvenes supervivientes envejecen y pueden promoverse, y el conjunto recordado se reconstruye con las direcciones nuevas.

Su línea agrega `moved=`, los objetos cuya dirección cambió y la suma de sus tamaños:

```text
gc <n> compact manual: marked=<objetos>/<bytes> freed=<objetos>/<bytes> moved=<objetos>/<bytes> used=<usados>/<heap>
```

En modo generacional aparece `promoted=<objetos>` antes de `moved=`. `compact` cuenta como una recolección más en `stats` y nunca se ejecuta automáticamente.

```mermaid
---
title: Compactación deslizante
---
flowchart LR
  subgraph before["Antes"]
    direction LR
    a0["@0 r0"] --- a1["@16 basura"] --- a2["@40 r2"] --- a3["@56 basura"] --- a4["@80 r4"] --- a5["@96 libre"]
  end
  subgraph after["Después"]
    direction LR
    b0["@0 r0"] --- b1["@16 r2"] --- b2["@32 r4"] --- b3["@48 libre"]
  end
  before --> after
```

## Ejemplo

```text
heap 160
new r0 i
new r1 ii
new r2 i
new r3 ii
new r4 i
mov r1 nil
mov r3 nil
roots
compact
walk
roots
```

```text
roots: r0=@0 r2=@40 r4=@80
gc 1 compact manual: marked=3/48 freed=2/48 moved=2/32 used=48/160
walk: used=48/160
  @0 record 16 [0]
  @16 record 16 [0]
  @32 record 16 [0]
  @48 free 112
roots: r0=@0 r2=@16 r4=@32
```

`@0` no se mueve, así que `moved` solo cuenta a los otros dos. Los campos puntero siguen a los objetos:

```text
heap 256
new r0 pi
new r5 ii
new r1 pi
store r0.0 r1
store r0.1 1
new r5 ii
new r2 pi
store r1.0 r2
store r1.1 2
store r2.1 3
mov r1 nil
mov r2 nil
mov r5 nil
compact
walk
peek @8
```

```text
gc 1 compact manual: marked=3/72 freed=2/48 moved=2/48 used=72/256
walk: used=72/256
  @0 record 24 [@24, 1]
  @24 record 24 [@48, 2]
  @48 record 24 [nil, 3]
  @72 free 184
@8: 0000000000000018
```

Y la asignación que fallaba por fragmentación en la etapa de lista de libres ahora cabe:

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
compact
free
new r0 pi
walk
```

```text
gc 1 full manual: marked=3/48 freed=3/48 used=48/96
gc 2 compact manual: marked=3/48 freed=0/0 moved=3/48 used=48/96
free: blocks=1 bytes=48 largest=48 @48:48
walk: used=72/96
  @0 record 16 [0]
  @16 record 16 [0]
  @32 record 16 [0]
  @48 record 24 [nil, 0]
  @72 free 24
```

## Cómo implementarlo

- Hazlo en pasadas separadas para nunca leer una dirección que ya se sobrescribió: primero calcula todas las direcciones nuevas, después reescribe las referencias y al final mueve los objetos.
- Guarda las direcciones de reenvío en una tabla aparte indexada por `dirección vieja / 8`; la cabecera no tiene espacio libre para ellas.
- Mueve los objetos en orden creciente de dirección. El destino nunca es mayor que el origen, así que en ese orden nunca sobrescribes un objeto vivo que todavía no se mueve; aun así, usa una copia que tolere rangos encimados ([memmove](ref:overlapping-copy "Copia bytes correctamente aunque el origen y el destino se encimen")).
- Reconstruye la lista de libres como un solo bloque desde el final del último objeto y, en modo generacional, reconstruye el conjunto recordado al final.

## Cómo probar localmente

```sh
printf 'heap 128\nnew r3 ii\nnew r0 p\nnew r1 p\nstore r0.0 r1\nstore r1.0 r0\nmov r1 nil\nmov r3 nil\ncompact\nwalk\n' | ./.shipcode/app
```

El ciclo se mueve a `@0` y `@16` y sigue apuntándose a sí mismo.

## Pistas de depuración

- **Un campo apunta a memoria libre después de `compact`:** actualizaste referencias después de mover, o solo reescribiste las de los objetos que se movieron; hay que revisar todos los objetos vivos.
- **Un registro conserva la dirección vieja:** olvidaste las raíces; los registros y la pila también apuntan a objetos.
- **Una cadena llega corrupta:** copiaste solo la cabecera y los campos; copia el bloque completo según su tamaño.
- **`moved` cuenta objetos que no se movieron:** solo cuentan los que cambiaron de dirección.
- **El conjunto recordado lista direcciones viejas:** reconstrúyelo después de mover, con las direcciones nuevas.

## Criterios de aceptación

- `compact` desliza a los supervivientes al inicio en orden de dirección y deja un solo bloque libre al final.
- Los campos puntero se reescriben con las direcciones nuevas.
- Enteros y cadenas conservan sus valores después de moverse.
- Las referencias de registros y pila apuntan a los objetos movidos.
- Un heap lleno y sin huecos no mueve nada ni deja bloque libre.
- Una asignación que falla por fragmentación cabe después de `compact`.
- Un ciclo que se mueve sigue apuntándose a sí mismo.
- Después de `compact` los objetos nuevos van al único bloque libre, y las compactaciones posteriores repiten el proceso.
- Compactar un heap sin objetos vivos lo deja vacío.
- En modo generacional `compact` envejece a los supervivientes y actualiza el conjunto recordado.
