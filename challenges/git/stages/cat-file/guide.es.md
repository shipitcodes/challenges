## Leer Objetos (cat-file y Descompresión)

El comando de bajo nivel `cat-file` es la operación inversa a `hash-object`: localiza un objeto en disco por su hash SHA-1 de 40 caracteres, lo descomprime con zlib, inspecciona su cabecera para determinar su tipo (`blob`, `tree`, `commit`) y extrae su contenido.

### Modelo mental: Descompresión e inspección de cabecera

1. **Localización**:
   A partir del hash `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`, se abre el archivo en `.git/objects/e6/9de29bb2d1d6434b8b29ae775ad8c2e48c5391`.
2. **Inflación (Zlib inflate)**:
   Se descomprimen los bytes del archivo en memoria.
3. **Parseo de la cabecera**:
   - Se buscan los bytes hasta el primer espacio: indica el tipo (`blob`, `tree` o `commit`).
   - Se leen los bytes siguientes hasta el byte nulo (`\0`): indica el tamaño en bytes como cadena decimal.
   - El resto del búfer tras el byte nulo es el contenido puro del objeto.

### Tu objetivo en esta etapa

Implementar `op: "cat-file"`, localizando objetos por hash, descomprimiéndolos y validando su integridad.

#### Formato de Entrada

```json
{
  "op": "cat-file",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "cat-file",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "cat-file"` y `fixture`.
2. **Lee y descomprime el objeto**:
   - Lee el archivo en `.git/objects/XX/YYYY...` y aplica descompresión zlib (inflate).
3. **Separa cabecera y datos**:
   - Localiza el byte nulo `0x00`.
   - Extrae el tipo del objeto y su longitud declarada.
   - Verifica que los datos posteriores al byte nulo tengan exactamente la longitud indicada en la cabecera.
4. **Emite la salida**: Escribe `{"capability":"cat-file","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Descomprime objetos zlib del repositorio.
- ✅ Extrae el tipo y tamaño de la cabecera delimitada por el byte nulo.
- ✅ Valida la integridad del objeto extraído.
