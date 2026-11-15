## Una lente real y las escenas finales

Tu renderizador ya tiene todos los materiales, luces, sombras y antialiasing.
Su cámara sigue siendo estenopeica: todos los rayos parten exactamente del
mismo punto, así que todo sale enfocado. Las lentes reales tienen una
**apertura**. Los rayos parten de cualquier punto de un disco pequeño y
convergen en un plano, la **distancia de enfoque**, de modo que los objetos
sobre ese plano salen nítidos y todo lo que está más cerca o más lejos se
desenfoca. Esta etapa añade esa
[profundidad de campo](https://es.wikipedia.org/wiki/Profundidad_de_campo "El rango de distancias que se ven aceptablemente nítidas en una imagen")
y luego renderiza las escenas más pesadas del proyecto.

## La cámara de lente delgada

Las fórmulas de la etapa 3 ya colocan el viewport a la distancia `focus` y
escalan su altura por `focus`. Hasta ahora `focus` valía 1. El comando
`lens radius focus` fija ambos valores:

- `focus` mueve el plano donde convergen los rayos. El campo de visión no
  cambia, porque el viewport crece con la distancia.
- `radius` es el radio del disco de la lente, en unidades de la escena. Con
  radio 0 la cámara es estenopeica y no extrae números aleatorios.

Calcula una vez por render `disk_u = u × radius` y `disk_v = v × radius`.
Después, en cada muestra y tras los desplazamientos de píxel de la etapa 6:

```text
si radius > 0:
    (dx, dy) = random_in_unit_disk()
    origin   = (from + disk_u × dx) + disk_v × dy
si no:
    origin   = from
direction = pixel(i + ox, j + oy) - origin
```

y el punto del disco se extrae por rechazo:

```text
random_in_unit_disk():
    repetir:
        x = -1 + 2 * random()          primero x, luego y
        y = -1 + 2 * random()
        si x * x + y * y < 1: devuelve (x, y)
```

Todos los rayos de un píxel apuntan al mismo punto del plano de enfoque, así
que un punto sobre ese plano cae en el mismo píxel sin importar la muestra de
la lente. Por eso se ve nítido. Los números de la lente van después de los
desplazamientos de la muestra y antes de los rebotes del camino (consulta el
diagrama de la etapa 6). Con una sola muestra por píxel no hay
desplazamiento, pero la lente sí se muestrea.

`ray i j` sigue imprimiendo el rayo estenopeico desde `from` hasta el centro
del píxel, que ahora está sobre el plano de enfoque, así que su dirección
escala con `focus`.

### Ejemplo

```text
image 4 2
ray 0 0
lens 0.1 2
ray 0 0
```

imprime

```text
0.000000 0.000000 0.000000 -1.500000 0.500000 -1.000000
0.000000 0.000000 0.000000 -3.000000 1.000000 -2.000000
```

Con `focus 2` el viewport está al doble de distancia y es el doble de grande,
así que la dirección se duplica. El radio de la lente no afecta a `ray`.

![La misma escena de tres esferas enfocada en la esfera roja cercana y en la esfera azul lejana](assets/focus-near-far.png "Izquierda: focus 1.45, la esfera cercana sale nítida. Derecha: focus 4.3, la esfera lejana sale nítida")

## Comandos de esta etapa

- `lens radius focus` fija el radio de la lente (0 o mayor) y la distancia de
  enfoque (mayor que 0). El valor predeterminado es `lens 0 1`, que deja todas
  las imágenes anteriores sin cambios.

## Rendimiento

Las dos últimas pruebas son las escenas más pesadas: una escena de muestra
con todas las funciones a 32 muestras por píxel y un campo de 124 esferas a
24 muestras con ocho rebotes. El límite de tiempo es de **30 segundos por
prueba**, mucho más de lo que necesita una implementación razonable. Las
soluciones de referencia tardan alrededor de 1 segundo de CPU en TypeScript y
bastante menos de 0.1 segundos en C++ y Rust. Las pruebas revisan la imagen,
no tu velocidad, así que no optimices para el sandbox. Usa el límite como red
de seguridad y mide en tu propia máquina:

```sh
time ./.shipcode/app < escena.txt > salida.ppm
```

Dónde se va el tiempo, más o menos en orden:

- **La consulta a la escena.** Cada rebote prueba todos los objetos, y los
  rayos de sombra vuelven a probarlos por cada luz. Evita en `hit_sphere`
  cualquier trabajo que no dependa del rayo; si quieres, precalcula
  `radius × radius` (el valor es el mismo).
- **Asignaciones de memoria.** Los vectores son tres doubles. Pásalos por
  valor (C++, Rust); en TypeScript los objetos literales simples son rápidos,
  pero evita crear arreglos o closures por rayo.
- **Opciones de compilación.** Los starters ya compilan C++ con `-O2` y Rust
  con `-C opt-level=3`. Una compilación de depuración es muchas veces más
  lenta. Nunca añadas `-ffast-math`: cambia el redondeo y rompe las imágenes
  esperadas.
- **Para ir más lejos.** Una jerarquía de volúmenes envolventes (BVH) hace
  que la consulta sea logarítmica en el número de objetos, y los flujos
  independientes por píxel te permiten renderizar filas en hilos paralelos.
  Ninguna de las dos es necesaria para aprobar, y la salida debe conservar el
  orden de los píxeles.

Para ver lo que puede hacer tu renderizador, renderiza la escena de muestra
a un tamaño mayor. La imagen de abajo es la prueba `final-showcase-scene` a
256×192 con 256 muestras:

![Una esfera de cristal frente a una esfera difusa roja y una esfera de metal pulido, con una profundidad de campo suave](assets/showcase-large.png "La escena final renderizada a 256×192 con 256 muestras por píxel")

## Cómo implementarlo

- Guarda `radius` y `focus` en el estado de la escena y calcula `disk_u` y
  `disk_v` con el resto de la cámara al empezar `render`.
- Extrae el punto de la lente dentro del ciclo de muestras, después de `ox` y
  `oy` y antes de llamar a `trace`.
- Perfila antes de optimizar. La sorpresa habitual es una función que llamas
  muchas más veces de lo que creías.

## Pruébalo en tu máquina

```sh
printf 'image 64 48\ncamera 0 0.3 1 0 0 -1 0 1 0\nviewport 1.2\nsamples 32\nlens 0.25 1.45\nplane 0 -0.5 0 0 1 0 diffuse 0.5 0.6 0.4\nsphere -0.55 -0.2 -0.4 0.3 diffuse 0.9 0.3 0.2\nsphere 0.1 0 -1.6 0.5 metal 0.8 0.8 0.8 0\nsphere 1.1 0 -3.2 0.5 diffuse 0.2 0.4 0.9\nrender\n' | ./.shipcode/app > enfoque.ppm
```

## Pistas de depuración

- Toda la imagen sale desenfocada: el rayo debe apuntar al punto del píxel
  sobre el plano de enfoque, `pixel(...) - origin`, no seguir la dirección
  estenopeica desde el nuevo origen.
- El enfoque es correcto pero el campo de visión cambia con `focus`: la
  altura del viewport debe ser `viewport × focus` y la esquina usa
  `w × focus`.
- Las imágenes coinciden con radio 0 pero no con lente: revisa el orden de
  extracción (desplazamientos, luego x del disco, luego y del disco) y la
  prueba estricta `< 1`.
- `lens-with-single-sample` falla y las demás pruebas de lente pasan: con una
  muestra no hay desplazamientos, pero aun así debes extraer el punto de la
  lente.
- Una prueba pesada excede el tiempo en tu máquina: confirma las opciones de
  compilación optimizada y busca asignaciones por rayo o una configuración de
  cámara repetida.

## Criterios de aceptación

- `ray` coloca el viewport a la distancia de enfoque (las direcciones escalan
  con `focus`) e ignora el radio de la lente.
- Con una muestra por píxel la lente se sigue muestreando.
- Enfocar la esfera cercana la mantiene nítida y desenfoca las lejanas.
- Mover el enfoque a la esfera lejana la vuelve nítida y desenfoca el primer
  plano.
- La escena final de muestra se renderiza con todas las funciones activas.
- La escena de 124 esferas se renderiza dentro del límite de tiempo.
- Un radio de lente negativo y una distancia de enfoque igual a 0 producen
  `error: line N`, stdout vacío y código de salida 1.
