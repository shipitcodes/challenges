const std = @import("std");

pub fn main() !void {
    var buffer: [4096]u8 = undefined;
    while (try std.fs.File.stdin().read(&buffer) != 0) {}
    std.debug.print("error: implementa la capacidad de la etapa actual\n", .{});
    std.process.exit(1);
}
