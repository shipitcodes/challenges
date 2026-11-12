import java.io.IOException;
import java.io.PrintStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;

/** Parser de JSON: lee un documento por stdin y escribe su forma canónica en stdout. */
public final class Main {
    private Main() {}

    /** Documento inválido. main lo imprime como {@code error: <mensaje>} y sale con código 1. */
    static final class JsonError extends RuntimeException {
        JsonError(String message) {
            super(message);
        }
    }

    /** Convierte el texto JSON en tus propias estructuras de datos. */
    static Object parse(String source) {
        throw new JsonError("implementa parse");
    }

    /** Escribe un valor ya parseado en la forma canónica del proyecto. */
    static String canonical(Object value) {
        throw new JsonError("implementa canonical");
    }

    // System.out y System.err usan la codificación del sistema; aquí siempre se escribe UTF-8.
    private static void write(PrintStream stream, String text) {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        stream.write(bytes, 0, bytes.length);
        stream.flush();
    }

    private static void fail(String message) {
        write(System.err, "error: " + message + "\n");
        System.exit(1);
    }

    public static void main(String[] args) throws IOException {
        byte[] data = System.in.readAllBytes();
        String source;
        try {
            source = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(data)).toString();
        } catch (CharacterCodingException error) {
            fail("input is not valid UTF-8");
            return;
        }
        String output;
        try {
            output = canonical(parse(source));
        } catch (JsonError error) {
            fail(error.getMessage());
            return;
        }
        write(System.out, output + "\n");
    }
}
