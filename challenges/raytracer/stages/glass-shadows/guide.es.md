## Objetos transparentes y fuentes de luz reales

Tu trazador de caminos maneja superficies mate y metálicas iluminadas por el
cielo. Esta etapa añade los dos ingredientes que faltan para el aspecto
clásico: el **cristal**, que desvía la luz al entrar y al salir, y las
**luces puntuales**, cuya luz bloquean los objetos para formar **sombras**.

## Cristal: refracción, reflexión interna total y Schlick

Cuando la luz pasa de un medio con índice $\eta$ a otro con índice $\eta'$ se
desvía según la
[ley de Snell](https://es.wikipedia.org/wiki/Ley_de_Snell "η sen θ = η′ sen θ′: la relación entre los ángulos de incidencia y de refracción"),
$\eta \sin\theta = \eta' \sin\theta'$. Un material `glass ior` tiene índice
`ior` por dentro y 1 por fuera, así que el cociente $\eta / \eta'$ es
`1 / ior` cuando el rayo entra (`front` es verdadero) e `ior` cuando sale. Si
`ratio × sen θ > 1` no existe rayo refractado: es la **reflexión interna
total**. Aun cuando la refracción es posible, el cristal refleja parte de la
luz, más en ángulos rasantes. La
[aproximación de Schlick](https://en.wikipedia.org/wiki/Schlick%27s_approximation "Una aproximación polinómica de la reflectancia de Fresnel: R0 + (1 − R0)(1 − cos θ)^5")
da esa fracción, y el renderizador la usa como probabilidad.

La dispersión del cristal, en este orden:

```text
ratio = front ? 1 / ior : ior
ud    = unit(d)
cos   = min(dot(-ud, normal), 1)
sin   = sqrt(1 - cos * cos)
si ratio * sin > 1:                       reflexión interna total
    dir = reflect(ud, normal)             no se extrae número aleatorio
si no, si schlick(cos, ratio) > random(): se extrae un número
    dir = reflect(ud, normal)
si no:
    dir = refract(ud, normal, ratio)
devuelve trace(p, dir, depth - 1)         el cristal claro no absorbe nada
```

Con las funciones auxiliares

```text
refract(uv, n, ratio):
    cos  = min(dot(-uv, n), 1)
    perp = (uv + n × cos) × ratio
    par  = n × (-sqrt(abs(1 - dot(perp, perp))))
    devuelve perp + par

schlick(cos, ratio):
    r0 = (1 - ratio) / (1 + ratio)
    r0 = r0 * r0
    m  = 1 - cos
    m2 = m * m
    m5 = (m2 * m2) * m                     la quinta potencia, multiplicando
    devuelve r0 + (1 - r0) * m5
```

`pow(m, 5)` sería más corto, pero no está garantizado que `pow` redondee
igual en todos los lenguajes; tres multiplicaciones sí.

## Luces puntuales y rayos de sombra

`light px py pz r g b` es un punto que emite el color `(r, g, b)`. Los valores
pueden pasar de 1 porque la luz disminuye con el cuadrado de la distancia.
Las luces no son objetos: los rayos nunca las impactan y no reciben índice de
objeto. Solo las superficies **difusas** reciben luz directa; los espejos y
el cristal muestran las luces únicamente a través de lo que reflejan o
transmiten.

Para un punto `p` con normal de cara `n`, la luz directa es una suma sobre las
luces en orden de declaración:

```text
direct = (0, 0, 0)
para cada luz:
    to = light.pos - p
    d2 = dot(to, to)
    si d2 == 0: omite esta luz
    c  = dot(n, unit(to))
    si c > 0 y el rayo de sombra está libre:
        direct = direct + light.color × (c / d2)
```

El **rayo de sombra** parte de `p` con dirección `to` (sin normalizar), así
que la luz queda exactamente en `t = 1`. Está libre cuando ningún objeto se
impacta con `0.001 < t < 1`: los objetos más allá de la luz no la bloquean.
Todo objeto proyecta sombra, incluido el cristal (una simplificación).

Las superficies difusas ahora devuelven

```text
albedo × (direct(p, normal) + incoming)
```

donde `incoming` es el rayo rebotado de la etapa 7. La luz directa no extrae
números aleatorios. Sin luces, `direct` vale cero y todas las imágenes
anteriores quedan igual.

## Comandos de esta etapa

- `glass ior` es un material nuevo; `ior` debe ser mayor que 0.
- `light px py pz r g b` añade una luz puntual; los valores de color deben ser
  0 o mayores.
- `schlick cos ratio` imprime `schlick(cos, ratio)`.
- `refract ux uy uz nx ny nz ratio` imprime `refract(u, n, ratio)`, o
  `total-internal-reflection` cuando `ratio × sin > 1`. `u` y `n` se usan tal
  como se dan: pasa vectores unitarios con `u` apuntando contra `n`, como
  hacen las pruebas.
- `direct px py pz nx ny nz` imprime la luz directa en el punto `p` con normal
  `n`, usando las luces y objetos actuales.

### Ejemplo

```text
schlick 0.5 1.5
refract 0.6 -0.8 0 0 1 0 0.666667
refract 0.8 -0.6 0 0 1 0 1.5
light 0 2 0 4 4 4
direct 0 0 0 0 1 0
sphere 0 1 0 0.25 flat 1 1 1
direct 0 0 0 0 1 0
```

imprime

```text
0.070000
0.400000 -0.916515 0.000000
total-internal-reflection
1.000000 1.000000 1.000000
0.000000 0.000000 0.000000
```

Al entrar al cristal a 37° de la normal, el rayo se desvía a unos 24°. Salir
del cristal a 53° es imposible (`1.5 × 0.8 = 1.2 > 1`). La luz de intensidad
4 a distancia 2 da `4 × 1 / 4 = 1`, hasta que una esfera a altura 1 la
bloquea.

![Una esfera roja sobre un suelo gris iluminada por una luz puntual, con una sombra negra nítida](assets/hard-shadow.png "Solo luz directa, profundidad 1: el rayo de sombra decide cada píxel del suelo")

![Una esfera de cristal, una esfera difusa roja y una esfera metálica sobre un suelo bajo dos luces](assets/lit-scene.png "Cristal, difuso y metal con dos luces, 32×24 píxeles con 8 muestras")

## Cómo implementarlo

- Añade el cristal como un tercer caso de dispersión junto a difuso y metal;
  necesita `front` del registro de impacto.
- Reutiliza la consulta a la escena para los rayos de sombra con `tmax = 1`.
  Cualquier impacto significa bloqueo, así que puedes detenerte en el
  primero.
- Escribe `refract` y `schlick` como funciones libres para que las consultas
  impriman exactamente lo que usa el renderizador.
- Con `depth 1` una superficie difusa muestra solo luz directa: una forma
  fácil de revisar las sombras antes de que los rebotes añadan ruido.

## Pruébalo en tu máquina

```sh
printf 'image 32 24\ncamera 0 1 1.5 0 0 -1 0 1 0\nviewport 1.2\nsky 0.05 0.05 0.08 0.1 0.1 0.15\ndepth 1\nplane 0 -0.5 0 0 1 0 diffuse 0.8 0.8 0.8\nsphere 0 0 -1 0.5 diffuse 0.9 0.3 0.2\nlight 1.5 2 0 6 6 6\nrender\n' | ./.shipcode/app > sombra.ppm
```

## Pistas de depuración

- El cristal parece una bola negra: usaste `ior` en lugar de `1 / ior` al
  entrar, u olvidaste invertir el cociente cuando `front` es falso.
- El cristal coincide con una muestra pero no con ocho: extrae el número
  aleatorio solo cuando la refracción es posible, después de la prueba de
  reflexión interna total.
- Los objetos detrás de una luz siguen proyectando sombra: el rayo de sombra
  debe detenerse en `t < 1`; no normalices su dirección.
- Las sombras tienen motas: los rayos de sombra necesitan `tmin = 0.001` como
  cualquier otro rayo.
- Las superficies iluminadas salen demasiado brillantes: divide entre `d2`,
  la distancia al cuadrado, después de multiplicar por el coseno.

## Criterios de aceptación

- `schlick` coincide en varios ángulos, con la quinta potencia calculada
  multiplicando.
- `refract` deja sin cambio un rayo que incide de frente y desvía un rayo
  oblicuo hacia la normal al entrar al cristal.
- Se detecta la reflexión interna total al salir del cristal con un ángulo
  pronunciado.
- `direct` pondera la luz por el coseno y el inverso del cuadrado de la
  distancia.
- Un objeto entre el punto y la luz la bloquea, mientras que los objetos más
  allá de la luz no.
- Las luces visibles se suman y se omiten las que están detrás de la
  superficie.
- `render` muestra una sombra dura con profundidad 1, una esfera de cristal y
  una escena iluminada que combina todos los materiales.
- Un índice de refracción igual a 0 y un color de luz negativo producen
  `error: line N`, stdout vacío y código de salida 1.
