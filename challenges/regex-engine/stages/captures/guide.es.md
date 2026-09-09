## Grupos de Captura (Capture Groups)

Los paréntesis en expresiones regulares no solo agrupan sintácticamente, sino que también **capturan** el texto coincidente de cada par de paréntesis para su posterior extracción.

### Modelo mental: Vector de capturas indexadas

Los grupos de captura se indexan según el orden en que abren sus paréntesis `(`:

- Para el patrón `(a+)(b)` sobre `"zaaab"`:
  - Coincidencia total en el texto: `"aaab"` (`span: [1, 5]`).
  - Grupo 1 (`a+`): `"aaa"`.
  - Grupo 2 (`b`): `"b"`.
  - `groups: ["aaa", "b"]`.

### Tu objetivo en esta etapa

Capturar las subcadenas correspondientes a cada grupo entre paréntesis y devolverlas en el arreglo `groups`.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "(a+)(b)",
  "text": "zaaab"
}
```

#### Formato de Salida

```json
{
  "matched": true,
  "span": [1, 5],
  "groups": ["aaa", "b"]
}
```

### Qué debes hacer paso a paso

1. **Registra los inicios y fines de cada grupo**:
   - Durante la coincidencia, guarda el índice de inicio del texto cuando se entra a un `(` y el índice final cuando se cierra `)`.
2. **Extrae las subcadenas**:
   - Al completar la coincidencia, extrae `text.slice(inicio, fin)` para cada grupo en orden de aparición de sus paréntesis.
3. **Emite la salida**: Escribe `{"matched": true, "span": span, "groups": groups}` en stdout.

### Criterios de aceptación

- ✅ Devuelve las subcadenas capturadas en `groups`.
- ✅ Preserva el orden posicional de los grupos según su paréntesis de apertura.
