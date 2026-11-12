Ya creas un cgroup por contenedor con límites de memoria y procesos. La CPU se limita en el mismo cgroup, pero se comporta distinto: al llegar al límite nadie muere ni falla, el proceso simplemente **espera**. En esta etapa añades `--cpu` y lo observas.

## Modelo mental

El controlador `cpu` de [cgroups v2](https://docs.kernel.org/admin-guide/cgroup-v2.html#cpu-interface-files "Archivos cpu.max y cpu.stat del controlador cpu") reparte el tiempo en **periodos** (100 000 µs = 100 ms por omisión). `cpu.max` contiene dos números, `CUOTA PERIODO`: en cada periodo, el grupo puede usar como máximo `CUOTA` microsegundos de CPU, sumando todos sus hilos y todos los núcleos. Cuando agota la cuota, el kernel deja de planificarlo hasta el siguiente periodo: eso es el **throttling**.

- `--cpu 0.5` significa «media CPU»: 50 000 µs cada 100 000 µs.
- `--cpu 2` significa «dos CPU»: 200 000 µs por periodo, que solo se pueden gastar con dos o más hilos en paralelo.
- `max 100000` significa sin cuota.

`cpu.stat` cuenta lo que pasó: `nr_periods` (periodos con actividad), `nr_throttled` (periodos en los que se agotó la cuota) y `throttled_usec` (tiempo total en espera).

```chart
type: bar
title: CPU disponible en cada periodo de 100 ms
unit: ms
sin --cpu (un núcleo): 100
--cpu 0.5: 50
--cpu 0.25: 25
--cpu 0.1: 10
```

## Contrato

Todo lo anterior se mantiene. Se añade:

- `--cpu CPUS` escribe en `cpu.max` del cgroup del contenedor `CUOTA 100000`, antes de que empiece el comando.
- `CPUS` tiene de 1 a 4 dígitos enteros y, opcionalmente, un punto seguido de 1 a 3 dígitos decimales: `2`, `0.5`, `1.25`, `0010`. No hay signo ni exponente, y `.5` o `1.` no son válidos.
- `CUOTA` = `CPUS` × 100 000, calculada **exactamente**: con 3 decimales siempre da un entero.
- `CUOTA` debe ser al menos 1 000 (es decir, `CPUS` ≥ 0.01, el mínimo del kernel). Si no, o si `CPUS` no cumple el formato, termina con 125 y `error:`.
- Sin `--cpu`, `cpu.max` queda en `max 100000`.

## Ejemplos

```sh
for c in 2 1.25 0.01 0.125 3.5 0010 0.29; do
  mycontainer run --cpu "$c" -- cat /sys/fs/cgroup/cpu.max
done
```

```text
200000 100000
125000 100000
1000 100000
12500 100000
350000 100000
1000000 100000
29000 100000
```

Un ciclo ocupado consume CPU sin parar; con `--cpu 0.1` agota la cuota en cada periodo y `nr_throttled` sube:

```sh
mycontainer run --cpu 0.1 -- sh -c 'i=0; while [ $i -lt 50000 ]; do i=$((i + 1)); done; n=$(grep "^nr_throttled " /sys/fs/cgroup/cpu.stat | cut -d" " -f2); if [ "$n" -gt 0 ]; then echo throttled; else echo "not throttled"; fi'
```

Imprime `throttled`. El mismo escenario sin `--cpu` imprime `not throttled`: sin cuota no hay nada que agotar.

Desde fuera, el cgroup del contenedor muestra el límite mientras corre:

```sh
mkfifo ready
mycontainer run --cpu 0.25 -- sh -c 'echo up; exec sleep 1' > ready &
pid=$!
read line < ready
cat "$MYCONTAINER_CGROUP_PARENT"/*/cpu.max
wait "$pid"
```

```text
25000 100000
```

## Casos límite

- **No uses punto flotante.** En `double`, `0.29 × 100000` vale `28999.999999999996`, y truncarlo da `28999`. Separa la parte entera de la decimal, completa la decimal con ceros hasta 3 dígitos y calcula `entero × 100000 + decimal × 100` con enteros.
- `0010` es válido y vale 10 CPU: los ceros a la izquierda no cambian el valor.
- `--cpu 0.005` daría una cuota de 500 µs, menor que el mínimo: es un error de uso, no un valor que se redondea.
- El throttling no cambia el código de salida: el comando termina igual, solo tarda más.
- Las tres opciones de límite se combinan en el mismo cgroup.

## Cómo implementarlo

1. Escribe un analizador de `CPUS` que devuelva la cuota en microsegundos o un error, usando solo enteros.
2. Al preparar el cgroup, si hubo `--cpu`, escribe `"<cuota> 100000"` en `cpu.max`, igual que los otros límites.

No hay nada nuevo dentro del contenedor: `cpu.max` y `cpu.stat` ya se ven en `/sys/fs/cgroup` gracias a la etapa anterior.

## Probar localmente

```sh
cat > escenario.sh <<'EOF'
mycontainer run --cpu 1.5 --memory 64m --pids 20 -- cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max
mycontainer run --cpu 0.005 -- true || echo "exit=$?"
EOF
sh harness/run.sh < escenario.sh
```

Debe imprimir `150000 100000`, `67108864`, `20` y `exit=125`.

## Depuración

- `28999 100000` con `--cpu 0.29`: estás calculando con punto flotante.
- `write cpu.max: No such file or directory`: el controlador `cpu` no está habilitado en el padre; usa el cgroup que prepara el arnés.
- `not throttled` con `--cpu 0.1`: escribiste `cpu.max` en otro cgroup o después de que el comando terminó.
- `invalid argument` al escribir `cpu.max`: falta el periodo o la cuota es menor que 1000.

## Criterios de aceptación

- `--cpu 0.5` deja `cpu.max` = `50000 100000`.
- La cantidad de CPU se convierte exactamente en cuota por periodo de 100 000 µs.
- Sin `--cpu`, `cpu.max` vale `max 100000`.
- Un ciclo ocupado con `--cpu 0.1` sufre throttling.
- El mismo ciclo sin `--cpu` nunca sufre throttling.
- Desde fuera, el cgroup del contenedor tiene el `cpu.max`.
- Los límites de CPU, memoria y procesos funcionan juntos.
- Valores no válidos de `--cpu` terminan con 125.
