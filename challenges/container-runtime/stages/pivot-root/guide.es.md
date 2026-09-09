## Cambio Seguro de Raíz: pivot_root

En lugar del antiguo e inseguro `chroot`, los runtimes modernos de contenedores usan la llamada al sistema `pivot_root` para cambiar el sistema de archivos raíz de forma atómica y evitar escapes de contenedor.

### Modelo mental: La secuencia canónica de pivot_root

Para cambiar la raíz de forma segura se ejecutan 4 pasos:

1. `"bind:<rootfs>"`: Se hace un _bind mount_ de la nueva raíz sobre sí misma para garantizar que sea un punto de montaje válido.
2. `"pivot_root"`: Intercambia el sistema de archivos raíz actual con la nueva raíz.
3. `"umount-old-root"`: Desmonta la raíz anterior para que los procesos internos no puedan acceder a ella.
4. `"mount:proc:/proc"`: Monta el pseudo-sistema de archivos `/proc` para que herramientas como `ps` vean únicamente los procesos del contenedor.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "root-plan"` y el directorio `rootfs`. Generar la secuencia de pasos de cambio de raíz en `steps`.

#### Formato de Entrada

```json
{
  "op": "root-plan",
  "rootfs": "/containers/r"
}
```

#### Formato de Salida

```json
{
  "steps": [
    "bind:/containers/r",
    "pivot_root",
    "umount-old-root",
    "mount:proc:/proc"
  ]
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba que `op === "root-plan"` y que `rootfs` comience con `/`.
2. **Construye los pasos**:
   - `"bind:" + rootfs`
   - `"pivot_root"`
   - `"umount-old-root"`
   - `"mount:proc:/proc"`
3. **Emite la salida**: Escribe `{"steps": steps}` en stdout.

### Criterios de aceptación

- ✅ Genera los 4 pasos canónicos en el orden exacto.
- ✅ Rechaza rutas de rootfs relativas con código 1 y `error` en stderr.
