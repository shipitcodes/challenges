## Tokenizador Léxico para Lisp

Los intérpretes de Lisp procesan expresiones simbólicas (S-expressions) delimitadas por paréntesis. En esta primera etapa construirás el analizador léxico (_tokenizer_) que divide el código fuente en una lista de tokens reconocibles: paréntesis, números, cadenas de texto literales y símbolos, ignorando espacios y comentarios.

### Modelo mental: Tipos de tokens y comentarios

- **Paréntesis (`(` y `)`)**: Cada uno constituye un token independiente de un carácter.
- **Cadenas entre comillas (`"texto con espacios"`)**: Comienzan y terminan con comillas dobles; todo su interior (incluidos los espacios y comillas escapadas) forma un único token que conserva las comillas.
- **Comentarios (`;...`)**: Comienzan con un punto y coma `;` y se extienden hasta el final de la línea (`\n`). El analizador debe **descartarlos** por completo.
- **Símbolos y Números**: Secuencias de caracteres contiguos separados por espacios en blanco o paréntesis (ej. `list`, `12`, `+`, `my-var`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "tokenize"` y el código fuente `source`. Devolver la lista ordenada de tokens en el campo `tokens`.

#### Formato de Entrada

```json
{
  "op": "tokenize",
  "source": "(list 12 \"a b\") ; fin"
}
```

#### Formato de Salida

```json
{
  "tokens": [
    "(",
    "list",
    "12",
    ""a b"",
    ")"
  ]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica que `op === "tokenize"` y que `source` sea una cadena de texto.
2. **Bucle de escaneo carácter por carácter**:
   - Salta espacios en blanco (` `, `\t`, `\r`, `\n`).
   - Si encuentras `;`: salta todos los caracteres hasta encontrar `\n` o el fin de la cadena.
   - Si encuentras `(` o `)`: añade el paréntesis a `tokens` y avanza 1 posición.
   - Si encuentras `"`: lee hasta la siguiente comilla doble de cierre no escapada, e incluye la cadena completa (con comillas) en `tokens`.
   - De lo contrario: acumula caracteres hasta encontrar un espacio en blanco, un paréntesis, un punto y coma o el fin del texto. Añade el símbolo/número acumulado a `tokens`.
3. **Emite la salida**: Escribe `{"tokens": tokens}` en stdout.

### Criterios de aceptación

- ✅ Separa paréntesis como tokens individuales.
- ✅ Preserva cadenas entre comillas intactas incluyendo sus espacios.
- ✅ Descarta comentarios de una línea que comienzan con `;`.
