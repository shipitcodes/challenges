## Caracteres Literales y Metacarácter Punto (.)

Un motor de expresiones regulares evalúa si una cadena de texto coincide con un patrón simbólico. En esta primera etapa implementarás el cotejo exacto desde el inicio de la cadena para caracteres literales y el metacarácter punto (`.`), que coincide con cualquier carácter excepto salto de línea.

### Modelo mental: Punteros paralelos en patrón y texto

Para verificar una coincidencia completa (`op: "match"`):

- Se avanza un puntero en el patrón (`p`) y un puntero en el texto (`t`).
- Si `pattern[p] === "."`: coincide con cualquier carácter único de `text[t]`.
- Si `pattern[p]` es un literal: debe coincidir exactamente (`pattern[p] === text[t]`).
- Si se llega al final del patrón exitosamente: se ha encontrado una coincidencia en el intervalo `span: [0, longitudCoincidencia]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "match"`, el patrón `pattern` y el texto `text`. Devolver si hubo coincidencia y el intervalo `span`.

#### Formato de Entrada

```json
{
  "op": "match",
  "pattern": "c.t",
  "text": "cat"
}
```

#### Formato de Salida

```json
{
  "matched": true,
  "span": [0, 3]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Comprueba que `op === "match"`.
2. **Cotejo carácter a carácter**:
   - Itera $i$ desde 0 hasta la longitud del patrón:
     - Si $i ge 	ext{text.length}$: el texto terminó antes que el patrón, retorna `{"matched": false}`.
     - Si `pattern[i] !== "."` y `pattern[i] !== text[i]`: no coincide, retorna `{"matched": false}`.
3. **Coincidencia exitosa**:
   - Retorna `{"matched": true, "span": [0, pattern.length]}`.
4. **Emite la salida**: Escribe el objeto JSON en stdout.

### Criterios de aceptación

- ✅ Coincide caracteres literales exactamente.
- ✅ Interpreta el punto (`.`) como comodín para cualquier carácter.
- ✅ Reporta el intervalo `[0, longitud]` en `span`.
