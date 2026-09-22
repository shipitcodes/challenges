## Validación de Cabecera SQLite (Firma y Tamaño de Página)

Un archivo de base de datos SQLite 3 comienza con una cabecera binaria de exactamente 100 bytes que describe las propiedades fundamentales del archivo.

### Modelo mental: Campos clave de los primeros 100 bytes

- **Firma mágica (Bytes 0 a 15)**: Cadena exacta en formato ASCII terminada en byte nulo:
  `"SQLite format 3\000"` (16 bytes). Si estos bytes no coinciden, el archivo no es una base de datos SQLite válida.
- **Tamaño de página (Bytes 16 y 17)**: Entero de 16 bits en orden big-endian (_network byte order_):
  - Típicamente `512`, `1024`, `2048`, `4096`, etc.
  - **Caso especial**: Si el valor leído es `1` (`0x0001`), representa un tamaño de página de **65536 bytes** ($2^{16}$).

### Tu objetivo en esta etapa

Procesar `op: "database-header"`, validando la firma mágica y extrayendo el tamaño de página del archivo de base de datos.

#### Formato de Entrada

```json
{
  "op": "database-header",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "database-header",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "database-header"` y `fixture`.
2. **Lee la cabecera**:
   - Lee los primeros 100 bytes del archivo.
   - Comprueba que los primeros 16 bytes sean exactamente `SQLite format 3\000`.
   - Lee los bytes 16 y 17 como big-endian uint16. Si vale 1, asigna 65536.
3. **Emite la salida**: Escribe `{"capability":"database-header","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Valida la firma mágica de 16 bytes de SQLite 3.
- ✅ Decodifica el tamaño de página big-endian (manejando el caso especial de 65536).

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
