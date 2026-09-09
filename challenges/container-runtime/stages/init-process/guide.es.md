## Inicialización del Proceso PID 1 en el Contenedor

El primer proceso que se ejecuta dentro del nuevo PID namespace se convierte en el **PID 1** del contenedor. Tiene responsabilidades críticas: configurar el hostname, asegurar que los puntos de montaje no se propaguen al host (_mount propagation private_) y cosechar procesos zombis (_reap children_).

### Modelo mental: La secuencia de arranque de PID 1

Para inicializar el contenedor de forma segura, el proceso PID 1 debe ejecutar una secuencia estricta de 3 pasos:

1. `"sethostname:<hostname>"`: Fija el nombre de máquina del contenedor.
2. `"mount-propagation:private"`: Convierte los montajes en privados para evitar que cambios internos afecten al sistema anfitrión.
3. `"reap-children"`: Activa el bucle de recolección de procesos huérfanos/zombis.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "init-plan"` y el `hostname`. Generar el plan de pasos ordenados en `steps`.

#### Formato de Entrada

```json
{
  "op": "init-plan",
  "hostname": "box"
}
```

#### Formato de Salida

```json
{
  "steps": ["sethostname:box", "mount-propagation:private", "reap-children"]
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba que `op === "init-plan"` y que `hostname` sea una cadena válida no vacía.
2. **Construye la lista de pasos**:
   - `"sethostname:" + hostname`
   - `"mount-propagation:private"`
   - `"reap-children"`
3. **Emite la salida**: Escribe `{"steps": steps}` en stdout.

### Criterios de aceptación

- ✅ Genera los 3 pasos de inicialización en el orden requerido.
- ✅ Incorpora el hostname especificado en el primer paso.
