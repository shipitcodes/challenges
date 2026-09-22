## Lectura y Tokenización Básica de Comandos (Read & Tokenize)

El ciclo interactivo de un shell (**REPL**) comienza leyendo una línea de comando ingresada por el usuario y descomponiéndola en un arreglo de palabras o argumentos (`argv`).

### Modelo mental: Del texto crudo al arreglo de argumentos

- Una línea como `ls -la /usr/bin` se divide por los espacios en blanco.
- El primer token (`argv[0]`) es el nombre del comando ejecutable (`ls`).
- Los tokens subsiguientes (`argv[1]`, `argv[2]`, etc.) son los argumentos pasados al comando (`-la`, `/usr/bin`).
- Se eliminan espacios en blanco consecutivos y saltos de línea al final (`\n`).
- Si la línea está vacía o contiene solo espacios, el shell la ignora sin fallar.

### Tu objetivo en esta etapa

Procesar `op: "read-command"`, parseando la línea de comando en un arreglo de argumentos ordenado.

#### Formato de Entrada

```json
{
  "op": "read-command",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "read-command",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "read-command"` y `fixture`.
2. **Tokeniza la entrada**:
   - Divide la cadena por delimitadores de espacio/tabulación.
   - Extrae el comando y su lista de argumentos.
3. **Emite la salida**: Escribe `{"capability":"read-command","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Divide líneas de comandos en argumentos respetando espacios.
- ✅ Ignora espacios redundantes y líneas vacías.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
