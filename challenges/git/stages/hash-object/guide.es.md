## Escribir Blobs (hash-object y Almacenamiento Zlib)

Los archivos en Git se almacenan como objetos inmutables tipo **blob** (Binary Large Object). Git no almacena el nombre del archivo ni sus permisos dentro del blob, únicamente el contenido en bytes crudos.

### Modelo mental: Cabecera, Hash SHA-1 y Compresión

1. **Formato del objeto en memoria**:
   Un blob consta de una cabecera de texto, un byte nulo (`\0`) y el contenido crudo:
   `blob <longitud_en_bytes>\0<contenido>`
   _Ejemplo_: Si el contenido es `hello`, la longitud es 5 y los datos son: `blob 5\0hello`.
2. **Identificador único (SHA-1)**:
   Se calcula el hash SHA-1 de 160 bits (40 caracteres hexadecimales) sobre la cabecera + el contenido.
3. **Almacenamiento en disco**:
   - Los primeros 2 caracteres del hash definen el subdirectorio dentro de `.git/objects/`.
   - Los 38 caracteres restantes forman el nombre del archivo.
   - El archivo se guarda comprimido con el algoritmo **zlib (deflate)**.

### Tu objetivo en esta etapa

Procesar `op: "hash-object"`, calcular el hash del blob, comprimirlo y almacenarlo en la base de datos de objetos.

#### Formato de Entrada

```json
{
  "op": "hash-object",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "hash-object",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "hash-object"` y `fixture`. Si falla, escribe en stderr y sal con código 1.
2. **Construye el blob**:
   - Prepara el búfer: `blob ${buffer.length}\0` concatenado con el contenido del archivo.
3. **Calcula el SHA-1**:
   - Genera el hash SHA-1 en minúsculas (40 caracteres hex).
4. **Comprime y guarda**:
   - Comprime el búfer completo usando compresión zlib.
   - Crea el subdirectorio `.git/objects/${hash.slice(0, 2)}` si no existe.
   - Escribe el archivo comprimido en `.git/objects/${hash.slice(0, 2)}/${hash.slice(2)}`.
5. **Emite la salida**: Escribe `{"capability":"hash-object","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Construye cabeceras en formato `blob <size>\0<content>`.
- ✅ Calcula el hash SHA-1 canónico de 40 dígitos hexadecimales.
- ✅ Guarda los objetos comprimidos con zlib bajo `.git/objects/XX/YYYY...`.
