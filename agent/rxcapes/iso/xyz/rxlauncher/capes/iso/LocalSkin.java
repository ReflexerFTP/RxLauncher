package xyz.rxlauncher.capes.iso;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Locale;

/**
 * Скин, надетый в лаунчере. Игра берёт текстуры только по ссылке HTTP, поэтому файл отдаётся с 127.0.0.1:
 * ничего не уходит в сеть, и скин виден без интернета. Имя в ссылке — SHA-256 картинки: игра хранит скины в кэше
 * по имени, и новый скин не спутается со старым.
 */
final class LocalSkin {
    private static final int LIMIT = 256 * 1024;

    final String nick;
    final boolean slim;
    private final byte[] png;
    private final String hash;
    private volatile int port;

    private LocalSkin(String nick, boolean slim, byte[] png, String hash) {
        this.nick = nick;
        this.slim = slim;
        this.png = png;
        this.hash = hash;
    }

    /** Параметр агента: «slim» или «classic», двоеточие, путь к файлу в base64url. null — скина нет или файл не подходит. */
    static LocalSkin open(String option, String nick) {
        int colon = option.indexOf(':');
        if (colon < 0 || nick.isEmpty()) return null;
        try {
            String path = new String(Base64.getUrlDecoder().decode(option.substring(colon + 1)), StandardCharsets.UTF_8);
            byte[] bytes;
            try (InputStream input = new FileInputStream(path)) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) > 0) {
                    output.write(buffer, 0, count);
                    if (output.size() > LIMIT) throw new IllegalStateException("Skin is too large");
                }
                bytes = output.toByteArray();
            }
            if (bytes.length < 24 || bytes[0] != (byte) 0x89 || bytes[1] != 'P' || bytes[2] != 'N' || bytes[3] != 'G') throw new IllegalStateException("Skin is not a PNG");
            StringBuilder hash = new StringBuilder();
            for (byte value : MessageDigest.getInstance("SHA-256").digest(bytes)) hash.append(String.format("%02x", value & 0xff));
            return new LocalSkin(nick.toLowerCase(Locale.ROOT), option.startsWith("slim:"), bytes, hash.toString());
        } catch (Throwable error) {
            System.err.println("[RxCapes] Local skin skipped: " + error);
            return null;
        }
    }

    boolean belongsTo(String name) {
        return name != null && port != 0 && nick.equals(name.toLowerCase(Locale.ROOT));
    }

    String url() {
        return "http://127.0.0.1:" + port + "/" + hash + ".png";
    }

    void start() {
        try {
            ServerSocket server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
            Thread thread = new Thread(() -> serve(server), "RxCapes skin");
            thread.setDaemon(true);
            thread.start();
            port = server.getLocalPort();
        } catch (Throwable error) {
            System.err.println("[RxCapes] Local skin is off: " + error);
        }
    }

    private void serve(ServerSocket server) {
        while (true) {
            try (Socket socket = server.accept()) {
                socket.setSoTimeout(3000);
                answer(socket);
            } catch (Throwable ignored) {
                // Оборванное соединение не должно остановить раздачу
                if (server.isClosed()) return;
            }
        }
    }

    private void answer(Socket socket) throws Exception {
        InputStream input = socket.getInputStream();
        StringBuilder head = new StringBuilder();
        int symbol;
        while (head.length() < 8192 && (symbol = input.read()) >= 0) {
            head.append((char) symbol);
            if (head.length() >= 4 && head.lastIndexOf("\r\n\r\n") == head.length() - 4) break;
        }
        boolean found = head.toString().startsWith("GET /" + hash + ".png ");
        OutputStream output = socket.getOutputStream();
        String headers = found
                ? "HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: " + png.length + "\r\nConnection: close\r\n\r\n"
                : "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
        output.write(headers.getBytes(StandardCharsets.US_ASCII));
        if (found) output.write(png);
        output.flush();
    }
}
