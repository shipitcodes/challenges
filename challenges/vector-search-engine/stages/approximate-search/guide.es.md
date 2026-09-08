# Velocidad con una medida de calidad

Cuando `mode` es `approximate`, exige un índice vigente y un `efSearch` positivo. Navega desde el punto de entrada de la capa superior, desciende de forma voraz y en la capa cero conserva hasta `efSearch` candidatos. Devuelve los mejores `k` y el número de nodos distintos cuya distancia calculaste como `visited`.

Con `efSearch` mayor o igual al número de nodos, visita todo el almacén; esto garantiza los resultados exactos y hace reproducibles los casos pequeños. Sin `mode`, `search` conserva el comportamiento exhaustivo anterior.

`evaluate` recibe una lista de consultas y calcula para cada una los ids aproximados y exactos. Reporta el promedio de `|aproximados ∩ exactos| / k`, redondeado a seis decimales, y el número de consultas.

## Criterios de aceptación

- Nunca consultas un índice obsoleto.
- `visited` cuenta cálculos únicos de distancia.
- Recall compara ids, no distancias redondeadas.
