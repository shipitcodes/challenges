## Expresiones Regulares Básicas: Anclajes y Clases de Caracteres

El verdadero poder de `grep` proviene de las expresiones regulares (Regex). En esta etapa soportarás anclajes de inicio y fin de línea (`^`, `$`) y clases de caracteres con rangos (`[A-Z]`, `[0-9]`).

### Modelo mental: Coincidencia por patrones

- **Anclaje de inicio (`^`)**: Exige que el patrón coincida desde el primer carácter de la línea.
- **Anclaje de fin (`$`)**: Exige que el patrón termine en el último carácter de la línea.
- **Clases de caracteres (`[...]`)**: Coincide con cualquiera de los caracteres contenidos entre corchetes, incluyendo rangos (ej. `[A-C]` coincide con 'A', 'B' o 'C').
- **Ejemplo**: `^[A-C][0-9]$` coincide únicamente con cadenas de exactamente dos caracteres donde el primero es A, B o C y el segundo es un dígito del 0 al 9 (ej. `"A1"` coincide; `"A1x"` o `"D2"` no coinciden).

### Tu objetivo en esta etapa

Compilar `pattern` como una expresión regular y evaluar las líneas del texto.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "^[A-C][0-9]$",
  "text": "A1\nD2\nC9x\n"
}
```

#### Formato de Salida

```json
{
  "matches": ["A1"],
  "exit": 0
}
```

### Construye el motor de patrones

Implementa el cotejo sin usar la biblioteca regex del lenguaje. Separa el análisis del patrón del recorrido de la línea. Reconoce literales, punto, clases con rangos y anclas; representa cada elemento con el predicado que acepta un carácter. Rechaza clases sin cerrar y rangos invertidos. `^` restringe el inicio y `$` exige terminar al final. Sin ancla inicial, intenta las posiciones de izquierda a derecha. Conserva las banderas `i`, `v` y `n` de las etapas anteriores. El punto no consume saltos de línea; el texto ya se procesa por líneas.

Depura primero un literal, después una clase y finalmente las anclas. No confundas los metacaracteres de este modo con la búsqueda literal enseñada anteriormente.

### Criterios de aceptación

- ✅ Coincidencia precisa con anclajes `^` y `$`.
- ✅ Evaluación de clases de caracteres con rangos como `[a-z]` y `[0-9]`.
- ✅ Integración con banderas existentes (`i`, `v`, `n`).
