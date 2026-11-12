//! mygrep: tu propia versión de grep.
//!
//! El arnés (harness/run.sh) ejecuta este programa con el nombre `mygrep`,
//! con argumentos, stdin y archivos reales. La guía de cada etapa define el
//! contrato exacto: qué imprimir en stdout, qué en stderr y con qué código
//! terminar (0, 1 o 2).
const std = @import("std");

pub fn main() !void {
    var arena = std.heap.ArenaAllocator.init(std.heap.page_allocator);
    defer arena.deinit();
    // args[0] es el nombre del programa; después vienen opciones, patrón y archivos.
    const args = try std.process.argsAlloc(arena.allocator());
    _ = args;

    // Ideas para empezar:
    //   - lee stdin por bloques con std.fs.File.stdin() y arma las líneas tú;
    //   - escribe en stdout con un búfer y vacíalo (flush) antes de salir;
    //   - termina con std.process.exit(0), (1) o (2).
    std.debug.print("error: implementa mygrep (etapa 1: filtra stdin por el patrón)\n", .{});
    std.process.exit(1);
}
