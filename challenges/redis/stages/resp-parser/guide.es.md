## Parser del Protocolo RESP (Redis Serialization Protocol)

Redis se comunica con sus clientes mediante un protocolo de texto simple y de alto rendimiento llamado RESP. En esta etapa construirás el analizador sintáctico elemental capaz de decodificar cadenas simples, enteros, cadenas seguras (bulk strings) y arrays.

### Modelo mental: Tipos de datos en RESP

Cada mensaje RESP comienza con un byte de control que identifica su tipo, seguido de datos y terminado en CRLF (`\r\n`):

- **Cadenas simples (`+`)**: `+OK\r\n` -> Representa texto breve o estados de éxito.
- **Enteros (`:`)**: `:1000\r\n` -> Números enteros con signo.
- **Cadenas seguras / Bulk strings (`$`)**: `$4\r\nhola\r\n` -> Comienza con la longitud en bytes (`$4`), un CRLF, el contenido (`hola`) y otro CRLF. Cadenas nulas se representan como `$-1\r\n`.
- **Arrays (`*`)**: `*2\r\n$4\r\nECHO\r\n$3\r\nhey\r\n` -> Comienza con el número de elementos (`*2`), seguido de la serialización de cada elemento.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"parse-resp"` y una cadena `raw`. Deserializar el valor RESP y reportar el valor nativo decodificado y cuántos caracteres/bytes se consumieron.

#### Formato de Entrada

```json
{
  "op": "parse-resp",
  "raw": "*2\r\n$4\r\nECHO\r\n$3\r\nhey\r\n"
}
```

#### Formato de Salida

```json
{
  "value": ["ECHO", "hey"],
  "consumed": 23
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Lee el JSON de stdin. Si `op` no es `"parse-resp"` o `raw` está ausente, emite `error` en stderr y sal con código 1.
2. **Identifica el prefijo del primer byte**:
   - `+`: Lee hasta el primer `\r\n`. El valor es la cadena intermedia.
   - `:`: Lee hasta el primer `\r\n`. Parsea el número como entero.
   - `$`: Lee la longitud. Si es `-1`, el valor es `null`. Si es $ge 0$, lee exactamente esa cantidad de bytes y verifica el `\r\n` de cierre.
   - `*`: Lee el conteo de elementos. Para cada elemento, invoca recursivamente el parser RESP.
3. **Calcula `consumed`**: Cuenta exactamente cuántos caracteres o bytes del string `raw` fueron leídos para decodificar el valor completo (incluyendo prefijos y CRLFs).
4. **Manejo de errores**: Si la sintaxis de `raw` no corresponde a RESP o está truncada, emite `error` en stderr y sal con código 1.
5. **Emite la salida**: Imprime `{"value": <valor>, "consumed": <conteo>}` en stdout.

### Criterios de aceptación

- ✅ Decodifica cadenas simples, enteros, bulk strings y arrays anidados.
- ✅ Representa bulk strings nulos (`$-1\r\n`) como `null`.
- ✅ Calcula con precisión el número de bytes consumidos.
- ✅ Rechaza entradas corruptas con código 1 y `error` en stderr.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
