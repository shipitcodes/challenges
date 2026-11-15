## Luz que rebota

Hasta ahora un impacto simplemente devolvía un color. Las superficies reales
devuelven luz que llega desde otra parte: una pared mate la dispersa en todas
direcciones y un espejo la manda en una sola. Esta etapa convierte `trace` en
un pequeño **trazador de caminos**. En cada impacto el material elige una
dirección nueva, `trace` sigue el rayo rebotado y el color de la superficie
filtra lo que regresa. El cielo es la fuente de luz y las muestras de la
etapa 6 promedian el ruido.

## El trace recursivo

`trace(origin, d, depth, flujo)` ahora tiene un presupuesto de rebotes:

```mermaid
---
title: Una llamada a trace
---
flowchart TD
  A{"¿depth ≤ 0?"} -->|sí| B["devuelve negro"]
  A -->|no| C{"¿impacto más cercano en (0.001, ∞)?"}
  C -->|no| D["devuelve sky(d)"]
  C -->|sí| E{"material"}
  E -->|flat o normal| F["devuelve su color"]
  E -->|diffuse o metal| G["elige una dirección de rebote"]
  G --> H["trace(punto, nueva dirección, depth − 1)"]
  H --> I["devuelve albedo × color devuelto"]
```

`render` llama a `trace` con el `depth` actual (10 por defecto), así que un
camino tiene como máximo `depth` segmentos; cuando se acaba el presupuesto el
camino devuelve negro. El rayo rebotado parte del punto de impacto y usa la
normal de cara de la etapa 5. "albedo × color" es tu `mul`: componente a
componente.

