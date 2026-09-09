## Recuperación tras Caídas (WAL Recovery)

Al arrancar, la base de datos debe leer el archivo WAL desde el principio y reproducir todas las mutaciones para reconstruir el estado en memoria tal como estaba antes del reinicio. Si el sistema colapsó mientras se escribía un registro, la cola del archivo puede estar truncada o corrupta.

### Modelo mental: Reproducción tolerante a truncamiento

1. Se lee el archivo WAL registro por registro desde el inicio.
2. Para cada registro:
   - Se valida su longitud y su checksum CRC32.
   - Si el checksum coincide: se aplica la mutación (`put` o `delete`) a la estructura en memoria.
   - Si se encuentra un registro incompleto o cuyo checksum no coincide al final del archivo (cola truncada por caída abrupta): se ignora esa cola dañada y se detiene la recuperación limpiamente sin colapsar.

### Tu objetivo en esta etapa

Implementar la recuperación del estado reproduciendo el WAL y manejando colas truncadas para `op: "wal-recovery"`.

#### Formato de Entrada

```json
{
  "op": "wal-recovery",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "wal-recovery",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "wal-recovery"` y `fixture`.
2. **Lee el archivo WAL**:
   - Itera por las entradas binarias.
   - Valida el checksum de cada entrada. Si es válida, aplica la operación al almacén.
   - Si detectas fin de archivo prematuro o checksum corrupto en el último registro, descártalo y finaliza la recuperación.
3. **Emite la salida**: Escribe `{"capability":"wal-recovery","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Reconstruye el estado en memoria a partir de los registros del WAL.
- ✅ Tolera y descarta registros truncados al final del archivo.
