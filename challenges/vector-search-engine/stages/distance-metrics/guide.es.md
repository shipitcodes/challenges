# Dos geometrías

Añade `distance`, un comando sin estado con `metric`, `a` y `b`. La distancia euclidiana es la raíz de la suma de diferencias al cuadrado. La distancia coseno es `1 - dot(a,b)/(norm(a)*norm(b))`.

Redondea el resultado a seis decimales y serializa enteros sin `.0`. El coseno de un vector cero no está definido; devuelve el error exacto de las pruebas. También valida dimensiones y números finitos.

## Criterios de aceptación

- Ambas métricas siguen sus definiciones matemáticas.
- El formato numérico es portable entre lenguajes.
- Los errores no producen `NaN` ni infinito en JSON.
