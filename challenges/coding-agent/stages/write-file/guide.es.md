## De leer a escribir

Tu agente ya atiende una ronda de herramienta con `read_file`. Ahora añade `write_file`, la herramienta con la que el modelo crea archivos nuevos (un módulo, una prueba, una configuración) o reemplaza uno completo. El ciclo es el mismo: decodificas los argumentos, ejecutas, devuelves el resultado con su `tool_call_id` y vuelves a preguntar.

Tu programa elige qué función ejecutar según `function.name`. En esta etapa basta con distinguir `read_file` de `write_file`; en la del despachador tratarás los nombres desconocidos.

## Qué hace `write_file`

Argumentos: `path` y `content`, ambos cadenas. Aplica estas reglas en orden:

1. Si la ruta se rechaza con la misma regla de `read_file` (empieza con `/` o tiene un segmento `..`), el resultado es `error: path must stay inside the workspace: <path>` y no se escribe nada.
2. Crea los directorios intermedios que falten (`src/utils/` para `src/utils/math_utils.py`).
3. Escribe `content` **exactamente**: en UTF-8, sin convertir finales de línea y sin añadir un salto final. Si el archivo existía, su contenido anterior desaparece por completo.
4. El resultado es `File written: <path>`.

Si la escritura falla por otra razón del sistema (por ejemplo, la ruta es un directorio existente), devuelve un resultado que empiece con `error: cannot write <path>`. Las pruebas no revisan ese caso, pero tu agente no debe terminar con una excepción.

`write_file` reescribe el archivo entero. Para cambiar unas líneas de un archivo grande conviene `patch_file`, que implementarás en la siguiente etapa: cuesta menos tokens y no arriesga el resto del archivo.

## Ejemplo completo

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_w","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.py\",\"content\":\"print('hello')\\n\"}"}}]},"finish_reason":"tool_calls"}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Created hello.py."},"finish_reason":"stop"}]}
JSON
agent "Create hello.py"
cat hello.py
model-requests messages 2
```

Salida esperada (con el mensaje `system` abreviado):

```text
Created hello.py.
print('hello')
request 2: 4 messages
  {"role":"system","content":"You are a coding agent. …"}
  {"role":"user","content":"Create hello.py"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_w","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"hello.py\",\"content\":\"print('hello')\\n\"}"}}]}
  {"role":"tool","tool_call_id":"call_w","content":"File written: hello.py"}
```

Observa la doble barra en `\\n`: `arguments` es una cadena JSON que contiene otro JSON. Al decodificarla una vez obtienes el objeto `{"path": "hello.py", "content": "print('hello')\n"}`, cuyo `content` termina en un salto de línea real.

Las pruebas comprueban los archivos con comandos del escenario: `cat` para el contenido, `find . -type f | sort` para la lista de archivos y `wc -c` para contar bytes.

## Pistas de implementación

- Python: el directorio padre se obtiene con `os.path.dirname(path)`; es la cadena vacía para `hello.py`, y `os.makedirs("")` falla, así que créalo solo si no está vacío (`exist_ok=True` evita errores si ya existe). Escribe con `open(path, "w", encoding="utf-8", newline="")`.
- TypeScript: `mkdirSync(dirname(path), { recursive: true })` acepta `.` y directorios existentes; después `writeFileSync(path, content)` escribe UTF-8. Consulta [node:fs](ref:fs "Python: os.makedirs y open · TypeScript: mkdirSync y writeFileSync").
- Comprueba la ruta **antes** de crear directorios: si no, `../escape/x.txt` crearía `../escape/` aunque luego rechaces el archivo.

## Cómo probarlo localmente

Guarda el ejemplo en `/tmp/write.sh` y ejecuta `sh harness/run.sh < /tmp/write.sh` desde la raíz del proyecto. Cambia `path` por `src/utils/math_utils.py` y añade `find . -type f | sort` para ver los directorios creados. Después ejecuta `shipcode test`.

## Si una prueba falla

- `bytes=29` en lugar de `bytes=28`: añadiste un salto final o convertiste el texto.
- En `overwrites-existing-file` quedan líneas viejas: abre el archivo para reemplazarlo, no para actualizarlo en su lugar.
- Un traceback `FileNotFoundError` o `ENOENT`: faltó crear los directorios intermedios.
- No aparece `outside file not created`: tu agente escribió fuera del workspace.
- La respuesta es `File written:` sin ruta: usa la ruta tal como llegó en los argumentos.

## Criterios de aceptación

- Crea un archivo nuevo y responde `File written: <path>`.
- Reemplaza por completo el contenido de un archivo existente.
- Crea los directorios intermedios que falten.
- Escribe los bytes exactos en UTF-8, sin añadir un salto final.
- Crea un archivo vacío cuando `content` es `""`.
- No escribe fuera del workspace y responde `error: path must stay inside the workspace: <path>`.
