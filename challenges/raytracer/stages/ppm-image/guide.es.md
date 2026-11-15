## De números a píxeles

Ya lees líneas de escena, calculas con vectores e imprimes decimales exactos.
Ahora tu programa escribe su primera **imagen**. Necesitas dos piezas: una
regla que convierta un canal de color lineal en un byte y un escritor para el
formato de imagen más simple que existe.

## Color lineal, gamma y bytes

Dentro del renderizador un color son tres doubles en espacio **lineal**: `0`
es negro, `1` es intensidad completa y la luz se suma (dos lámparas dan el
doble de energía). Las pantallas no esperan valores lineales, sino valores
codificados con una
[curva gamma](https://es.wikipedia.org/wiki/Corrección_gamma "Codificación no lineal que dedica más valores de byte a los tonos oscuros, como los percibe la vista").
Este proyecto usa **gamma 2**: se codifica con una raíz cuadrada. Se parece a
la curva sRGB real y solo necesita `sqrt`, lo que mantiene idénticos los bits
en todos los lenguajes.

Cada canal `c` se convierte en un byte así, en este orden:

1. `g = sqrt(c)` si `c > 0`; si no, `g = 0` (los negativos quedan en negro).
2. Si `g > 0.999`, toma `g = 0.999`.
3. `byte = floor(256 * g)`, un entero de 0 a 255.

El factor es 256, no 255. Con 256 cada valor de byte cubre un intervalo del
mismo ancho, y el tope de 0.999 deja `1.0` y cualquier valor más brillante en 255. Por ejemplo, `c = 0.25` da `g = 0.5` y el byte `128`, y `c = 1` da `255`.
Usa el [piso](ref:floor "Redondea hacia abajo al entero más cercano") de tu
lenguaje. Truncar da el mismo resultado aquí porque `g` nunca es negativo,
pero redondear al más cercano no.

## El formato PPM P3

[PPM](https://netpbm.sourceforge.net/doc/ppm.html "El pixmap portátil de Netpbm: una cabecera mínima seguida de muestras RGB; P3 es la variante en texto")
"P3" es texto plano: una cabecera y luego los píxeles.

```text
P3
<ancho> <alto>
255
<r> <g> <b>        una línea por píxel
```

Los píxeles van fila por fila, desde la fila **superior** hasta la inferior,
y de izquierda a derecha dentro de cada fila. En este proyecto cada píxel va
en su propia línea, con tres bytes separados por un espacio. No hay
comentarios ni espacios al final, y la última línea termina en `\n`.
Cualquier visor que lea PPM (GIMP, la vista previa de macOS, muchos
convertidores en línea) abre la salida.

## Comandos de esta etapa

- `image W H` fija el tamaño que usarán los comandos de imagen posteriores.
  `W` y `H` son enteros de 1 a 4096 escritos solo con dígitos (`3.0` no es
  válido). Una línea `image` posterior reemplaza a la anterior.
- `color r g b` imprime los tres bytes de un color lineal como `R G B` con la
  regla anterior. Los tres valores pueden ser cualquier número, incluidos
  negativos y mayores que 1.
- `gradient` imprime un **patrón de prueba** PPM completo del tamaño actual.
  El píxel de la columna `i` (0 a W−1, de izquierda a derecha) y la fila `j`
  (0 a H−1, de arriba hacia abajo) tiene el color lineal

$$
\left(\frac{i + 0.5}{W},\ \frac{j + 0.5}{H},\ 0\right)
$$

calculado exactamente como `(i + 0.5) / W` y convertido con la regla de
bytes. Cada píxel se muestrea en su centro, así que incluso una imagen de
1×1 está bien definida. El rojo crece hacia la derecha y el verde hacia
abajo.

`gradient` antes de cualquier línea `image` es un error. Todos los comandos
anteriores siguen funcionando y las salidas aparecen en el orden de la
entrada, así que el resultado de una consulta puede ir antes o después de una
imagen.

### Ejemplo

```text
color 0.25 0.5 2
image 3 2
gradient
```

imprime

```text
128 181 255
P3
3 2
255
104 128 0
181 128 0
233 128 0
104 221 0
181 221 0
233 221 0
```

El primer píxel es `(0.5/3, 0.5/2, 0) = (0.1667, 0.25, 0)`. Sus raíces son
`0.408` y `0.5`, que dan los bytes `104` y `128`.

![Patrón de prueba de 28 por 20 píxeles, con el rojo creciendo hacia la derecha y el verde hacia abajo](assets/test-pattern.png "El patrón de prueba de 28×20 de las pruebas, ampliado 8 veces")

## Cómo implementarlo

- Escribe `to_byte(c)` una sola vez; desde ahora toda imagen pasa por ahí.
- Construye la imagen completa como texto en tu búfer de salida y deja que el
  manejo de errores existente decida si se imprime algo.
- Recorre las filas en el ciclo exterior y las columnas en el interior.
- Guarda el tamaño de la imagen en el estado de la escena; las etapas
  siguientes lo leen.

## Pruébalo en tu máquina

```sh
printf 'image 28 20\ngradient\n' | ./.shipcode/app > patron.ppm     # C++, Rust
printf 'image 28 20\ngradient\n' | node src/index.ts > patron.ppm   # TypeScript
```

Abre `patron.ppm`: negro arriba a la izquierda, rojo arriba a la derecha,
verde abajo a la izquierda y amarillo abajo a la derecha.

## Pistas de depuración

- Algunos bytes salen uno menores de lo esperado, por ejemplo `127` donde la
  prueba dice `128`: usaste `255.999` o `255` en lugar de `256`.
- Valores desviados en uno en casi la mitad de los píxeles: redondeaste en
  lugar de tomar el piso.
- La imagen sale de cabeza: las filas empiezan arriba (`j = 0`).
- Los bytes oscuros salen demasiado oscuros: olvidaste la raíz cuadrada
  (gamma).
- Un visor rechaza el archivo: revisa que la cabecera tenga tres líneas y que
  cada línea de píxel tenga exactamente tres números.

## Criterios de aceptación

- `color` aplica la raíz cuadrada, luego el tope de 0.999 y luego
  `floor(256 × g)`.
- Los canales negativos dan 0 y los canales de 1 o más dan 255.
- `gradient` escribe la cabecera P3 y un píxel por línea, con las filas desde
  arriba, en imágenes de 4×3, 1×1, 28×20 y 3×7.
- La línea `image` más reciente fija el tamaño.
- Los resultados de consultas y las imágenes aparecen en el orden de la
  entrada.
- `gradient` antes de `image`, un tamaño cero, un tamaño fraccionario y un
  ancho mayor que 4096 producen `error: line N`, stdout vacío y código de
  salida 1.
