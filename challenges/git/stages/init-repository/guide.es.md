## Inicializar el Repositorio (.git)

Git almacena todo su estado (historial, ramas y objetos de datos) dentro de una carpeta oculta llamada `.git` en la raíz del proyecto. En esta primera etapa inicializarás la estructura de directorios y archivos indispensables para que Git reconozca un repositorio válido.

### Modelo mental: Estructura interna de .git

Un repositorio Git recién inicializado requiere:

- Carpeta raíz: `.git/`
- Carpeta de objetos: `.git/objects/` (donde se guardarán los blobs, trees y commits comprimidos con zlib).
- Carpeta de referencias: `.git/refs/` y su subdirectorio `.git/refs/heads/` (donde residirán las ramas).
- Archivo de referencia activa: `.git/HEAD`, cuyo contenido inicial debe ser la referencia simbólica a la rama principal:
  `ref: refs/heads/main\n`
- Archivo opcional de configuración: `.git/config` o descripción por defecto.

### Tu objetivo en esta etapa

Leer por **stdin** la solicitud JSON con la operación `init-repository` y el nombre del fixture. Crear o verificar la estructura interna del repositorio y responder con el estado de la capacidad.

#### Formato de Entrada

```json
{
  "op": "init-repository",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "init-repository",
  "status": "ok"
}
```

Si la solicitud tiene un JSON malformado, un `op` desconocido o no incluye `fixture`, el programa debe emitir un mensaje de diagnóstico con la palabra `error` por **stderr** y salir con código distinto de cero (`1`).

### Qué debes hacer paso a paso

1. **Parsea y valida la entrada**:
   - Lee todo el contenido de `stdin`. Si no es un JSON válido, imprime `error: invalid json` en stderr y sal con código 1.
   - Verifica que `op === "init-repository"` y que `fixture` sea una cadena no vacía. Si no coinciden, sal con código 1.
2. **Crea el árbol de directorios**:
   - Crea el directorio `.git` (si ya existe, asegúrate de que sea idempotente y no falle).
   - Crea los subdirectorios `.git/objects` y `.git/refs/heads`.
3. **Escribe el puntero HEAD inicial**:
   - Escribe en `.git/HEAD` el texto exacto: `ref: refs/heads/main\n`.
4. **Emite la respuesta**:
   - Imprime `{"capability":"init-repository","status":"ok"}` por stdout y finaliza con código 0.

### Criterios de aceptación

- ✅ Crea los directorios `.git/objects` y `.git/refs/heads`.
- ✅ Escribe el archivo `.git/HEAD` apuntando a `ref: refs/heads/main\n`.
- ✅ Es idempotente si se ejecuta múltiples veces en el mismo directorio.
- ✅ Rechaza entradas con JSON malformado o sin fixture saliendo con código 1.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
