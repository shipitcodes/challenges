## Dónde guarda el programa sus referencias

Ya tienes objetos en el heap que pueden apuntarse entre sí. Un recolector no puede preguntarle al programa qué objetos todavía necesita; tiene que deducirlo. Empieza por las **raíces**: los lugares que el programa en ejecución puede leer directamente, sin pasar por otro objeto. En esta VM son los ocho registros y una **pila de valores**.

En esta etapa agregas la pila y una instrucción que lista el conjunto de raíces. La siguiente etapa recorrerá el grafo a partir de ahí.

## La pila de la VM

La pila guarda valores, igual que los registros: `nil`, enteros o referencias.

- `push <origen>` apila un valor. El origen puede ser un registro, un entero literal o `nil` (no un campo).
- `pop <reg>` quita el valor superior y lo guarda en el registro.
- `pop` sin operando quita el valor superior y lo descarta.

La pila guarda a lo sumo 256 valores. Apilar el número 257 detiene el programa con `stack overflow`; desapilar con la pila vacía lo detiene con `stack underflow`.

## Raíces precisas

`roots` imprime una línea con cada ranura que guarda una **referencia**, en este orden: los registros `r0` a `r7` y después las ranuras de la pila desde el fondo (`s0`) hasta el tope. Cada ranura aparece como `<ranura>=@<dirección>`, separadas por espacios. Si ninguna ranura guarda una referencia, imprime `roots: none`.

Las ranuras con `nil` o con un entero no son raíces, **aunque el entero sea igual a la dirección de un objeto**. Este recolector es _preciso_: cada valor lleva su tipo, así que nunca confunde un número con un puntero. Un [recolector conservador](https://www.hboehm.info/gc/ "El recolector Boehm-Demers-Weiser trata cualquier palabra que parezca dirección del heap como un posible puntero") hace lo contrario y mantiene vivo todo lo que parezca una dirección.

Cada ranura se lista por separado: si el mismo objeto está en `r0` y en `s1`, aparece dos veces. Los objetos que solo se alcanzan a través de los campos de otro objeto no son raíces; se encuentran al marcar.

```mermaid
---
title: Las raíces son ranuras, no objetos
---
flowchart LR
  r0["r0"] --> A["@0 record"]
  s0["s0 (pila)"] --> B["@16 record"]
  A -- "campo 0" --> C["@40 record"]
  r2["r2 = 16 (entero)"] -. "mismo número, no es puntero" .-> B
```

En el diagrama, `r0` y `s0` son raíces; `@40` no es raíz (se llega por un campo) y `r2` tampoco, porque guarda un entero.

## Ejemplo

```text
heap 128
new r0 i
new r1 ii
push r1
push 7
push nil
push r0
push r1
mov r0 nil
mov r1 nil
roots
```

```text
roots: s0=@16 s3=@0 s4=@16
```

Un entero igual a una dirección no es raíz:

```text
heap 128
new r0 i
new r1 i
mov r2 16
mov r1 nil
roots
print r2
```

```text
roots: r0=@0
r2 = 16
```

## Cómo implementarlo

- Usa el mismo tipo de valor etiquetado para registros y ranuras de la pila.
- Basta con un arreglo fijo de 256 ranuras y un índice del tope, o con un [arreglo dinámico](ref:stack-push "Agrega un elemento al final de un arreglo dinámico") y una revisión explícita del tamaño.
- Escribe una función que visite cada raíz en el orden especificado; `roots` las imprime ahora y el marcado reutilizará el mismo recorrido.

## Cómo probar localmente

```sh
printf 'heap 64\nnew r0 i\npush r0\nmov r0 nil\nroots\npop r4\nroots\n' | ./.shipcode/app
```

## Pistas de depuración

- **Aparecen enteros como raíces:** revisa la etiqueta del valor, no si el número coincide con un objeto.
- **La pila sale en otro orden:** `s0` es el valor más antiguo (el fondo), no el último que apilaste.
- **`roots:` sin nada después:** un conjunto vacío imprime `roots: none`.
- **El desbordamiento sale en otra línea:** el límite es de 256 valores; el `push` número 257 es el que falla.

## Criterios de aceptación

- Los registros que guardan referencias se listan en orden.
- Un entero igual a la dirección de un objeto no es raíz.
- Las ranuras de la pila con referencias se listan de abajo hacia arriba, después de los registros.
- `pop <reg>` devuelve el valor superior a un registro.
- `pop` sin registro descarta la ranura superior.
- Los objetos referidos solo desde campos no son raíces.
- El mismo objeto se lista una vez por cada ranura que lo contiene.
- Sin referencias, `roots` imprime `roots: none`.
- `pop` con la pila vacía se detiene con `stack underflow`.
- El `push` número 257 se detiene con `stack overflow`.
- `push` con un operando de campo se rechaza durante la validación.
