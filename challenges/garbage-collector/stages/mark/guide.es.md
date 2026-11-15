## Alcanzable significa vivo

Ya conoces las raíces, y la cabecera de cada objeto dice cuáles de sus campos son punteros. Un objeto está **vivo** si el programa todavía puede alcanzarlo: está directamente en una raíz, o un objeto vivo apunta a él. Todo lo demás es basura, aunque apunte a otros objetos o forme un ciclo. Esa es la idea de todo [recolector por trazado](https://go.dev/doc/gc-guide "La guía del recolector de Go explica el marcado desde las raíces y por qué los objetos inalcanzables son basura").

En esta etapa implementas la fase de **marcado** y muestras su resultado sin liberar nada todavía.

## La instrucción `mark`

`mark` calcula el conjunto de objetos alcanzables desde las raíces e imprime una línea:

```text
mark: marked=<objetos>/<bytes> @<dirección> @<dirección> ...
```

- `<objetos>` y `<bytes>` son la cantidad de objetos marcados y la suma de sus tamaños.
- Después van las direcciones de los objetos marcados en orden creciente, cada una precedida por un espacio. Si nada es alcanzable, la línea es `mark: marked=0/0`.

Reglas:

1. Los puntos de partida son las referencias de los registros y la pila (las mismas que lista `roots`).
2. Desde un registro marcado, sigue **solo los campos puntero** (los bits del mapa de punteros) que no sean `nil`. Los campos enteros nunca se siguen, aunque su valor sea igual a una dirección. Las cadenas no tienen punteros.
3. Cada objeto se marca una vez, aunque se llegue a él por varios caminos o forme parte de un ciclo.
4. `mark` no libera ni cambia nada: al terminar, limpia las marcas para que cada cabecera (bit 56) vuelva a valer `0`.

## La lista de trabajo

Marca con una lista de trabajo explícita en lugar de recursión: un heap real puede tener listas de millones de nodos, y una llamada recursiva por objeto desbordaría la pila de llamadas.

```mermaid
---
title: Marcado con lista de trabajo
---
flowchart TD
  start["Apila cada referencia raíz aún sin marcar y márcala"] --> loop{"¿La lista está vacía?"}
  loop -- "no" --> pop["Saca un objeto"]
  pop --> scan["Para cada campo puntero que no sea nil"]
  scan --> check{"¿El destino ya está marcado?"}
  check -- "no" --> push["Márcalo y apílalo"]
  check -- "sí" --> scan
  push --> scan
  scan -- "no quedan campos" --> loop
  loop -- "sí" --> done["Cada objeto marcado es alcanzable"]
```

Marcar un objeto _al apilarlo_ garantiza que ningún objeto entre dos veces a la lista, así que los ciclos terminan. Usa el bit de marca de la cabecera o una tabla aparte indexada por `dirección / 8`; cualquiera sirve, siempre que las marcas queden limpias al final.

## Ejemplo

```text
heap 256
new r0 pi
new r1 pi
store r0.0 r1
new r1 pi
mov r2 r0.0
store r2.0 r1
new r1 ii
mov r1 nil
mov r2 nil
roots
walk
mark
```

```text
roots: r0=@0
walk: used=96/256
  @0 record 24 [@24, 0]
  @24 record 24 [@48, 0]
  @48 record 24 [nil, 0]
  @72 record 24 [0, 0]
  @96 free 160
mark: marked=3/72 @0 @24 @48
```

`@72` es basura: nadie apunta a él. Un campo entero igual a una dirección no mantiene nada vivo:

```text
heap 128
new r0 ip
new r1 i
store r0.0 24
mov r1 nil
mark
```

```text
mark: marked=1/24 @0
```

## Cómo implementarlo

- Reutiliza el recorrido de raíces de la etapa anterior para llenar la lista inicial.
- Dimensiona la lista de trabajo por el máximo de objetos (`tamaño del heap / 16` alcanza: el objeto más chico ocupa 16 bytes).
- Arma el resultado recorriendo el heap en orden de dirección y quedándote con los objetos marcados; así obtienes el orden y los bytes sin trabajo extra.
- Limpia las marcas en ese mismo recorrido.

## Cómo probar localmente

```sh
printf 'heap 64\nnew r0 p\nstore r0.0 r0\nmark\nmov r0 nil\nmark\n' | ./.shipcode/app
```

El primer `mark` encuentra el objeto que se apunta a sí mismo; el segundo no encuentra nada.

## Pistas de depuración

- **Ciclo infinito con ciclos del grafo:** marcas al sacar en lugar de al apilar, o no revisas la marca antes de apilar.
- **Objetos contados dos veces:** la misma causa; un objeto alcanzable por dos caminos debe apilarse una sola vez.
- **Aparece basura marcada:** estás siguiendo campos enteros; consulta el mapa de punteros.
- **El segundo `mark` difiere del primero sin cambios de por medio:** no limpiaste las marcas.

## Criterios de aceptación

- El marcado sigue campos puntero de forma transitiva y omite la basura.
- Un ciclo alcanzable se marca una vez; uno inalcanzable no.
- Se recorren los objetos sostenidos solo en la pila.
- Un campo entero igual a una dirección no se sigue.
- Un objeto alcanzable por dos caminos se cuenta una vez.
- Se marcan las cadenas referidas desde campos.
- `mark` no libera nada y deja las cabeceras sin cambios.
- Sin raíces, `mark` imprime `mark: marked=0/0`.
- Quitar una raíz reduce el siguiente marcado.
- Una lista de 300 nodos se marca completa.
