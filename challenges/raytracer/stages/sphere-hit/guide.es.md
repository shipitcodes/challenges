## El primer objeto

Tu cámara ya lanza un rayo por píxel y todos los rayos ven el cielo. Ahora la
escena recibe su primer objeto: una **esfera**. Encontrar dónde un rayo toca
una esfera significa resolver una ecuación cuadrática, y elegir la raíz
correcta es donde se esconden casi todos los errores. También añades una
consulta `hit` para revisar los números antes de mirar imágenes.

## Las matemáticas

Un punto $\mathbf{p}$ está sobre una esfera de centro $\mathbf{c}$ y radio
$r$ cuando $(\mathbf{p} - \mathbf{c}) \cdot (\mathbf{p} - \mathbf{c}) = r^2$.
Sustituye el rayo $\mathbf{p}(t) = \mathbf{o} + t\,\mathbf{d}$ y escribe
$\mathbf{oc} = \mathbf{c} - \mathbf{o}$:

$$
(\mathbf{d} \cdot \mathbf{d})\,t^2 - 2\,(\mathbf{d} \cdot \mathbf{oc})\,t + (\mathbf{oc} \cdot \mathbf{oc} - r^2) = 0
$$

Con $a = \mathbf{d} \cdot \mathbf{d}$, $h = \mathbf{d} \cdot \mathbf{oc}$ y
$c = \mathbf{oc} \cdot \mathbf{oc} - r^2$, la
[fórmula general](https://es.wikipedia.org/wiki/Ecuación_de_segundo_grado "Resuelve at² + bt + c = 0; el signo del discriminante indica cuántas raíces reales hay")
se simplifica a

$$
t = \frac{h \pm \sqrt{h^2 - a\,c}}{a}
$$

Un discriminante negativo significa que el rayo no toca la esfera. Cero
significa que la roza (un rayo tangente sí cuenta como impacto). Positivo
significa que entra y sale.

## Procedimiento exacto

Para una esfera y un intervalo de valores válidos de `t`, `(tmin, tmax)`:

```text
oc   = center - origin
a    = dot(d, d)
h    = dot(d, oc)
c    = dot(oc, oc) - radius * radius
disc = h * h - a * c
si disc < 0: no hay impacto
s    = sqrt(disc)
t    = (h - s) / a                      la raíz cercana
si no (tmin < t < tmax):
    t = (h + s) / a                     la raíz lejana
    si no (tmin < t < tmax): no hay impacto
```

Ambas comparaciones son **estrictas**. Todos los rayos del proyecto usan
`tmin = 0.001` y `tmax = +∞`. El `tmin` pequeño importa más adelante: un rayo
que sale de una superficie no debe chocar con esa misma superficie en
`t ≈ 0`. Cuando el rayo empieza dentro de la esfera, la raíz cercana queda
detrás y la respuesta es la lejana. Cuando la esfera está detrás del rayo, se
rechazan ambas raíces.

El punto de impacto es `origin + d × t`, calculado componente a componente
como `ox + dx * t`. Como `d` no está normalizada, `t` se mide en unidades de
`d`: duplicar `d` reduce `t` a la mitad y da el mismo punto.

**Varios objetos.** La escena es una lista de objetos en el orden en que se
declaran. Para encontrar el impacto más cercano, prueba los objetos en orden;
cada vez que uno se impacte, ajusta `tmax` a su `t` antes de probar el
siguiente. La etapa 5 lo prueba a fondo. Impleméntalo ya, porque tu ciclo de
render lo necesita.

## Comandos de esta etapa

- `sphere cx cy cz r MATERIAL` añade una esfera. El radio debe ser mayor que
  0 y el material es obligatorio.
- Un **material** es un nombre seguido de sus parámetros, con la cantidad
  exacta. Esta etapa tiene uno: `flat r g b`, un color sin iluminación que se
  devuelve tal cual (los tres valores 0 o mayores). Las etapas siguientes
  añaden más materiales. Un nombre que nunca forma parte del lenguaje, como
  `plasma`, es un error, igual que omitir el material.
- `hit ox oy oz dx dy dz` lanza un rayo a la escena e imprime `t px py pz`
  del impacto más cercano, o `miss`. Una dirección cero es un error.
- `render` ahora colorea cada píxel con el material del impacto más cercano,
  o con el cielo si el rayo no toca nada.

### Ejemplo

```text
sphere 0 0 -1 0.5 flat 0.9 0.2 0.1
hit 0 0 0 0 0 -1
hit 0 0 0 0 1 0
hit 0 0 -1 0 0 -1
image 3 3
viewport 1
render
```

imprime

```text
0.500000 0.000000 0.000000 -0.500000
miss
0.500000 0.000000 0.000000 -1.500000
P3
3 3
255
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
242 114 80
```

El primer rayo entra por el frente de la esfera en `t = 0.5`. El segundo
apunta hacia arriba y no la toca. El tercero empieza en el centro, así que la
raíz cercana es negativa y se usa la lejana, `t = 0.5`. Con `viewport 1` los
nueve centros de píxel de la imagen de 3×3 caen sobre la esfera.

![Dos esferas de color plano, azul y amarilla, sobre el cielo predeterminado](assets/flat-spheres.png "Dos esferas planas de las pruebas, 20×10 píxeles ampliados 8 veces")

## Cómo implementarlo

- Representa un objeto como los datos de su forma más su material. Funciona
  una unión etiquetada, un enum o una interfaz con una implementación por
  forma. Los planos llegan en la etapa siguiente.
- Escribe `hit_sphere(esfera, origen, dir, tmin, tmax)` que devuelva "sin
  impacto" o `t`. Calcula el punto de impacto una sola vez, para el ganador.
- Interpreta el material con una función que las etapas siguientes amplíen.

## Pruébalo en tu máquina

```sh
printf 'sphere 0 0 -1 0.5 flat 0.9 0.2 0.1\nhit 0 0 -0.5 0 0 1\nhit 0 0 -0.5 0 0 -1\n' | ./.shipcode/app
```

Un rayo que parte de la superficie y apunta hacia fuera no impacta (sus
raíces son `t = −1` y `t = 0`), mientras que el mismo rayo apuntando hacia dentro impacta
el lado opuesto en `t = 1`.

## Pistas de depuración

- Aparecen impactos detrás de la cámara: aceptaste `t` negativos; revisa
  `tmin < t`.
- La prueba desde dentro informa la raíz cercana: tras rechazar la raíz
  cercana debes probar la lejana.
- Un rayo tangente no impacta: solo `disc < 0` es fallo; `disc = 0` es
  impacto.
- `t` difiere por un factor de 2: mezclaste la fórmula simplificada con $h$ y
  la de libro con $b = -2h$.
- La prueba que parte de la superficie impacta en `t = 0`: la comparación
  debe ser estricta (`0.001 < t`).

## Criterios de aceptación

- Un rayo que impacta una esfera de frente informa la raíz cercana y su
  punto.
- Un discriminante negativo imprime `miss`.
- Un rayo que empieza dentro de la esfera usa la raíz lejana.
- Una esfera detrás del rayo se ignora.
- `t` escala con la longitud de la dirección y el punto no cambia.
- Un rayo tangente (discriminante exactamente cero) es un impacto.
- Se ignoran las raíces con `t ≤ 0.001`.
- Un rayo oblicuo da el `t` y el punto exactos de las fórmulas.
- `render` dibuja una esfera plana y dos esferas planas separadas sobre el
  cielo.
- Un radio cero, un material desconocido, un material faltante y una
  dirección de `hit` igual a cero producen `error: line N`, stdout vacío y
  código de salida 1.
