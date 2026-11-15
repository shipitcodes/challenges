## Bordes suaves con muestras aleatorias

Tu renderizador lanza un rayo por el centro exacto de cada píxel, así que
cada silueta es una escalera: un píxel es todo esfera o todo cielo. Las
cámaras reales promedian la luz sobre todo el píxel. El **antialiasing** hace
lo mismo: lanza varios rayos por puntos aleatorios dentro del píxel y
promedia sus colores.

El azar tiene que ser reproducible; si no, ninguna prueba podría comparar tu
imagen. Esta etapa introduce el generador de números aleatorios del
proyecto. Está especificado por completo con operaciones enteras, así que
C++, Rust y TypeScript obtienen exactamente los mismos números. Las etapas
siguientes lo reutilizan para los rebotes difusos, el cristal y la lente.

## El generador: PCG32 con salida tipo hash

El generador es un [PCG](https://www.pcg-random.org/ "Generador congruencial permutado: un paso congruencial lineal seguido de una permutación de salida")
de 32 bits en la forma que usa la función
[pcg_hash](https://jcgt.org/published/0009/03/02/ "Jarzynski y Olano, Hash Functions for GPU Rendering (JCGT 2020)").
Toda la aritmética es **sin signo de 32 bits**: cada `+` y `*` da la vuelta
módulo $2^{32}$, y `>>` es un desplazamiento lógico (sin signo).

```text
next_u32():
    state = state * 747796405 + 2891336453          (mod 2^32)
    x     = state
    word  = ((x >> ((x >> 28) + 4)) ^ x) * 277803737 (mod 2^32)
    return (word >> 22) ^ word

random():  next_u32() / 4294967296.0                 un double en [0, 1)
```

La vuelta módulo $2^{32}$ se escribe distinto en cada lenguaje (consulta la
[multiplicación con vuelta](ref:wrapping-mul "Multiplicación que conserva solo los 32 bits bajos del producto")
y el [desplazamiento sin signo](ref:unsigned-shift "Desplazamiento a la derecha que rellena con ceros en lugar del bit de signo")):

- C++: usa `uint32_t` para `state`, `x` y `word`. La aritmética sin signo da
  la vuelta por definición.
- Rust: usa `u32` con `wrapping_mul` y `wrapping_add`; el `*` normal entra en
  pánico por desbordamiento en compilaciones de depuración.
- TypeScript: los números son doubles, así que usa `Math.imul(a, b)` para los
  32 bits bajos de un producto, `>>>` en lugar de `>>`, y termina cada paso
  con `>>> 0` para recuperar un valor sin signo. Por ejemplo
  `state = (Math.imul(state, 747796405) + 2891336453) >>> 0`. El resultado de
  `^` tiene signo hasta que aplicas `>>> 0`.

La división entre $4294967296 = 2^{32}$ es exacta, así que `random()` es
idéntico bit a bit en todas partes.

**Un flujo por píxel.** Cada píxel empieza su propio flujo. Con ancho de
imagen `W`, el píxel de la columna `i` y la fila `j` tiene índice
`k = j × W + i`, y su flujo empieza en

$$
\text{state}_0 = (\text{seed} + k \times 2654435769) \bmod 2^{32}
$$

de modo que su primer número es `next_u32()` aplicado a ese estado. Con
flujos independientes, un error en un píxel no desplaza los números
aleatorios de todos los píxeles siguientes, y los píxeles se podrían
renderizar en cualquier orden o en paralelo.

## Muestrear un píxel

Con `N` muestras por píxel, para cada píxel:

```text
flujo = estado inicial del píxel k
sum = (0, 0, 0)
repetir N veces:
    si N > 1:
        ox = random() - 0.5        primero x
        oy = random() - 0.5        luego y
    si no:
        ox = 0, oy = 0             no se extrae ningún número
    rayo desde `from` hasta pixel(i + ox, j + oy)
    sum = sum + trace(rayo)
color = sum / N                    cada componente dividida entre N
```

`pixel(x, y)` es la fórmula de la etapa 3, ahora con coordenadas
fraccionarias. Con `N = 1` no se extrae nada y el resultado es igual al de
todas las etapas anteriores. `sum + trace(rayo)` suma en el orden de las
muestras, empezando en cero.

El orden del flujo es el contrato para el resto del proyecto. Dentro de un
píxel, los números se consumen muestra por muestra y, dentro de cada muestra,
en este orden:

```mermaid
---
title: Orden de los números aleatorios dentro de un píxel
---
flowchart LR
  start["El flujo del píxel empieza en seed + k × 2654435769"] --> off["Desplazamientos ox, oy si N > 1"]
  off --> lens["Punto de la lente, etapa 9"]
  lens --> path["Rebotes: difuso, metal, cristal, etapas 7 y 8"]
  path -->|siguiente muestra| off
```

## Comandos de esta etapa

- `seed S` fija la semilla, un entero de 0 a 4294967295 (0 por defecto).
- `samples N` fija las muestras por píxel, un entero de 1 a 10000 (1 por
  defecto).
- `random k n` imprime las primeras `n` salidas de `next_u32()` del flujo del
  píxel de índice `k` con la semilla actual, como enteros separados por un
  espacio en una línea. `k` es un entero de 0 a 4294967295 y `n`, de 1 a 1000. No necesita imagen ni afecta a `render`, porque cada píxel vuelve a
  empezar su flujo.
- `render` promedia `N` muestras por píxel como se describe.
- `ray i j` sigue imprimiendo el rayo por el centro exacto del píxel, sin
  importar la cantidad de muestras.

### Ejemplo

```text
random 0 3
seed 42
random 0 3
random 1 3
image 3 1
viewport 1
sphere 0.75 0 -1 0.5 flat 0.9 0.2 0.1
render
samples 8
render
```

imprime

```text
129708002 582399676 1006035121
1223963391 1180595976 2715732808
3833742736 2319811273 4157672084
P3
3 1
255
221 236 255
221 236 255
242 114 80
P3
3 1
255
223 237 255
232 201 208
242 114 80
```

El centro del píxel de en medio no toca la esfera, así que con una muestra es
cielo puro. Con ocho muestras algunos de sus rayos caen en el borde izquierdo
de la esfera y el promedio se vuelve una mezcla.

![La misma esfera plana renderizada con una muestra por píxel y con dieciséis, lado a lado](assets/edges-before-after.png "Izquierda: 1 muestra, borde en escalera. Derecha: 16 muestras, borde suave")

## Cómo implementarlo

- Haz del generador un tipo de valor pequeño con `next_u32()` y `random()`, y
  crea uno por píxel dentro de `render`. Pásalo por referencia a cada función
  que extraiga números.
- Guarda cada número en una variable con nombre, en el orden documentado. En
  C++, `Vec3(random(), random(), random())` **no** fija el orden: los
  argumentos de una función se pueden evaluar en cualquier orden. Una lista
  entre llaves `Vec3{random(), random(), random()}` o sentencias separadas son
  seguras.
- Suma en color lineal; convierte a bytes solo después de dividir.

## Pruébalo en tu máquina

```sh
printf 'image 32 24\nsphere 0 0 -1 0.5 flat 0.9 0.2 0.1\nsamples 16\nrender\n' | ./.shipcode/app > suave.ppm
```

## Pistas de depuración

- `random` coincide pero las imágenes no: revisa el estado inicial por
  píxel, el índice `k = j × W + i` y que con `N = 1` no se extraiga nada.
- Los primeros números salen mal en TypeScript: un producto superó 2^53 o un
  `>>` conservó el signo; usa `Math.imul` y `>>>`.
- Rust entra en pánico con "attempt to multiply with overflow": usa los
  métodos con vuelta.
- Los bordes salen con ruido pero desplazados: `ox` y `oy` deben ser
  `random() - 0.5`, extraídos en el orden x y luego y.
- Todos los píxeles tienen el mismo patrón de ruido: reutilizaste un solo
  flujo para toda la imagen u olvidaste sumar `k × 2654435769`.

## Criterios de aceptación

- `random` imprime las salidas de PCG32 del píxel 0 con la semilla
  predeterminada.
- Cada píxel y cada semilla empiezan su propio flujo, incluida la semilla 4294967295.
- Dos muestras en una imagen de 3×2 se desplazan y se promedian.
- Dieciséis muestras suavizan la silueta de una esfera.
- Otra semilla cambia los bordes muestreados.
- Una escena con esferas y un plano se suaviza con ocho muestras.
- Los renders de solo cielo promedian sus muestras.
- `ray` se mantiene en el centro del píxel al muestrear.
- Cero muestras, una cantidad fraccionaria de muestras, una semilla mayor que
  4294967295 y una consulta `random` con cantidad cero producen
  `error: line N`, stdout vacío y código de salida 1.