**Difuso** (`diffuse r g b`): una superficie
[lambertiana](https://es.wikipedia.org/wiki/Reflectancia_lambertiana "Una superficie mate ideal cuyo brillo no depende del ángulo de observación").
Sumar un vector unitario aleatorio a la normal da direcciones repartidas
alrededor de la normal, más concentradas cerca de ella, que es exactamente la
caída con el coseno de una superficie mate.

```text
dir = normal + random_unit_vector()
si |dir.x| < 1e-8 y |dir.y| < 1e-8 y |dir.z| < 1e-8: dir = normal
devuelve albedo × trace(p, dir, depth - 1)
```

**Metal** (`metal r g b fuzz`): un espejo. La reflexión perfecta de `v`
respecto a la normal unitaria `n` es

$$
\text{reflect}(\mathbf{v}, \mathbf{n}) = \mathbf{v} - \mathbf{n}\,(2\,(\mathbf{v} \cdot \mathbf{n}))
$$

calculada como `v - n × (2 * dot(v, n))`. `fuzz` la difumina:

```text
dir = unit(reflect(d, normal))
si fuzz > 0: dir = dir + random_unit_vector() × fuzz
si dot(dir, normal) <= 0: devuelve negro      el rayo entró en la superficie
devuelve albedo × trace(p, dir, depth - 1)
```

Con `fuzz` 0 no se extrae ningún número aleatorio, así que un espejo perfecto
es determinista.

**Vector unitario aleatorio.** Usa muestreo por rechazo con el flujo del
píxel:

```text
repetir:
    x = -1 + 2 * random()        en este orden: x, y, z
    y = -1 + 2 * random()
    z = -1 + 2 * random()
    lensq = dot((x, y, z), (x, y, z))
    si 0 < lensq <= 1: devuelve unit((x, y, z))
```

Los puntos fuera de la esfera unitaria se descartan y se extraen tres números
nuevos.

**Cuándo se extraen números.** Un impacto difuso o de metal rugoso extrae sus
números **antes** de llamar a `trace` para el rebote, aunque esa llamada vaya
a devolver negro de inmediato porque `depth - 1` vale 0. Dentro de un píxel,
los rebotes de una muestra van después de sus desplazamientos y antes de la
siguiente muestra (consulta el diagrama de orden de la etapa 6).

## Comandos de esta etapa

- `depth D` fija el presupuesto de rebotes, un entero de 1 a 1000 (10 por
  defecto).
- `diffuse r g b` y `metal r g b fuzz` son materiales nuevos para `sphere` y
  `plane`. Los colores deben ser 0 o mayores y `fuzz` debe estar entre 0 y 1.
- `reflect vx vy vz nx ny nz` imprime `reflect(v, n)` tal como se da, sin
  normalizar ninguno de los vectores.
- `flat` y `normal` siguen devolviendo su color sin rebotar, así que todas las
  imágenes anteriores quedan igual.

### Ejemplo

```text
reflect 1 -1 0 0 1 0
image 3 1
viewport 1
depth 1
sphere 0 0 -1 0.4 diffuse 0.5 0.5 0.5
sphere 1 0 -1 0.4 flat 0.2 0.5 0.9
render
```

imprime

```text
1.000000 1.000000 0.000000
P3
3 1
255
221 236 255
0 0 0
114 181 242
```

Con `depth 1` la esfera difusa no tiene presupuesto para su rebote y sale
negra. La esfera plana no rebota y conserva su color.

![Tres esferas sobre suelo amarillo: un espejo a la izquierda, una esfera difusa azul en el centro y un metal dorado rugoso a la derecha](assets/materials.png "Difuso, espejo y metal rugoso, 32×24 píxeles con 8 muestras")

El límite de profundidad se ve fácilmente entre dos espejos enfrentados: cada
rebote extra revela otro reflejo del suelo y de la esfera naranja.

![El mismo pasillo de dos espejos enfrentados renderizado con profundidad 2 y profundidad 6](assets/mirror-depth.png "Espejos enfrentados: profundidad 2 a la izquierda, profundidad 6 a la derecha")

## Cómo implementarlo

- Pasa el flujo y la profundidad restante por `trace`; la recursión es la
  traducción más directa. Si prefieres un ciclo, conserva las mismas
  extracciones en el mismo orden. Multiplicar los albedos de izquierda a
  derecha en lugar de derecha a izquierda solo cambia los últimos bits, y las
  pruebas dejan margen para eso.
- Ten en cuenta la extensión de la etapa 8: un impacto difuso devolverá
  `albedo × (direct + incoming)`, donde `direct` es `(0, 0, 0)` sin luces, así
  que escribir ahora `albedo × (cero + incoming)` no cambia nada.
- Al perfilar cuenta caminos, no píxeles; el ciclo interno ahora es la
  consulta a la escena dentro de `trace`.

## Pruébalo en tu máquina

```sh
printf 'image 32 24\ncamera 0 0.3 1.6 0 0 -1 0 1 0\nviewport 1.1\nsamples 16\nplane 0 -0.5 0 0 1 0 diffuse 0.8 0.8 0.05\nsphere 0 0 -1 0.5 diffuse 0.1 0.2 0.5\nsphere -1.05 0 -1 0.5 metal 0.8 0.8 0.8 0\nrender\n' | ./.shipcode/app > materiales.ppm
```

Prueba con 400×300 y 64 muestras para una imagen detallada; tarda más pero
usa la misma escena.

## Pistas de depuración

- Las imágenes salen mucho más oscuras o claras en todas partes: revisa que
  multipliques por el albedo y que devuelvas negro solo cuando `depth ≤ 0`.
- Motas negras sobre superficies difusas ("acné de sombra"): el rayo
  rebotado chocó con su propia superficie; la consulta a la escena debe usar
  `tmin = 0.001`.
- Un espejo perfecto no coincide: refleja la dirección del rayo **sin
  normalizar** y luego normaliza, y no extraigas un vector aleatorio cuando
  `fuzz` es 0.
- Todo coincide con `samples 1` y `depth 1` pero no con más rebotes: el orden
  de las extracciones difiere. Revisa el orden x, y, z y que rechaces puntos
  con `lensq > 1` (no `≥ 1`) o `lensq = 0`.
- Los pasillos de espejos quedan negros: los rayos absorbidos (`dot ≤ 0`)
  devuelven negro, pero una reflexión válida debe continuar con `depth - 1`.

## Criterios de aceptación

- `reflect` refleja vectores respecto a una normal.
- Con `depth 1`, las superficies difusas salen negras y las planas conservan
  su color.
- Una esfera difusa sobre suelo difuso se renderiza con rebotes trazados.
- La luz rebotada se tiñe con el albedo de cada superficie.
- Un espejo perfecto (fuzz 0) refleja la escena.
- La rugosidad difumina el reflejo.
- Los espejos enfrentados se detienen en el límite de profundidad
  (profundidad 2 y profundidad 6).
- Se renderizan juntas esferas difusa, espejo y metal rugoso.
- Una rugosidad mayor que 1, la profundidad 0 y un color difuso negativo
  producen `error: line N`, stdout vacío y código de salida 1.
