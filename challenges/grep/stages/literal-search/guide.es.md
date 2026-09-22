## Búsqueda de Cadenas Literales

En esta primera etapa construirás el núcleo de la herramienta `grep`: buscar una subcadena literal línea por línea en un texto dado y reportar todas las líneas que coincidan.

### Modelo mental: Filtrado línea por línea

`grep` procesa el texto dividiéndolo en líneas separadas por saltos de línea (`\n`).
Para cada línea:

- Comprueba si la línea contiene la subcadena exacta `pattern`.
- Si la contiene, la añade a la lista `matches`.
- Si encuentra al menos una coincidencia, el código de salida (`exit`) es `0`. Si ninguna línea coincide, el código es `1`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"search"`, el patrón literal `pattern` y el texto a analizar `text`. Devolver un JSON con la lista de líneas coincidentes en `matches` y el código de salida `exit`.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "sol",
  "text": "sol\nluna\ngirasol\n"
}
```

#### Formato de Salida

```json
{
  "matches": ["sol", "girasol"],
  "exit": 0
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Parsea el JSON. Si `op !== "search"` o faltan los campos `pattern` o `text`, emite `error` en stderr y termina con código distinto de cero.
2. **División en líneas**: Divide `text` por el carácter salto de línea (`\n`). Si el texto termina en salto de línea, descarta la última entrada vacía sobrante.
3. **Búsqueda literal**:
   - Para cada línea, comprueba si contiene `pattern` exactamente (`line.includes(pattern)`).
   - Si coincide, añade la línea completa a `matches`.
4. **Calcula el estado de salida**:
   - Si `matches.length > 0`, `exit = 0`.
   - Si `matches.length === 0`, `exit = 1`.
5. **Emite la salida**: Escribe `{"matches": [...], "exit": <0 o 1>}` en stdout.

### Criterios de aceptación

- ✅ Encuentra todas las líneas que contienen la subcadena literal.
- ✅ Respeta mayúsculas y minúsculas de forma exacta.
- ✅ Devuelve `exit: 0` si hubo coincidencias y `exit: 1` si no las hubo.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
