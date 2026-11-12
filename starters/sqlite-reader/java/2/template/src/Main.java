import java.io.FileOutputStream;
import java.io.FileDescriptor;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/**
 * mysqlite: un lector de archivos SQLite 3 escrito desde cero.
 *
 * <pre>
 *   mysqlite &lt;archivo-de-base-de-datos&gt; &lt;comando&gt;
 * </pre>
 *
 * <p>{@code <comando>} es un solo argumento: un comando con punto (".dbinfo",
 * ".page 2", ...) o una sentencia SQL ("SELECT COUNT(*) FROM t"). La salida
 * va a stdout, una línea por resultado. Ante cualquier error, escribe
 * "error: &lt;mensaje&gt;" en stderr, nada en stdout, y termina con 1.
 *
 * <p>Usa solo la biblioteca estándar. No uses JDBC ni bibliotecas de SQLite:
 * el objetivo es decodificar tú el formato.
 */
public final class Main {
    private Main() {}

    /** Error que se informa como «error: <mensaje>» con código de salida 1. */
    static final class MySqliteException extends Exception {
        MySqliteException(String message) {
            super(message);
        }
    }

    static List<String> dbinfo(byte[] db) throws MySqliteException {
        throw new MySqliteException("implementa .dbinfo");
    }

    static List<String> page(byte[] db, List<String> args) throws MySqliteException {
        throw new MySqliteException("implementa .page");
    }

    static List<String> cells(byte[] db, List<String> args) throws MySqliteException {
        throw new MySqliteException("implementa .cells");
    }

    static List<String> records(byte[] db, List<String> args) throws MySqliteException {
        throw new MySqliteException("implementa .records");
    }

    static List<String> tables(byte[] db) throws MySqliteException {
        throw new MySqliteException("implementa .tables");
    }

    static List<String> schema(byte[] db) throws MySqliteException {
        throw new MySqliteException("implementa .schema");
    }

    static List<String> query(byte[] db, String sql) throws MySqliteException {
        throw new MySqliteException("implementa las consultas SQL");
    }

    static List<String> run(String[] args) throws MySqliteException {
        if (args.length != 2) {
            throw new MySqliteException("usage: mysqlite <database-file> <command>");
        }
        String path = args[0];
        String command = args[1];
        byte[] db;
        try {
            db = Files.readAllBytes(Path.of(path));
        } catch (IOException | RuntimeException error) {
            throw new MySqliteException("cannot open " + path);
        }
        if (!command.startsWith(".")) {
            return query(db, command);
        }
        List<String> words = Arrays.asList(command.trim().split("\\s+"));
        List<String> rest = words.subList(1, words.size());
        switch (words.get(0)) {
            case ".dbinfo":
                return dbinfo(db);
            case ".page":
                return page(db, rest);
            case ".cells":
                return cells(db, rest);
            case ".records":
                return records(db, rest);
            case ".tables":
                return tables(db);
            case ".schema":
                return schema(db);
            default:
                throw new MySqliteException("unknown command: " + words.get(0));
        }
    }

    public static void main(String[] args) throws IOException {
        List<String> lines;
        try {
            lines = run(args);
        } catch (MySqliteException error) {
            System.err.println("error: " + error.getMessage());
            System.exit(1);
            return;
        }
        // Escribe bytes UTF-8 sin depender del locale (el arnés usa LC_ALL=C).
        StringBuilder text = new StringBuilder();
        for (String line : lines) {
            text.append(line).append('\n');
        }
        OutputStream out = new FileOutputStream(FileDescriptor.out);
        out.write(text.toString().getBytes(StandardCharsets.UTF_8));
        out.flush();
    }
}
