//! Tu shell. Lee el README y la guía de la primera etapa antes de empezar.
const std = @import("std");

/// Ejecuta el script línea por línea y devuelve el código con el que debe
/// terminar el shell (el estado del último comando).
fn runScript(script: []const u8) u8 {
    _ = script;
    std.debug.print("error: implementa el shell: lee cada línea del script y ejecútala\n", .{});
    return 1;
}

pub fn main() !void {
    const allocator = std.heap.page_allocator;
    const args = try std.process.argsAlloc(allocator);
    defer std.process.argsFree(allocator, args);
    if (args.len == 2) {
        // readFileAlloc cierra el archivo antes de volver: los hijos no lo heredan.
        const script = std.fs.cwd().readFileAlloc(allocator, args[1], 64 * 1024 * 1024) catch |err| {
            std.debug.print("error: no se pudo leer {s}: {s}\n", .{ args[1], @errorName(err) });
            std.process.exit(127);
        };
        defer allocator.free(script);
        std.process.exit(runScript(script));
    }
    if (args.len == 1) {
        // Sin argumentos: modo manual. Lee comandos de stdin y escribe el
        // prompt "$ " en stderr solo si stdin es una terminal.
        std.debug.print("error: implementa el modo interactivo: lee comandos de stdin\n", .{});
        std.process.exit(1);
    }
    std.debug.print("error: uso: {s} [script]\n", .{args[0]});
    std.process.exit(2);
}
