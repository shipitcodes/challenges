## Un rayo por píxel

Ya sabes escribir una imagen. Ahora cada píxel obtiene su color mirando hacia
un mundo 3D. Un **rayo** es una semirrecta con origen $\mathbf{o}$ y
dirección $\mathbf{d}$; sus puntos son $\mathbf{o} + t\,\mathbf{d}$ para
$t > 0$. La **cámara** decide qué rayo lanzar por cada píxel. Como todavía no
hay objetos, todos los rayos ven el cielo: esta etapa renderiza un degradado
de cielo y te deja imprimir rayos sueltos para revisar la geometría.

## El modelo de cámara

La cámara está en `from` y mira hacia `at`; `up` indica hacia dónde es
arriba. Con esos tres puntos y tus operaciones de la etapa 1 construye una
base ortonormal:

- $\mathbf{w} = \text{unit}(\text{from} - \text{at})$ apunta **hacia atrás**,
  fuera de la pantalla;
- $\mathbf{u} = \text{unit}(\text{up} \times \mathbf{w})$ apunta a la
  **derecha**;
- $\mathbf{v} = \mathbf{w} \times \mathbf{u}$ apunta **hacia arriba** (ya es
  unitario).

Frente a la cámara, a una distancia `focus` en la dirección $-\mathbf{w}$,
está el **viewport**: un rectángulo que puedes imaginar como la ventana donde
se pinta la imagen. Su altura es `viewport × focus` y su ancho mantiene los
píxeles cuadrados. `focus` vale 1 hasta que la última etapa añada una lente.
No hay ángulo de campo de visión: los ángulos requieren `tan`, que no es
idéntica bit a bit entre lenguajes. Una altura de viewport de 2 a distancia 1
equivale a un campo de visión vertical de 90°; valores más pequeños acercan la
imagen.

![La cámara en from con los vectores u, v y w, el rectángulo del viewport frente a ella, su esquina superior izquierda, el primer centro de píxel p00 y los pasos du y dv](assets/camera-geometry-es.svg "El viewport está a una distancia focus en la dirección −w; los centros de píxel empiezan en p00")

## Fórmulas exactas

Calcúlalas en este orden (`W` y `H` son el tamaño de la imagen; "× s" escala
un vector por un número y "/ W" divide cada componente):

```text
h      = viewport * focus
width  = (h * W) / H
vu     = u × width
vv     = v × (-h)
du     = vu / W
dv     = vv / H
corner = ((from - w × focus) - vu × 0.5) - vv × 0.5
p00    = corner + (du + dv) × 0.5
pixel(x, y) = (p00 + du × x) + dv × y
```

El rayo de la columna `i` y la fila `j` parte de `from` y apunta al centro
del píxel: dirección `pixel(i, j) - from`. La dirección **no** se normaliza.
Su longitud importa después, porque `t` se mide en unidades de la dirección.

El color del cielo para un rayo con dirección $\mathbf{d}$ mezcla dos colores
con tu `lerp` de la etapa 1:

$$
a = 0.5\,(\text{unit}(\mathbf{d})_y + 1), \qquad
\text{color} = \text{lerp}(\text{bottom}, \text{top}, a)
$$

Calcula `a` como `0.5 * (y + 1)`. Mirando justo hacia abajo obtienes el
color `bottom` y mirando justo hacia arriba, `top`. El cielo predeterminado
va del blanco `(1, 1, 1)` al azul `(0.5, 0.7, 1)`.

## Comandos de esta etapa

- `camera fx fy fz ax ay az ux uy uz` fija `from`, `at` y `up`. El valor
  predeterminado es `camera 0 0 0 0 0 -1 0 1 0`: en el origen, mirando hacia
  −z, con +y hacia arriba. Es un error que `from` sea igual a `at` (longitud
  cero) o que `up` sea paralelo a la dirección de vista (el producto cruz
  tiene longitud cero). Comprueba ambas cosas al leer la línea.
