## Parseo de Comillas y Escapes (POSIX Quoting)

Los argumentos pueden contener espacios si están entrecomillados o escapados: `echo "hola mundo"` debe ser tratado como un único argumento `hola mundo`, no como dos palabras separadas.

### Modelo mental: Estados del parser léxico

1. **Comillas simples (`'...`)**:
   - Preservan literalmente todos los caracteres internos sin interpretar escapes ni variables.
2. **Comillas dobles (`"..."`)**:
   - Preservan espacios en blanco.
   - Permiten secuencias de escape como `\"` para incluir una comilla doble literal, y `\\` para una barra invertida.
3. **Escape fuera de comillas (`\ `)**:
   - La barra invertida escapa el siguiente carácter individual (por ejemplo, `archivo\ con\ espacios.txt`).

### Tu objetivo en esta etapa

Implementar el parseo de comillas simples, dobles y escapes para `op: "quotes-and-escapes"`.

#### Formato de Entrada

```json
{
  "op": "quotes-and-escapes",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "quotes-and-escapes",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "quotes-and-escapes"` y `fixture`.
2. **Implementa autómata de estados**:
   - Modos: normal, dentro de comilla simple, dentro de comilla doble.
   - Agrupa caracteres en el argumento actual preservando espacios entre comillas.
3. **Emite la salida**: Escribe `{"capability":"quotes-and-escapes","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Agrupa espacios dentro de comillas simples y dobles en un solo argumento.
- ✅ Interpreta escapes con barra invertida `\`.
