package xyz.rxlauncher.capes.iso;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.Label;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Находит в классах игры метод «ник игрока для таба» без имён: они разные в каждой версии
 * и у каждого загрузчика (vanilla — обфусцированные, Fabric — intermediary, Forge — SRG или Mojang).
 * Таб — единственный класс, где сравнивают пинг с порогами 150/300/600/1000 мс, а нужный метод
 * в нём — единственный с одним аргументом (данные игрока), который берёт ник из GameProfile
 * и проверяет на null отображаемое имя от сервера. Так устроено с 1.8 до 26.x.
 */
final class TabFinder {
    static final String PROFILE = "com/mojang/authlib/GameProfile";
    private static final byte[] PROFILE_BYTES = PROFILE.getBytes(StandardCharsets.UTF_8);
    private static final int[] PINGS = {150, 300, 600, 1000};

    private TabFinder() {
    }

    /** {имя, дескриптор} метода или null, если класс — не таб. */
    static String[] find(byte[] bytes) {
        if (!contains(bytes, PROFILE_BYTES)) return null;
        Set<Integer> numbers = new HashSet<>();
        List<String[]> candidates = new ArrayList<>();
        new ClassReader(bytes).accept(new ClassVisitor(Opcodes.ASM9) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String descriptor, String signature, String[] exceptions) {
                boolean shape = (access & (Opcodes.ACC_STATIC | Opcodes.ACC_ABSTRACT | Opcodes.ACC_BRIDGE | Opcodes.ACC_SYNTHETIC)) == 0
                        && oneObjectArgument(descriptor) && descriptor.charAt(descriptor.indexOf(')') + 1) == 'L';
                return new MethodVisitor(Opcodes.ASM9) {
                    private boolean profileName;
                    private boolean nullCheck;

                    @Override
                    public void visitIntInsn(int opcode, int operand) {
                        if (opcode == Opcodes.SIPUSH || opcode == Opcodes.BIPUSH) numbers.add(operand);
                    }

                    @Override
                    public void visitLdcInsn(Object value) {
                        if (value instanceof Integer) numbers.add((Integer) value);
                    }

                    @Override
                    public void visitMethodInsn(int opcode, String owner, String method, String desc, boolean itf) {
                        if (PROFILE.equals(owner) && ("getName".equals(method) || "name".equals(method)) && "()Ljava/lang/String;".equals(desc)) profileName = true;
                    }

                    @Override
                    public void visitJumpInsn(int opcode, Label label) {
                        if (opcode == Opcodes.IFNULL || opcode == Opcodes.IFNONNULL) nullCheck = true;
                    }

                    @Override
                    public void visitEnd() {
                        if (shape && profileName && nullCheck) candidates.add(new String[]{name, descriptor});
                    }
                };
            }
        }, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
        for (int ping : PINGS) if (!numbers.contains(ping)) return null;
        return candidates.size() == 1 ? candidates.get(0) : null;
    }

    /** (Lкласс;) — ровно один аргумент-объект, не массив. */
    static boolean oneObjectArgument(String descriptor) {
        int end = descriptor.indexOf(')');
        return descriptor.startsWith("(L") && descriptor.indexOf(';') == end - 1;
    }

    private static boolean contains(byte[] haystack, byte[] needle) {
        outer:
        for (int i = 0, last = haystack.length - needle.length; i <= last; i++) {
            for (int j = 0; j < needle.length; j++) if (haystack[i + j] != needle[j]) continue outer;
            return true;
        }
        return false;
    }
}
