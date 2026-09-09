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

### Qué debes hacer paso a paso

1. **Construye la expresión regular**:
   - Compila `pattern` utilizando el motor de expresiones regulares de tu lenguaje (`new RegExp(pattern, flags)`).
   - Si `flags` contiene `"i"`, añade el modificador insensible a mayúsculas.
2. **Evalúa cada línea**:
   - Para cada línea, prueba si la expresión regular hace coincidencia (`regex.test(line)`).
3. **Respeta banderas anteriores**: Si `"v"` está presente, invierte el resultado. Si `"n"` está presente, prefija el número de línea.
4. **Emite la salida**: Escribe `{"matches": [...], "exit": <0 o 1>}` en stdout.

### Criterios de aceptación

- ✅ Coincidencia precisa con anclajes `^` y `$`.
- ✅ Evaluación de clases de caracteres con rangos como `[a-z]` y `[0-9]`.
- ✅ Integración con banderas existentes (`i`, `v`, `n`).
