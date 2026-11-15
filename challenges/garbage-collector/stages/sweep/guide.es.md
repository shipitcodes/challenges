## Liberar lo que nadie alcanza

Ya calculas qué objetos son alcanzables. Ahora conviertes ese conocimiento en memoria libre: después de marcar, el **barrido** recorre el heap y devuelve a la memoria libre cada objeto sin marca. Marcar más barrer es un recolector completo, el mismo par de fases que [V8](https://v8.dev/blog/trash-talk "El recolector de V8 marca los objetos vivos y después barre los muertos hacia listas de libres") sigue usando para su generación vieja.

## La instrucción `gc`

`gc` ejecuta una **recolección completa**:

1. **Marca** desde las raíces, exactamente como `mark`.
2. **Barre** el heap en orden de dirección:
   - cada objeto sin marca se libera;
   - cada objeto marcado conserva su dirección y su contenido, y se limpia su marca;
   - cada tramo de espacio libre consecutivo (objetos liberados más bloques libres que ya estaban) se vuelve **un solo bloque libre**.
3. Imprime una línea:

```text
gc <n> full manual: marked=<objetos>/<bytes> freed=<objetos>/<bytes> used=<usados>/<heap>
```

- `<n>` numera las recolecciones de la ejecución, empezando en 1.
- `marked` cuenta los objetos que sobreviven; `freed`, los que se recuperaron; ambos con la suma de sus tamaños.
- `used` es la cantidad de bytes en uso después de la recolección.

Las palabras `full` y `manual` son parte del formato: etapas posteriores agregan otros tipos de recolección (`minor`, `compact`) y recolecciones disparadas por el asignador (`auto`). Las etapas generacional y de compactación también agregan campos a esta línea, pero solo en sus propios modos; para los programas de esta etapa la línea es exactamente la de arriba.

Después de cualquier recolección **nunca hay dos bloques libres contiguos**. Ese invariante es el que hace que la memoria liberada vuelva a servir.

## Ejemplo

```text
heap 128
new r0 i
new r1 i
new r2 i
new r3 i
new r4 i
mov r1 nil
mov r2 nil
mov r3 nil
gc
walk
```

```text
gc 1 full manual: marked=2/32 freed=3/48 used=32/128
walk: used=32/128
  @0 record 16 [0]
  @16 free 48
  @64 record 16 [0]
  @80 free 48
```

Los tres objetos muertos se vuelven un bloque de 48 bytes. Si los objetos muertos tocan el espacio libre del final, también se fusionan con él:

```text
heap 96
new r0 i
new r1 ii
new r2 i
mov r1 nil
mov r2 nil
gc
walk
```

```text
gc 1 full manual: marked=1/16 freed=2/40 used=16/96
walk: used=16/96
  @0 record 16 [0]
  @16 free 80
```

Un ciclo que nadie alcanza se libera completo; el conteo de referencias no podría liberarlo.

## Cómo implementarlo

- Recorre el heap bloque por bloque (`dirección += tamaño`) y guarda el inicio del tramo libre actual. Al llegar a un superviviente, cierra el tramo como un bloque libre; al llegar al final del heap, cierra el último.
- Actualiza el contador de bytes `used` conforme liberas objetos.
- Los bloques libres necesitan alguna representación que te deje seguir recorriendo el heap: puedes escribir su tamaño en su primera palabra o guardarlos en tu lista de libres. Su contenido no forma parte del contrato.
- No toques a los supervivientes salvo para limpiar su marca: misma dirección, mismos campos.

## Cómo probar localmente

```sh
printf 'heap 64\nnew r0 p\nnew r1 p\nstore r0.0 r1\nstore r1.0 r0\nmov r0 nil\nmov r1 nil\ngc\nwalk\n' | ./.shipcode/app
```

## Pistas de depuración

- **Dos líneas `free` seguidas en `walk`:** el barrido no fusiona tramos, u olvida el bloque libre que ya estaba al final.
- **Un superviviente cambia después de `gc`:** el barrido escribe sobre objetos vivos, o no limpiaste su marca (revísalo con `peek`).
- **El segundo `gc` no libera lo que debería:** las marcas que dejó la primera recolección hacen que la basura parezca viva.
- **`used` sale mal tras varias recolecciones:** resta solo los objetos liberados en esta recolección.

## Criterios de aceptación

- `gc` libera un objeto inalcanzable e imprime la línea de la recolección.
- Los objetos muertos adyacentes se vuelven un solo bloque libre.
- Los objetos muertos al final se fusionan con el bloque libre final.
- Los supervivientes conservan direcciones y contenido.
- Un ciclo inalcanzable se recupera.
- Si nada es alcanzable, todo el heap queda como un bloque libre.
- Las recolecciones sucesivas se numeran y liberan solo la basura nueva.
- Los objetos liberados con `pop` se recuperan.
- Las cabeceras de los supervivientes no cambian tras `gc` (el bit de marca queda limpio).
