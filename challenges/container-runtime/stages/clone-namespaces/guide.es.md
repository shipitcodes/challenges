## Aislamiento con Linux Namespaces (Flags de Clone)

Los contenedores en Linux no son máquinas virtuales; son procesos estándar aislados mediante **Namespaces**. Al crear un nuevo proceso contenedor mediante la llamada al sistema `clone()`, se pasan banderas que indican qué recursos del sistema se deben aislar.

### Modelo mental: Mapeo de Namespaces a Banderas del Kernel

Cada subsistema que se aísla tiene una constante correspondiente en el kernel de Linux:

- `"pid"` -> `"CLONE_NEWPID"` (Aísla la tabla de procesos; el contenedor verá su proceso principal como PID 1).
- `"uts"` -> `"CLONE_NEWUTS"` (Aísla el hostname y el nombre de dominio).
- `"mount"` -> `"CLONE_NEWNS"` (Aísla los puntos de montaje del sistema de archivos).
- `"ipc"` -> `"CLONE_NEWIPC"` (Aísla memoria compartida y colas de mensajes).
- `"net"` -> `"CLONE_NEWNET"` (Aísla interfaces de red, puertos y tablas de enrutamiento).
- `"user"` -> `"CLONE_NEWUSER"` (Aísla identificadores de usuario y grupo UID/GID).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "clone-flags"` y un arreglo de nombres de namespaces en `namespaces`. Devolver la lista ordenada de banderas correspondientes en `flags`.

#### Formato de Entrada

```json
{
  "op": "clone-flags",
  "namespaces": ["pid", "uts", "mount"]
}
```

#### Formato de Salida

```json
{
  "flags": ["CLONE_NEWPID", "CLONE_NEWUTS", "CLONE_NEWNS"]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Parsea el JSON. Si `op !== "clone-flags"` o `namespaces` no es un arreglo, emite `error` en stderr y sal con código 1.
2. **Mapea cada namespace a su bandera**:
   - Para cada elemento de `namespaces`, busca su constante en el diccionario de mapeo.
   - Si algún namespace es desconocido, escribe `error` en stderr y sal con código 1.
3. **Conserva el orden**: Respeta el orden exacto en que se proporcionaron los namespaces en el arreglo de entrada.
4. **Emite la salida**: Escribe `{"flags": flags}` en stdout.

### Criterios de aceptación

- ✅ Mapea fielmente los 6 namespaces estándar de Linux a sus constantes `CLONE_NEW*`.
- ✅ Preserva el orden relativo de los elementos.
- ✅ Rechaza nombres desconocidos con código 1 y `error` en stderr.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
