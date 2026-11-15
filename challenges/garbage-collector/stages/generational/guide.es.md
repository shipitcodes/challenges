## La mayoría de los objetos muere joven

Ya tienes un recolector completo que se dispara solo, y mediste que su trabajo crece con **todo** lo que está vivo. Pero la mayoría de los objetos muere poco después de crearse, mientras que los supervivientes suelen vivir mucho: es la _hipótesis generacional_ que aprovechan runtimes como [.NET](https://learn.microsoft.com/es-mx/dotnet/standard/garbage-collection/fundamentals "El recolector de .NET divide el heap en generaciones y promueve los objetos que sobreviven a las recolecciones") y [V8](https://v8.dev/blog/trash-talk "V8 recolecta seguido su generación joven y usa una barrera de escritura para recordar los punteros de viejos a jóvenes"). Una **recolección menor** solo mira los objetos jóvenes, así que su costo depende de cuántos de ellos sobreviven, no del tamaño de todo el heap.

En este heap los objetos no se mueven entre espacios: la generación es una propiedad de la cabecera (su edad). El vivero es el conjunto de objetos jóvenes, estén donde estén.

## Modo generacional

Dos opciones nuevas de `heap` lo activan:

- `promote=<P>`, con $1 \le P \le 7$: activa el modo generacional. Sin ella, nada de esta etapa aplica y las etapas anteriores se comportan igual.
- `nursery=<Y>`, con $1 \le Y \le$ tamaño del heap: requiere `promote` y activa las recolecciones menores automáticas (descritas más abajo).

Las instrucciones `minor` y `remembered` requieren `promote`; sin ella son errores de validación, igual que `nursery` sin `promote`.

## Edad y generación

- Todo objeto nuevo tiene **edad 0** (bits 57–59 de la cabecera).
- Un objeto es **joven** mientras su edad sea menor que $P$ y **viejo** cuando su edad es igual a $P$.
- La edad **aumenta en 1 cada vez que el objeto sobrevive a una recolección siendo joven**, y solo entonces: ni asignar, ni `store`, ni ninguna otra instrucción la cambian.
- Cuando la edad llega a $P$, el objeto se **promueve**: desde entonces es viejo y su edad se queda en $P$.

En modo generacional, `print` y `walk` agregan la generación después de cada objeto: ` (age <a>)` para los jóvenes y ` (old)` para los viejos. `peek` muestra la edad en los bits de la cabecera; un objeto con edad 1 tiene la cabecera `02…`, porque $2^{57}$ es `0200000000000000`.

## La barrera de escritura y el conjunto recordado

Una recolección menor no recorre los objetos viejos. Si un objeto viejo tiene el único puntero hacia uno joven, el recolector nunca lo encontraría, así que el programa debe anotarlo en el momento en que se escribe. Ese es el trabajo de la **barrera de escritura**:

**Cuando `store` escribe en un objeto viejo una referencia a un objeto joven, el objeto viejo entra al conjunto recordado** (si no estaba ya).

| `store` en…     | valor guardado         | ¿entra al conjunto recordado? |
| --------------- | ---------------------- | ----------------------------- |
| un objeto viejo | referencia a uno joven | sí                            |
| un objeto viejo | referencia a uno viejo | no                            |
| un objeto viejo | `nil` o entero         | no                            |
| un objeto joven | cualquiera             | no                            |

`mov`, `push` y `pop` no tocan el conjunto recordado: los registros y la pila son raíces y se revisan en cada recolección. Sobrescribir después el campo tampoco quita nada: el conjunto recordado solo se reduce cuando una recolección lo reconstruye.

`remembered` imprime el conjunto en orden creciente de dirección: `remembered: @<dirección> @<dirección>`, o `remembered: none`.

## La recolección menor

`minor` ejecuta una recolección menor en cuatro pasos, **en este orden**:

1. **Alcanzabilidad.** Los objetos jóvenes vivos son los que se alcanzan desde:
   - las referencias de los registros y la pila que apuntan a objetos jóvenes;
   - los campos puntero, hacia objetos jóvenes, de cada objeto del conjunto recordado;

   y, a partir de ahí, siguiendo solo campos puntero que llevan a objetos jóvenes. Los objetos viejos no se marcan ni se recorren.

2. **Liberación.** Cada objeto joven que no se alcanzó se libera, sin importar su edad. Los objetos viejos nunca se liberan en una recolección menor, aunque nadie los alcance. El espacio libre se fusiona como siempre.
3. **Envejecimiento.** Cada objeto joven superviviente envejece 1; los que llegan a $P$ se promueven.
4. **Reconstrucción del conjunto recordado.** Al terminar contiene **exactamente** los objetos viejos que tienen al menos un campo puntero hacia un objeto joven. Eso incluye a los objetos recién promovidos que todavía apuntan a hijos jóvenes.

Su línea tiene el mismo formato que las demás, con `minor` como tipo y la cantidad de promovidos:

```text
gc <n> minor manual: marked=<objetos>/<bytes> freed=<objetos>/<bytes> promoted=<objetos> used=<usados>/<heap>
```

`marked` cuenta solo objetos jóvenes (los supervivientes) y `freed`, solo jóvenes. Ahí está el ahorro: los objetos viejos no cuestan nada.

```mermaid
---
title: Qué alcanza una recolección menor
---
flowchart LR
  r0["r0 (raíz)"] --> O1["@0 viejo"]
  O1 -. "no se recorre" .-> Y1["@16 joven"]
  RS["conjunto recordado"] --> O2["@40 viejo"]
  O2 -- "campo 0" --> Y2["@56 joven: sobrevive"]
  Y2 --> Y3["@80 joven: sobrevive"]
  Y4["@96 joven, edad 2: se libera"]
```

Si `@16` solo se alcanzara a través de `@0` y `@0` no estuviera en el conjunto recordado, la barrera habría fallado: por eso todo guardado de viejo a joven debe pasar por ella.

## Recolecciones completas en modo generacional

`gc` (y las recolecciones automáticas de `threshold`) siguen siendo completas: marcan desde las raíces en ambas generaciones, sin necesitar el conjunto recordado, y liberan todo objeto sin marca, joven o viejo. Sus supervivientes siguen los pasos 3 y 4: los jóvenes envejecen y pueden promoverse, y el conjunto recordado se reconstruye. En modo generacional su línea también incluye `promoted=`.

## El vivero automático

Con `nursery=Y`, antes de cada asignación de $S$ bytes: si la suma de los tamaños de los objetos jóvenes más $S$ supera $Y$, ejecuta una recolección menor marcada `auto`. Después aplica la regla de `threshold` como antes (si existe), así que la misma asignación puede disparar primero una menor y luego una completa.

## Ejemplo

Un padre que se promueve mientras todavía apunta a un hijo joven entra al conjunto recordado y, desde entonces, mantiene vivo al hijo:

```text
heap 128 promote=2
new r0 p
minor
new r1 i
store r0.0 r1
mov r1 nil
remembered
minor
remembered
walk
minor
remembered
walk
```

```text
gc 1 minor manual: marked=1/16 freed=0/0 promoted=0 used=16/128
remembered: none
gc 2 minor manual: marked=2/32 freed=0/0 promoted=1 used=32/128
remembered: @0
walk: used=32/128
  @0 record 16 [@16] (old)
  @16 record 16 [0] (age 1)
  @32 free 96
gc 3 minor manual: marked=1/16 freed=0/0 promoted=1 used=32/128
remembered: none
walk: used=32/128
  @0 record 16 [@16] (old)
  @16 record 16 [0] (old)
  @32 free 96
```

- El `store` ocurre mientras el padre es joven (edad 1): no hay barrera y el conjunto sigue vacío.
- En la segunda menor, el padre se alcanza desde `r0` y su hijo a través de él; ambos envejecen y el padre se promueve. El paso 4 lo pone en el conjunto recordado porque apunta a un hijo joven.
- En la tercera, `r0` apunta a un objeto viejo que no se recorre; el hijo sobrevive gracias al conjunto recordado, se promueve y el conjunto queda vacío.

Y un objeto sostenido directamente por una raíz siempre sobrevive, aunque tenga edad 0:

```text
heap 128 promote=2
new r0 ii
store r0.0 11
new r1 ii
store r1.0 22
mov r1 nil
minor
walk
```

```text
gc 1 minor manual: marked=1/24 freed=1/24 promoted=0 used=24/128
walk: used=24/128
  @0 record 24 [11, 0] (age 1)
  @24 free 104
```

## Cómo implementarlo

- Lee y escribe la edad con un desplazamiento y una máscara de 3 bits sobre la cabecera. Deduce "joven" y "viejo" de la edad y de $P$; no guardes una segunda copia.
- Implementa la barrera dentro de `store`, después de escribir el campo. Para el conjunto recordado basta con una lista de direcciones y una revisión de pertenencia; imprímela ordenada.
- Parametriza tu marcado con un modo "solo jóvenes" en lugar de escribir otro: la misma lista de trabajo, otras semillas y un filtro sobre los destinos.
- Aplica los pasos 3 y 4 al final de toda recolección, menor o completa, después de liberar.

## Cómo probar localmente

```sh
printf 'heap 128 promote=1\nnew r0 p\nminor\nnew r1 i\nstore r0.0 r1\nmov r1 nil\nremembered\nminor\nprint r0\n' | ./.shipcode/app
```

## Pistas de depuración

- **Se libera un objeto sostenido por una raíz:** estás decidiendo por edad antes que por alcanzabilidad; primero calcula qué se alcanza y después envejece.
- **Desaparece un objeto joven que solo se alcanza desde uno viejo:** la barrera no lo anotó, o la recolección menor no usa el conjunto recordado.
- **El conjunto recordado lista un objeto viejo cuyos hijos ya son viejos:** no lo reconstruiste después de promover.
- **Un padre recién promovido pierde a su hijo joven en la siguiente menor:** el paso 4 también debe considerar a los objetos promovidos en esta recolección.
- **Las edades cambian después de `gc`:** en modo generacional las recolecciones completas también envejecen a los supervivientes; revisa que apliques la misma regla.

## Criterios de aceptación

- Los objetos nuevos empiezan jóvenes con edad 0, visible en `print`, `walk` y `peek`.
- Un objeto de edad 0 sostenido por una raíz sobrevive a una recolección menor y envejece.
- Un objeto joven inalcanzable se libera sin importar su edad.
- Un objeto se vuelve viejo después de sobrevivir $P$ recolecciones, y la siguiente menor ya no lo marca.
- Los objetos viejos inalcanzables sobreviven a las menores hasta un `gc` completo.
- Guardar una referencia joven en un objeto viejo lo registra y mantiene vivo al destino.
- Un objeto recordado sigue registrado hasta la siguiente recolección aunque se sobrescriba su campo.
- Los guardados joven-joven, joven-viejo, viejo-viejo y `nil` no se registran.
- Promover un padre que aún apunta a un hijo joven lo registra.
- Un objeto recordado mantiene vivo a su destino joven en una recolección menor aunque él mismo sea inalcanzable.
- Las recolecciones completas también envejecen y promueven a los jóvenes supervivientes.
- Superar el presupuesto del vivero ejecuta una recolección menor automática.
- Una recolección menor marca solo jóvenes; una completa marca todo.
- `minor` sin `promote` se rechaza durante la validación.
- `nursery` sin `promote` se rechaza durante la validación.
