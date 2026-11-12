## Azar que se puede repetir

Tu motor ya responde consultas exactas. A partir de aquí construyes el índice HNSW, y HNSW necesita azar: cada nodo recibe un **nivel** aleatorio que decide en cuántas capas del grafo aparece. Las pruebas, en cambio, necesitan que dos implementaciones en lenguajes distintos produzcan el mismo grafo. La solución es un generador pseudoaleatorio con semilla, definido con operaciones enteras exactas.

En esta etapa implementas ese generador, la regla entera que convierte un número aleatorio en nivel y un comando que genera vectores de prueba sin mandar miles de líneas por stdin.

### splitmix64

[splitmix64](https://prng.di.unimi.it/splitmix64.c "Generador de 64 bits de Steele, Lea y Flood, publicado por Sebastiano Vigna") guarda un estado de 64 bits sin signo. Cada llamada a `next()` hace, con aritmética **módulo $2^{64}$**:

```text
state = seed
next():
    state = state + 0x9E3779B97F4A7C15
    z = state
    z = (z XOR (z >> 30)) * 0xBF58476D1CE4E5B9
    z = (z XOR (z >> 27)) * 0x94D049BB133111EB
    return z XOR (z >> 31)
```

`>>` es desplazamiento lógico a la derecha y cada suma o producto se reduce a 64 bits. Con semilla 0, el primer valor es `16294208416658607535` (`0xe220a8397b1dcdaf` en hexadecimal), el valor publicado por los autores: úsalo para comprobar tu implementación.

Cómo lograr el desbordamiento de 64 bits en cada lenguaje:

- **Go**: el tipo `uint64` ya se desborda módulo $2^{64}$; no necesitas nada más.
- **Python**: los enteros no tienen límite, así que aplica una máscara después de cada suma y cada producto: `x = (x * C) & 0xFFFFFFFFFFFFFFFF`.
- **TypeScript**: un `number` solo es exacto hasta $2^{53}$, así que usa [BigInt](https://developer.mozilla.org/es/docs/Web/JavaScript/Reference/Global_Objects/BigInt "Enteros de precisión arbitraria; las literales terminan en n"): literales como `0x9E3779B97F4A7C15n` y `BigInt.asUintN(64, x * C)` o `(x * C) & MASK`. No mezcles `BigInt` y `number` en una operación; convierte al final con `Number(...)` cuando el valor ya es pequeño. Otra técnica es representar el estado con dos mitades de 32 bits, pero el producto de 64 bits se vuelve mucho más largo; con BigInt basta para los tamaños de este proyecto.

### Niveles enteros

El artículo de HNSW asigna el nivel con $\lfloor -\ln(U) \cdot m_L \rfloor$, un logaritmo de un número aleatorio real. Aquí usamos una regla equivalente que solo usa enteros: el nivel es la cantidad de **ceros finales del número escrito en base M**, con un tope `maxLevel`:

```text
level(r, M, maxLevel):
    level = 0
    while level < maxLevel and r mod M == 0:
        r = r div M
        level = level + 1
    return level
```

Un valor aleatorio es múltiplo de M con probabilidad $1/M$, así que $P(\text{nivel} \ge L) \approx M^{-L}$: es la misma distribución geométrica que la fórmula con logaritmo cuando $m_L = 1/\ln M$. Con M = 4, uno de cada cuatro nodos sube al menos a la capa 1 y uno de cada dieciséis a la capa 2.

### Comandos de esta etapa

| Comando    | Campos (en orden de validación)                                                                                    | Respuesta                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `random`   | `seed` (0 a 4294967295), `count` (1 a 1000)                                                                        | `random <v1> <v2> …` en decimal sin signo |
| `levels`   | `seed`, `m` (2 a 64), `count` (1 a 1000), `maxLevel` opcional (0 a 16, predeterminado 16)                          | `levels <l1> <l2> …`                      |
| `generate` | `prefix`, `count` (1 a 10000), `dim` (1 a 64), `low`, `high` (-1000 a 1000), `seed`, `buckets` opcional (1 a 1000) | `generated <count>`                       |

- Cada comando crea un generador **nuevo** con su `seed`: dos comandos con la misma semilla producen lo mismo.
- `levels` toma un valor de `next()` por nivel, en orden.
- `generate` toma los valores en orden: primero los `dim` componentes del vector 0, luego los del vector 1, y así. Cada componente es `low + (next() mod (high - low + 1))`.
- El id del vector `i` es `prefix` seguido de `i` con cuatro dígitos: `g0000`, `g0001`, … El `prefix` sigue las reglas de id y tiene de 1 a 16 caracteres.
- Con `buckets`, el vector `i` recibe los metadatos `{"bucket":"<i mod buckets>"}`; sin `buckets`, queda sin metadatos.
- Cada vector se guarda como un `upsert` de la etapa 1: los ids existentes se reemplazan. Antes de generar nada, si el almacén ya tiene dimensión y `dim` es distinta, la respuesta es `error dimension mismatch: expected <d>, got <dim>` y el almacén no cambia.
- Errores de campo: `error invalid <campo>`. Si `low` es mayor que `high`, la respuesta es `error invalid high`.

```jsonl
{"op":"random","seed":0,"count":3}
{"op":"levels","seed":1,"m":4,"count":16}
{"op":"levels","seed":3,"m":2,"count":12,"maxLevel":1}
{"op":"random","seed":9,"count":4}
{"op":"generate","prefix":"g","count":3,"dim":4,"low":-5,"high":5,"seed":9}
{"op":"get","id":"g0000"}
{"op":"get","id":"g0002"}
{"op":"generate","prefix":"g","count":1,"dim":2,"low":0,"high":9,"seed":1}
```

```text
random 16294208416658607535 7960286522194355700 487617019471545679
levels 0 0 0 0 0 3 0 0 1 0 0 0 3 0 1 0
levels 0 0 0 0 1 0 1 1 1 1 1 0
random 12587370737594032228 13847876567842155106 4894335158745139638 14477257330446655584
generated 3
vector g0000 -3 -1 -2 -1
vector g0002 2 -1 -2 -5
error dimension mismatch: expected 4, got 2
```

Comprueba el primer componente a mano: `12587370737594032228 mod 11 = 2` y `-5 + 2 = -3`.

### Depuración

- Tus valores coinciden en el primer número y luego divergen: aplica la máscara también a la suma del estado, no solo a los productos.
- En TypeScript obtienes números con decimales o enormes en notación científica: mezclaste `number` y `BigInt`.
- Los niveles salen todos en 0 con M = 2: revisa que el bucle divida `r` en cada vuelta y que compares contra `maxLevel`.
- Los vectores generados no coinciden con `get`: el orden es vector por vector, componente por componente, y cada `generate` empieza un generador nuevo.

### Criterios de aceptación

- Reproduce la secuencia publicada de splitmix64 con semilla 0.
- Aplica el desbordamiento de 64 bits.
- Reinicia el generador en cada comando.
- Calcula niveles en base 4.
- Calcula niveles en base 2.
- Limita los niveles con `maxLevel`.
- Con una base grande los niveles altos son raros.
- Genera vectores a partir de la secuencia.
- Asigna metadatos `bucket` a los vectores generados.
- Reemplaza ids existentes y respeta la dimensión.
- Con `low` igual a `high` todos los componentes son iguales.
- Valida los campos de `random`, `levels` y `generate`.
