## El asignador decide cuándo recolectar

Ya tienes un recolector y un asignador que reutiliza sus huecos, pero alguien todavía tiene que escribir `gc` a mano. En un runtime real el programa nunca lo pide: el propio asignador inicia una recolección cuando el heap está bajo presión. En esta etapa agregas ese disparo y los contadores para medir cuánto cuesta cada recolección.

## La opción `threshold`

La línea `heap` ahora acepta opciones después del tamaño, escritas como `nombre=valor`, cada una a lo sumo una vez y en cualquier orden. La primera es:

```text
heap <bytes> threshold=<T>
```

`T` es un entero entre 1 y el tamaño del heap. Con ella, cada asignación (`new` o `str`) de $S$ bytes sigue esta regla:

1. Si $\text{used} + S > T$, **o** ningún bloque libre mide al menos $S$, ejecuta una recolección completa e imprime su línea con `auto` en lugar de `manual`.
2. Después asigna por primer ajuste. Si ningún bloque cabe ni siquiera después de la recolección, detente con `out of memory`.

Hay a lo sumo una recolección automática por asignación. Llegar exactamente a $T$ no recolecta: solo superarlo. Sin `threshold` no hay recolecciones automáticas, igual que en las etapas anteriores.

La asignación no ha terminado mientras corre esa recolección: **el registro destino todavía guarda su valor anterior y es raíz**. En `new r0 ii`, el objeto al que apuntaba `r0` sobrevive a la recolección que dispara esa misma instrucción; solo se vuelve basura cuando `r0` recibe la referencia nueva.

Una opción desconocida, una repetida o un `threshold` fuera de su rango es un error de validación.

## Medir las recolecciones

Una pausa crece con el trabajo que hace el recolector: cada objeto marcado se visita y se revisan sus campos, y el barrido recorre el heap. El tiempo de reloj depende de la máquina, así que este proyecto mide trabajo: objetos y bytes marcados y liberados. [Go](https://go.dev/doc/gc-guide#GOGC "GOGC fija cuánto puede crecer el heap sobre los datos vivos antes de la siguiente recolección: más memoria, menos CPU") hace explícita la misma decisión con su ajuste `GOGC`.

`stats` imprime los totales acumulados en una línea:

```text
stats: allocated=<objetos>/<bytes> collections=<n> marked=<objetos>/<bytes> freed=<objetos>/<bytes> used=<usados>/<heap>
```

- `allocated`: asignaciones exitosas desde el inicio y la suma de sus tamaños.
- `collections`: recolecciones de cualquier tipo, manuales o automáticas.
- `marked` y `freed`: la suma de esos campos en todas las recolecciones.
- `used`: bytes en uso en este momento.

La instrucción `mark` no es una recolección y no cambia estos contadores.

## El compromiso central

Las dos pruebas `*-threshold-workload` ejecutan el mismo programa, que mantiene tres objetos vivos y crea dos temporales por ronda, con dos umbrales distintos:

| Umbral | Recolecciones | Bytes marcados | Bytes en uso al final |
| ------ | ------------- | -------------- | --------------------- |
| 160    | 11            | 1056           | 120                   |
| 480    | 1             | 96             | 264                   |

```chart
type: bar
title: Bytes marcados por el mismo programa
unit: bytes
threshold=160: 1056
threshold=480: 96
```

El umbral bajo mantiene el heap pequeño, pero repite una y otra vez el mismo trabajo de marcado; el alto marca menos y deja acumular más basura. Todo runtime real elige un punto de esa curva.

## Ejemplo

```text
heap 256 threshold=64
new r0 i
new r1 ii
mov r1 nil
new r2 ii
walk
new r3 i
walk
```

```text
walk: used=64/256
  @0 record 16 [0]
  @16 record 24 [0, 0]
  @40 record 24 [0, 0]
  @64 free 192
gc 1 full auto: marked=2/40 freed=1/24 used=40/256
walk: used=56/256
  @0 record 16 [0]
  @16 record 16 [0]
  @32 free 8
  @40 record 24 [0, 0]
  @64 free 192
```

`new r2 ii` lleva `used` a 64 exacto y no recolecta. `new r3 i` lo llevaría a 80 > 64: primero recolecta, libera `@16` y lo reutiliza.

El registro destino sigue siendo raíz durante la recolección:

```text
heap 256 threshold=48
new r0 ii
new r0 ii
new r0 ii
print r0
walk
```

```text
gc 1 full auto: marked=1/24 freed=1/24 used=24/256
r0 = @0 record 24 [0, 0]
walk: used=48/256
  @0 record 24 [0, 0]
  @24 record 24 [0, 0]
  @48 free 208
```

El tercer `new` recolecta mientras `r0` todavía apunta a `@24`: `@24` sobrevive y `@0` se reutiliza. Ahora `@24` es basura y la siguiente recolección lo recuperará.

## Cómo implementarlo

- Pon el disparo en un solo lugar, la función de asignación, antes de buscar bloque. `new` y `str` deben pasar ambos por ella.
- Escribe el resultado en el registro solo después de que la asignación tenga éxito.
- Lleva los contadores dentro de la propia función de recolección, para que las manuales y las automáticas los actualicen igual.

## Cómo probar localmente

```sh
printf 'heap 64 threshold=48\nnew r0 pi\nnew r1 pi\nnew r2 ii\n' | ./.shipcode/app
echo "exit=$?"
```

La tercera asignación recolecta, no libera nada y falla con `out of memory`.

## Pistas de depuración

- **Falta una recolección justo en el umbral:** la condición es "mayor que", no "mayor o igual".
- **Se libera el objeto anterior del registro destino:** escribiste el registro antes de asignar.
- **No hay recolección por fragmentación:** el disparo también ocurre cuando ningún bloque cabe, aunque no se supere el umbral.
- **`collections` no coincide con las líneas `gc`:** cuenta las manuales y las automáticas en el mismo lugar.

## Criterios de aceptación

- Superar el umbral ejecuta una recolección automática antes de asignar; llegar a él exacto no.
- El registro destino aún sostiene su objeto anterior durante la recolección disparada.
- Si ningún bloque cabe, se recolecta aunque no se supere el umbral.
- La falta de memoria se reporta después de que la recolección automática no libera espacio.
- Si los datos vivos superan el umbral, cada asignación recolecta.
- `stats` acumula asignaciones y recolecciones manuales y automáticas.
- La misma carga con umbral pequeño recolecta muchas veces y marca más bytes.
- Con umbral grande recolecta menos y conserva más bytes en uso.
- Sin `threshold` el heap se llena y se queda sin memoria sin recolectar.
- Un umbral mayor que el heap se rechaza durante la validación.
