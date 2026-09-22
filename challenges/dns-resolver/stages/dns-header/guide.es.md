## Codificación de Cabeceras DNS

El protocolo DNS (Domain Name System) transporta sus mensajes en un formato binario compacto. Cada paquete DNS comienza con una cabecera fija de 12 bytes que identifica la transacción y define sus parámetros de control.

### Modelo mental: La cabecera de 12 bytes

La cabecera consta de 6 campos de 16 bits (2 bytes cada uno en orden _big-endian_):

```text
Byte: 0  1   2  3   4  5   6  7   8  9  10 11
    ┌─────┬───────┬──────┬──────┬──────┬──────┐
    │ ID  │ Flags │ QD   │ AN   │ NS   │ AR   │
    └─────┴───────┴──────┴──────┴──────┴──────┘
```

- **ID (2 bytes)**: Identificador aleatorio que asocia peticiones con respuestas.
- **Flags (2 bytes)**: Banderas de control (consulta vs respuesta, recursión, código de respuesta).
- **QDCOUNT (2 bytes)**: Número de preguntas en el mensaje.
- **ANCOUNT (2 bytes)**: Número de registros en la sección de respuesta (_answers_).
- **NSCOUNT (2 bytes)**: Número de registros de servidores de nombres autoritativos (_authority_).
- **ARCOUNT (2 bytes)**: Número de registros adicionales (_additional_).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"encode-header"` y los campos numéricos de la cabecera. Convertir los 12 bytes a su representación en cadena hexadecimal minúscula de 24 caracteres bajo la clave `"hex"`.

#### Formato de Entrada

```json
{
  "op": "encode-header",
  "id": 4660,
  "flags": 256,
  "qd": 1,
  "an": 0,
  "ns": 0,
  "ar": 0
}
```

#### Formato de Salida

```json
{
  "hex": "123401000001000000000000"
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Parsea el JSON. Si `op !== "encode-header"` o algún campo requerido falta o es negativo, emite `error` en stderr y sal con código 1.
2. **Convierte cada entero a 2 bytes (Big-Endian)**:
   - Toma cada número (ej. `4660`) y conviértelo a hexadecimal con relleno de ceros a 4 dígitos:
     - `id` 4660 -> `0x1234` -> `"1234"`
     - `flags` 256 -> `0x0100` -> `"0100"`
     - `qd` 1 -> `0x0001` -> `"0001"`
     - `an` 0 -> `0x0000` -> `"0000"`
     - `ns` 0 -> `0x0000` -> `"0000"`
     - `ar` 0 -> `0x0000` -> `"0000"`
3. **Concatena los campos**: Une los 6 campos en orden estricto (`id + flags + qd + an + ns + ar`). La cadena resultante debe tener exactamente 24 caracteres hexadecimales en minúsculas.
4. **Emite la salida**: Escribe `{"hex": "<cadena_hex>"}` en stdout.

### Criterios de aceptación

- ✅ Genera exactamente 12 bytes (24 caracteres hex).
- ✅ Respeta el orden big-endian de campos de 16 bits.
- ✅ Falla con código 1 y `error` en stderr ante entradas no numéricas o inválidas.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
