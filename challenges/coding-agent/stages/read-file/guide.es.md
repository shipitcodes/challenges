## Por qué los agentes necesitan contexto de líneas

Cuando un modelo de lenguaje inspecciona código fuente en herramientas como Claude Code o Codex, no basta con devolver el texto plano. El modelo necesita referencias precisas para razonar sobre bloques de código, reportar diagnósticos y calcular sustituciones exactas. Por eso, las herramientas de lectura de agentes devuelven el contenido formateado con números de línea (1-indexados) y permiten acotar la consulta mediante `start_line` y `end_line`.

### El protocolo de entrada y salida

Tu programa recibe por la entrada estándar un objeto JSON con la operación y el estado actual del workspace en memoria:

```json
{
  "op": "read_file",
  "workspace": {
    "hello.py": "print('hola')\nprint('mundo')\n"
  },
  "path": "hello.py",
  "start_line": 1,
  "end_line": 2
}
```

Si el archivo existe, responde en la salida estándar con un JSON compacto ordenado alfabéticamente:

```json
{
  "content": "1: print('hola')\n2: print('mundo')\n",
  "status": "ok",
  "total_lines": 2
}
```

Las claves deben ser:

- `content`: cadena con las líneas solicitadas, cada una con el prefijo `"{num}: {texto}\n"`. Si el archivo está vacío o el rango no contiene líneas, devuelve `""`.
- `status`: siempre `"ok"` en caso exitoso.
- `total_lines`: entero con la cantidad total de líneas del archivo.

### Casos de error

Si el archivo indicado en `path` no existe en `workspace`, si la operación no es `"read_file"` o si el JSON de entrada es inválido:

- No escribas nada en la salida estándar.
- Escribe un mensaje explicativo en la salida de error estándar que contenga la palabra `error`.
- Termina el proceso con código de salida `1`.

### Criterios de aceptación

- Devuelve todas las líneas numeradas cuando no se especifican límites.
- Filtra correctamente cuando se proporcionan `start_line` y `end_line`.
- Ajusta cotas sin lanzar desbordamientos cuando `end_line` excede las líneas totales.
- Rechaza archivos inexistentes y JSON inválido con código de salida 1.