- `viewport V` fija la altura del viewport (2 por defecto). Debe ser mayor que 0.
- `sky r1 g1 b1 r2 g2 b2` fija los colores `bottom` y `top`. Los seis valores
  deben ser 0 o mayores.
- `ray i j` imprime el rayo que pasa por el centro del píxel de la columna
  `i`, fila `j`, como seis números: `ox oy oz dx dy dz`. `i` y `j` son
  enteros con `0 ≤ i < W` y `0 ≤ j < H`. Antes debe haber una línea `image`.
- `render` imprime un PPM del tamaño de imagen actual. Cada píxel es el color
  de su rayo convertido con la regla de bytes de la etapa 2. Antes debe haber
  una línea `image`.

La cámara, el viewport, el cielo y el tamaño de imagen pueden aparecer en
cualquier orden antes de la consulta que los usa. Cada consulta usa el estado
actual.

### Ejemplo

```text
image 4 2
ray 0 0
ray 3 1
camera 0 0 0 0 0 -1 0 1 0
image 2 2
render
```

imprime

```text
0.000000 0.000000 0.000000 -1.500000 0.500000 -1.000000
0.000000 0.000000 0.000000 1.500000 -0.500000 -1.000000
P3
2 2
255
206 227 255
206 227 255
236 244 255
236 244 255
```

Con una imagen de 4×2 el viewport mide 4 de ancho y 2 de alto, así que cada
píxel mide 1×1: el centro superior izquierdo está 1.5 a la izquierda y 0.5
arriba del centro del viewport en `(0, 0, -1)`. En el render de 2×2 la fila
superior mira más arriba y sale más azul.

## Cómo implementarlo

- Recalcula los valores de la cámara (`du`, `dv`, `p00`) al empezar cada
  comando `render` o `ray` a partir del estado actual; una línea `image`,
  `camera` o `viewport` posterior debe tener efecto.
- Mantén una función `trace(origen, dirección)` que devuelva un color lineal.
  Hoy devuelve el cielo; las etapas siguientes añaden objetos y materiales.
- Pasa las coordenadas del píxel a `pixel(x, y)` como doubles. En la etapa 6
  serán fraccionarias.

## Pruébalo en tu máquina

```sh
printf 'image 32 24\ncamera 0 0 0 0 0.3 -1 1 1 0\nrender\n' | ./.shipcode/app > cielo.ppm
```

Un vector `up` inclinado gira el horizonte en diagonal.

![Degradado del cielo visto por una cámara con el vector arriba inclinado, de modo que el horizonte queda en diagonal](assets/sky-roll.png "La cámara inclinada de las pruebas a 32×24")

## Pistas de depuración

- Direcciones reflejadas de izquierda a derecha: intercambiaste los
  argumentos de un producto cruz. Es `up × w` y luego `w × u`.
- Direcciones reflejadas de arriba abajo: `vv` debe usar `-h`, porque las
  filas crecen hacia abajo.
- Rayos desfasados medio píxel: `p00` suma a la esquina la mitad de
  `du + dv`.
- Imágenes estiradas con tamaños no cuadrados: `width = (h * W) / H`, y `du`
  divide entre `W` mientras que `dv` divide entre `H`.
- Todo el cielo sale de un solo color: usaste `d.y` sin normalizar en la
  fórmula del cielo en lugar de `unit(d).y`.

## Criterios de aceptación

- `ray` imprime el origen y la dirección sin normalizar hacia el centro del
  píxel con la cámara predeterminada, avanzando a la derecha por columnas y
  hacia abajo por filas.
- `viewport` cambia el campo de visión.
- `camera` construye la base a partir de posición, objetivo y vector arriba,
  incluido un vector arriba inclinado.
- `render` dibuja el cielo predeterminado, un cielo personalizado, una cámara
  inclinada y una imagen ancha con píxeles cuadrados.
- Una cámara con `from = at`, un vector arriba paralelo a la vista, un rayo
  fuera de la imagen, `render` sin `image` y `viewport 0` producen
  `error: line N`, stdout vacío y código de salida 1.
