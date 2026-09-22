## Análisis Léxico: Escáner y Tokens con Posiciones

La primera fase de un compilador es el **analizador léxico (lexer o scanner)**, que convierte una secuencia de caracteres en una lista de tokens clasificados, registrando su ubicación (línea y columna) para diagnósticos precisos.

### Modelo mental: Clasificación de caracteres y spans

- **Tokens soportados**: Identificadores (nombres de variables y funciones), palabras reservadas (`let`, `if`, `else`, `while`, `fn`, `return`), literales numéricos, operadores (`+`, `-`, `*`, `/`, `=`, `==`, `!=`, `<`, `>`) y delimitadores (`(`, `)`, `{`, `}`, `;`, `,`).
- **Span de posición**: Cada token registra `[linea, columna, longitud]` para que el compilador pueda señalar exactamente dónde ocurrió un error.
- **Espacios y comentarios**: Se ignoran los espacios en blanco y los comentarios de línea sin generar tokens.

### Tu objetivo en esta etapa

Procesar `op: "tokens"`, escaneando el código fuente y generando la secuencia de tokens con posiciones exactas.

#### Formato de Entrada

```json
{
  "op": "tokens",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "tokens",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "tokens"` y `fixture`.
2. **Implementa el escáner**:
   - Itera por los caracteres manteniendo contadores de línea y columna.
   - Reconoce palabras clave y símbolos especiales.
   - Construye tokens con tipo, valor literal y span de coordenadas.
3. **Emite la salida**: Escribe `{"capability":"tokens","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Clasifica identificadores, palabras reservadas, números y operadores.
- ✅ Asigna números de línea y columna precisos a cada token.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
