## Errores del Reader: Paréntesis Desbalanceados

Cuando el código Lisp tiene errores de sintaxis en sus delimitadores, el lector no debe colapsar con una excepción no controlada, sino emitir un error estructurado específico.

### Modelo mental: Tipos de errores del lector

- **`"unexpected-eof"`**: Se abre un paréntesis `(` pero se agotan los tokens antes de encontrar el paréntesis de cierre `)` correspondiente (ej. `"(+ 1 2"`).
- **`"unexpected-close"`**: Se encuentra un paréntesis de cierre `)` huérfano sin un paréntesis de apertura previo correspondiente (ej. `"(+ 1 2))"`).

### Tu objetivo en esta etapa

Detectar paréntesis desbalanceados y devolver un objeto JSON con el campo `error`.

#### Formato de Entrada

```json
{
  "op": "read",
  "source": "(+ 1 2"
}
```

#### Formato de Salida

```json
{
  "error": "unexpected-eof"
}
```

### Qué debes hacer paso a paso

1. **Valida el balance de paréntesis durante el parseo**:
   - Si encuentras un `")"` en un punto donde esperabas el inicio de una expresión: reporta `{"error": "unexpected-close"}`.
   - Si se acaban los tokens mientras estabas dentro de una lista abierta: reporta `{"error": "unexpected-eof"}`.
2. **Emite la salida**: Escribe el objeto con `error` en stdout (código de salida 0 para errores reconocidos del lenguaje).

### Criterios de aceptación

- ✅ Detecta fin de archivo inesperado devolviendo `"unexpected-eof"`.
- ✅ Detecta paréntesis de cierre sobrantes devolviendo `"unexpected-close"`.
