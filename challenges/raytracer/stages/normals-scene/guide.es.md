## ¿Hacia dónde mira la superficie?

Tu renderizador encuentra la esfera más cercana a lo largo de un rayo. A
partir de ahora cada material necesita un dato más del impacto: la
**normal**, el vector unitario perpendicular a la superficie. Esta etapa
calcula normales, decide si el rayo tocó el exterior o el interior de una
superficie, añade **planos** infinitos y deja explícita la regla del impacto
más cercano entre muchos objetos.

## Normales y orientación de la cara

- En una esfera, la **normal exterior** en el punto de impacto $\mathbf{p}$
  es $(\mathbf{p} - \mathbf{c}) / r$: cada componente de `p - center`
  dividida entre el radio. Dividir entre $r$, en lugar de normalizar, da
  directamente un vector unitario.
- En un plano, la normal exterior es la normal unitaria del propio plano.

El programa guarda la normal que mira **contra el rayo**. Calcula
`front = dot(d, outward) < 0`. Si el rayo llega desde fuera, `front` es
verdadero y la normal es `outward`. Si no, el rayo tocó la cara trasera (el
interior de una esfera o la parte de abajo de un plano) y la normal es la
normal exterior negada. Los materiales solo ven esta normal de cara, y el
cristal de la etapa 8 usa `front` para saber si el rayo entra o sale.

## Planos

`plane px py pz nx ny nz MATERIAL` es el plano infinito que pasa por el punto
$\mathbf{p}_0$ con normal $\mathbf{n}$. Al leer la línea, guarda
$\mathbf{n}$ como `unit(n)`; una normal cero es un error. Para intersectar:

```text
denom = dot(n, d)
si denom == 0: no hay impacto          el rayo es paralelo al plano
t = dot(n, p0 - origin) / denom
si no (tmin < t < tmax): no hay impacto
```

Un `t` negativo significa que el plano está detrás del rayo. El plano tiene
dos caras: visto desde el lado contrario a su normal, `front` es falso.

## La escena y el impacto más cercano

Las esferas y los planos comparten una sola lista, numerada desde 0 en el
orden de declaración. Prueba cada objeto con el `(tmin, tmax)` actual. Cuando
uno se impacte, ajusta `tmax` a su `t`, de modo que los objetos posteriores
deban estar estrictamente más cerca para reemplazarlo. Por eso, si dos
objetos se impactan exactamente en el mismo `t`, gana el que se declaró
primero. El ganador aporta el `t`, el punto `origin + d × t`, la normal de
cara y el material. Las luces de la etapa 8 no son objetos y no reciben
índice.

## Comandos de esta etapa

- `plane px py pz nx ny nz MATERIAL` añade un plano.
- Nuevo material `normal` (sin parámetros): colorea la superficie con su
  normal de cara, llevada de $[-1, 1]$ a $[0, 1]$:
  `((nx + 1) * 0.5, (ny + 1) * 0.5, (nz + 1) * 0.5)`. Es la forma clásica de
  revisar normales a simple vista.
- `surface ox oy oz dx dy dz` imprime `k side nx ny nz` del impacto más
  cercano, donde `k` es el índice del objeto, `side` es `front` o `back` y
  los últimos tres números son la normal de cara. Imprime `miss` si no toca
  nada. Una dirección cero es un error, como en `hit`.
- `hit` y `render` ahora incluyen planos y usan la misma regla del impacto
  más cercano.

### Ejemplo

```text
sphere 0 0 -1 0.5 normal
plane 0 -0.5 0 0 1 0 flat 0.5 0.5 0.5
surface 0 0 0 0 0 -1
surface 0 0 -1 1 0 0
hit 0 0 0 0 -1 -1
surface 0 0 0 0 -1 -1
```

imprime

```text
0 front 0.000000 0.000000 1.000000
0 back -1.000000 0.000000 0.000000
0.500000 0.000000 -0.500000 -0.500000
1 front 0.000000 1.000000 0.000000
```

El segundo rayo parte del centro de la esfera y toca el interior en
`(0.5, 0, -1)`. La normal exterior `(1, 0, 0)` apunta en el mismo sentido que
el rayo, así que la cara es `back` y la normal guardada es `(-1, 0, 0)`. Las
dos últimas líneas tocan el plano del suelo, el objeto 1.

![Dos esferas coloreadas por sus normales apoyadas sobre un plano verde plano](assets/normal-spheres.png "Esferas sombreadas por normales sobre un plano, 24×16 píxeles ampliados 8 veces")

## Cómo implementarlo

- Haz que la consulta a la escena devuelva un registro pequeño: índice, `t`,
  punto, normal de cara, `front` y material. El código de materiales de las
  etapas siguientes lo lee.
- Guarda la normal del plano ya normalizada para que cada impacto la
  reutilice.
- Mantén `hit` sin cambios; `surface` reutiliza la misma búsqueda.

## Pruébalo en tu máquina

```sh
printf 'image 24 16\ncamera 0 0.4 1 0 0 -1 0 1 0\nviewport 1.4\nplane 0 -0.5 0 0 1 0 flat 0.35 0.45 0.3\nsphere 0 0 -1 0.5 normal\nrender\n' | ./.shipcode/app > normales.ppm
```

La parte de arriba de la esfera se ve verde (normal `+y`), el lado que mira a
la cámara se ve azul (`+z`) y el lado derecho se ve rosa (`+x`).

## Pistas de depuración

- `surface` desde dentro informa `front`: calcula `front` con la normal
  exterior, antes de invertirla.
- Normales más largas que 1: olvidaste dividir entre el radio, o la normal del
  plano no se normalizó al leer la línea.
- La esfera lejana tapa a la cercana: devolviste el primer impacto en lugar de
  reducir `tmax`.
- Con objetos a la misma distancia gana el segundo: la prueba de reemplazo
  debe ser estricta, `t < tmax`.
- Un rayo paralelo a un plano falla o imprime `inf`: revisa primero
  `denom == 0`.

## Criterios de aceptación

- `surface` informa el índice, `front` y la normal exterior en una cara
  frontal.
- Un impacto desde dentro informa `back` y la normal invertida.
- Las normales de esfera se dividen entre el radio y tienen longitud
  unitaria.
- Gana el objeto más cercano aunque el lejano se declare primero.
- Dos impactos en el mismo `t` conservan el primer objeto declarado.
- Un rayo impacta un plano de suelo en el `t` y el punto correctos.
- La normal del plano dada en la entrada se normaliza.
- Un rayo paralelo a un plano, o que se aleja de él, no lo impacta.
- Un plano visto desde abajo informa `back`.
- `render` dibuja una esfera sombreada por normales, esferas sobre un plano y
  una esfera cercana que oculta a una lejana.
- Una normal de plano igual a cero y parámetros de material sobrantes
  producen `error: line N`, stdout vacío y código de salida 1.
