## Funciones Lógicas de Compresión: Choice ($\text{Ch}$) y Majority ($\text{Maj}$)

En cada una de las 64 rondas de compresión de SHA-256, se utilizan funciones lógicas no lineales bit a bit para mezclar las variables de estado. La función **Choice** ($\text{Ch}$) elige bits de $y$ o $z$ según el valor de $x$.

### Modelo mental: La función Choice ($\text{Ch}$)

$$
\text{Ch}(x, y, z) = (x \land y) \oplus (\neg x \land z)
$$

- Para cada posición de bit:
  - Si el bit de $x$ es 1, se toma el bit correspondiente de $y$.
  - Si el bit de $x$ es 0, se toma el bit correspondiente de $z$.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "choice"` y los enteros de 32 bits sin signo `x`, `y`, `z`. Calcular el resultado de la función Choice y devolverlo como entero sin signo en `value`.

#### Formato de Entrada

```json
{
  "op": "choice",
  "x": 4294967295,
  "y": 2863311530,
  "z": 1431655765
}
```

#### Formato de Salida

```json
{
  "value": 2863311530
}
```

### Qué debes hacer paso a paso

1. **Calcula Choice bit a bit**:
   - `res = ((x & y) ^ (~x & z)) >>> 0`.
2. **Emite la salida**: Escribe `{"value": res}` en stdout.

### Criterios de aceptación

- ✅ Evalúa la función Choice a nivel de bit sobre enteros de 32 bits.
- ✅ Conserva el resultado en el rango sin signo $[0, 2^{32}-1]$.

## Formato de salida y errores

Los ejemplos multilínea se muestran así para facilitar la lectura. Emite JSON compacto, sin espacios opcionales, con las propiedades en el orden de los ejemplos de salida y un salto de línea final. No escribas logs en stdout. Las pruebas comparan texto exacto.
Para entradas inválidas, usa stderr con la palabra `error`, stdout vacío y código 1. Para entradas válidas, código 0. Usa números JSON enteros cuando el resultado sea entero.
