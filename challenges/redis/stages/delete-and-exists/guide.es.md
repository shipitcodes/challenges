## DEL, EXISTS y DBSIZE

Tu servidor guarda cadenas que comparten todos los clientes. Ahora añade los comandos que borran y cuentan claves. Parecen triviales, pero cada uno cuenta a su manera y los clientes dependen de esos números exactos. `DBSIZE` también será tu ventana a la base en etapas posteriores: así ven las pruebas las claves que ya nadie lee.

### El contrato

- [DEL](https://redis.io/docs/latest/commands/del/ "Borra claves y devuelve cuántas existían") `clave [clave ...]` borra cada clave que exista y responde con el **número de claves realmente borradas** como entero. Una clave que no existe no suma; una clave repetida en el mismo comando se borra una vez, así que cuenta una vez.
- [EXISTS](https://redis.io/docs/latest/commands/exists/ "Cuenta cuántas de las claves indicadas existen") `clave [clave ...]` cuenta **cada argumento** que nombra una clave existente, incluidas las repeticiones: `EXISTS a a a` responde `:3` si `a` existe.
- [DBSIZE](https://redis.io/docs/latest/commands/dbsize/ "Devuelve el número de claves de la base") responde el número de claves de la base. No recibe argumentos.
- Aridad: `DEL` y `EXISTS` necesitan al menos una clave (aridad -2); `DBSIZE` no recibe ninguna (aridad 1). Los errores usan `'del'`, `'exists'` y `'dbsize'`.
- Una clave borrada se comporta exactamente como una que nunca existió: `GET` devuelve `$-1` y un `SET` nuevo la crea otra vez desde cero. Los borrados son visibles para todas las conexiones.

La prueba `del-counts-existing-keys`:

```text
A> SET a 1
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> DEL a b c
A< :2\r\n
A> DEL a b c
A< :0\r\n
```

Y `exists-counts-arguments` muestra la diferencia con `DEL`:

```text
A> EXISTS a
A< :1\r\n
A> EXISTS a b missing
A< :2\r\n
A> EXISTS a a a
A< :3\r\n
```

### Cómo implementarlo

- Para `DEL`, recorre las claves en orden y quita cada una que siga presente; la segunda vez una clave repetida ya no está, y eso te da gratis la regla de «cuenta una vez».
- Para `EXISTS`, no elimines duplicados de los argumentos: revisa cada uno.
- Las respuestas enteras son `:` + el número en decimal + `\r\n`. Escribe una función auxiliar; muchos comandos posteriores la necesitan.
- `DBSIZE` es el tamaño de tu diccionario. Mantenlo así de simple: en la etapa _Expiración activa_ verás por qué Redis cuenta lo que realmente está guardado.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET a 1
A: SET b 2
B: EXISTS a a b c
B: DEL a a c
A: DBSIZE
EOF
```

### Depuración

- `del-duplicate-key-counts-once` responde `:2`: cuentas argumentos en lugar de claves realmente eliminadas.
- `exists-counts-arguments` responde `:1` a `EXISTS a a a`: eliminaste los duplicados antes de contar.
- `dbsize-tracks-keys` crece al sobrescribir `a`: `SET` sobre una clave existente debe reemplazar la entrada, no agregar otra.
- `del-exists-dbsize-arity` devuelve `:0` a `DEL` sin claves: revisa la aridad antes de ejecutar el comando.

### Criterios de aceptación

- `del-existing-key`: `DEL` de una clave existente devuelve `:1` y la clave desaparece.
- `del-counts-existing-keys`: `DEL a b c` con dos claves existentes devuelve `:2`, y repetirlo devuelve `:0`.
- `del-duplicate-key-counts-once`: `DEL a a` devuelve `:1`.
- `exists-counts-arguments`: `EXISTS` cuenta cada argumento que existe, incluidas las repeticiones.
- `exists-after-delete-and-recreate`: `EXISTS` sigue el borrado y la recreación de una clave.
- `dbsize-tracks-keys`: `DBSIZE` cuenta las claves guardadas tras inserciones, sobrescrituras y borrados.
- `delete-visible-to-other-clients`: una clave borrada por `B` no existe para `A`.
- `del-exists-dbsize-arity`: `DEL` y `EXISTS` sin claves y `DBSIZE extra` devuelven sus errores de aridad.
- `lowercase-commands`: `del`, `exists` y `dbsize` en minúsculas funcionan.
