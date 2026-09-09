## Configuración de Red: Pares Veth y Enrutamiento

Para dotar al contenedor de conectividad, se crea un par de interfaces virtuales interconectadas (_veth pair_), como un cable de red virtual: un extremo se queda en el host y el otro se mueve al network namespace del contenedor.

### Modelo mental: La secuencia de configuración de red

Para un contenedor con ID `c1`, dirección de host `10.0.0.1/24` y dirección interna `10.0.0.2/24`:

1. `"veth:c1-host:c1-guest"`: Se crea el par de interfaces virtuales.
2. `"move:c1-guest"`: Se traslada el extremo invitado al interior del contenedor.
3. `"up:lo"`: Se levanta la interfaz loopback interna (`lo`).
4. `"addr:10.0.0.2/24"`: Se asigna la dirección IP y máscara al extremo del contenedor.
5. `"route:default:10.0.0.1"`: Se establece la ruta por defecto (_default gateway_) apuntando a la IP del host (la IP antes de la barra `/`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "network-plan"`, el identificador `id`, `hostCidr` y `guestCidr`. Devolver los pasos en `steps`.

#### Formato de Entrada

```json
{
  "op": "network-plan",
  "id": "c1",
  "hostCidr": "10.0.0.1/24",
  "guestCidr": "10.0.0.2/24"
}
```

#### Output Format

```json
{
  "steps": [
    "veth:c1-host:c1-guest",
    "move:c1-guest",
    "up:lo",
    "addr:10.0.0.2/24",
    "route:default:10.0.0.1"
  ]
}
```

### Qué debes hacer paso a paso

1. **Extrae la IP del host para la ruta por defecto**:
   - Extrae la porción antes de la barra `/` en `hostCidr` (ej. `"10.0.0.1/24"` -> `gateway = "10.0.0.1"`).
2. **Construye los pasos**:
   - `"veth:${id}-host:${id}-guest"`
   - `"move:${id}-guest"`
   - `"up:lo"`
   - `"addr:${guestCidr}"`
   - `"route:default:${gateway}"`
3. **Emite la salida**: Escribe `{"steps": steps}` en stdout.

### Criterios de aceptación

- ✅ Genera los nombres de interfaz con prefijo del id del contenedor.
- ✅ Extrae la IP de puerta de enlace a partir del host CIDR.
