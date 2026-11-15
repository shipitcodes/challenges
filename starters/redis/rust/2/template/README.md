# {{project_name}}

## Español

Starter de Shipcode para construir **tu propio Redis** con {{track_slug}}: un servidor TCP que habla RESP2, atiende a muchos clientes a la vez, expira claves, ejecuta transacciones `MULTI`/`EXEC` y guarda snapshots en disco. Cualquier cliente de Redis, incluido `redis-cli`, puede conectarse a él.

### Archivos

- `src/main.rs`: tu servidor. Por ahora solo lee las opciones `--port`, `--dir`, `--dbfilename` y `--save`, y termina a propósito con `error: implementa el servidor…`. Puedes repartir tu código en módulos: `mod nombre;` en `src/main.rs` con el archivo `src/nombre.rs`.
- `harness/`: el arnés de pruebas, con `run.sh` y el cliente de pruebas `harness/client.rs`. **No lo modifiques**: las pruebas dependen de él. No forma parte de tu solución.
- `shipcode.yml`: los comandos `build` y `run` que usa Shipcode. `run` es `sh harness/run.sh`.

### Requisitos

`rustc` 1.74 o posterior (no se usa Cargo) y `sh` (Linux o macOS). Usa solo la biblioteca estándar de Rust (`std::net`, `std::thread`, `std::sync`…); no hay crates externos.

### Compilar y ejecutar

Compila el servidor y el cliente de pruebas (es la línea `build` de `shipcode.yml`):

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs && rustc --edition 2021 -o .shipcode/client harness/client.rs
```

Y arranca tu servidor a mano:

```sh
./.shipcode/app --port 6380 --dir . --dbfilename dump.rdb
```

Con el servidor en marcha puedes probarlo con `redis-cli -p 6380 PING`, si tienes Redis instalado (es opcional).

### Probar un escenario

Cada prueba es un escenario que el arnés ejecuta contra tu servidor:

```sh
sh harness/run.sh <<'EOF'
A: PING
A: PING hello
EOF
```

El arnés arranca tu servidor en un puerto libre de `127.0.0.1` (entre 20000 y 29999), ejecuta el escenario con un cliente independiente, imprime la transcripción (`A>` es lo que envió la conexión `A`, `A<` lo que recibió) y al final detiene el servidor y borra sus archivos temporales. Para reproducir una prueba, pega su stdin entre las líneas `EOF` y compara con la salida esperada. La guía de la primera etapa explica el formato completo de escenarios y transcripciones. El arnés guarda reservas de puertos en `.shipcode/ports/`.

### Evaluar y enviar

- `shipcode test` ejecuta las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra tu resultado.

Al principio todas las pruebas fallan a propósito: tu servidor termina con `error: implementa el servidor…` y el arnés informa `the server exited before accepting connections`. Empieza por la guía de la etapa 1.

## English

Shipcode starter to build **your own Redis** in {{track_slug}}: a TCP server that speaks RESP2, serves many clients at once, expires keys, runs `MULTI`/`EXEC` transactions and saves snapshots to disk. Any Redis client, including `redis-cli`, can connect to it.

### Files

- `src/main.rs`: your server. For now it only reads the options `--port`, `--dir`, `--dbfilename` and `--save`, and stops on purpose with `error: implementa el servidor…`. You may split your code into modules: `mod name;` in `src/main.rs` with the file `src/name.rs`.
- `harness/`: the test harness, with `run.sh` and the test client `harness/client.rs`. **Do not modify it**: the tests depend on it. It is not part of your solution.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses. `run` is `sh harness/run.sh`.

### Requirements

`rustc` 1.74 or later (Cargo is not used) and `sh` (Linux or macOS). Use only Rust's standard library (`std::net`, `std::thread`, `std::sync`…); there are no external crates.

### Build and run

Compile the server and the test client (this is the `build` line of `shipcode.yml`):

```sh
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs && rustc --edition 2021 -o .shipcode/client harness/client.rs
```

Then start your server by hand:

```sh
./.shipcode/app --port 6380 --dir . --dbfilename dump.rdb
```

With the server running you can try it with `redis-cli -p 6380 PING`, if you have Redis installed (optional).

### Run a scenario

Each test is a scenario that the harness plays against your server:

```sh
sh harness/run.sh <<'EOF'
A: PING
A: PING hello
EOF
```

The harness starts your server on a free port of `127.0.0.1` (between 20000 and 29999), plays the scenario with an independent client, prints the transcript (`A>` is what connection `A` sent, `A<` what it received), and finally stops the server and deletes its temporary files. To reproduce a test, paste its stdin between the `EOF` lines and compare with the expected output. The first stage's guide explains the full scenario and transcript format. The harness keeps port reservations in `.shipcode/ports/`.

### Test and submit

- `shipcode test` runs the tests of the current stage and of every earlier one.
- `shipcode submit` records your result.

At first every test fails on purpose: your server stops with `error: implementa el servidor…` and the harness reports `the server exited before accepting connections`. Start with the stage 1 guide.
