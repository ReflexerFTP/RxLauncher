package xyz.rxlauncher.capes.iso;

import java.lang.instrument.ClassFileTransformer;
import java.security.ProtectionDomain;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.Label;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Мир друга, открытый по LAN, пускает и без лицензии. Но игра считает мир «локальным», только если он найден в списке LAN,
 * а при входе по адресу (RxTunnel) обрывает вход сама, не дойдя до сервера: «Недействительная сессия».
 * Здесь неудачная отметка в сервисе сессий не обрывает вход — как при входе из списка LAN.
 * Решает по-прежнему сервер: обычные серверы с проверкой лицензии такого игрока не пустят.
 */
final class JoinTransformer implements ClassFileTransformer {
    private static final String ERROR = "com/mojang/authlib/exceptions/AuthenticationException";
    private static final String INNER = "rx$joinServer";

    @Override
    public byte[] transform(ClassLoader loader, String className, Class<?> redefined, ProtectionDomain domain, byte[] bytes) {
        if (!AuthlibTransformer.TARGET.equals(className) || redefined != null) return null;
        try {
            return patch(bytes);
        } catch (Throwable error) {
            System.err.println("[RxCapes] Could not patch join: " + error);
            return null;
        }
    }

    /** joinServer переименовывается, на его месте — обёртка с перехватом ошибки входа. */
    static byte[] patch(byte[] bytes) {
        ClassReader reader = new ClassReader(bytes);
        ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        int[] patched = {0};
        String[] owner = {""};
        reader.accept(new ClassVisitor(Opcodes.ASM9, writer) {
            @Override
            public void visit(int version, int access, String name, String signature, String parent, String[] interfaces) {
                owner[0] = name;
                super.visit(version, access, name, signature, parent, interfaces);
            }

            @Override
            public MethodVisitor visitMethod(int access, String name, String descriptor, String signature, String[] exceptions) {
                if (!isJoin(access, name, descriptor)) return super.visitMethod(access, name, descriptor, signature, exceptions);
                patched[0]++;
                MethodVisitor wrap = super.visitMethod(access, name, descriptor, signature, exceptions);
                Label start = new Label(), end = new Label(), failed = new Label();
                wrap.visitCode();
                wrap.visitTryCatchBlock(start, end, failed, ERROR);
                wrap.visitLabel(start);
                for (int i = 0; i < 4; i++) wrap.visitVarInsn(Opcodes.ALOAD, i);
                wrap.visitMethodInsn(Opcodes.INVOKESPECIAL, owner[0], INNER, descriptor, false);
                wrap.visitLabel(end);
                wrap.visitInsn(Opcodes.RETURN);
                wrap.visitLabel(failed);
                wrap.visitFrame(Opcodes.F_SAME1, 0, null, 1, new Object[]{ERROR});
                wrap.visitInsn(Opcodes.POP);
                wrap.visitFieldInsn(Opcodes.GETSTATIC, "java/lang/System", "out", "Ljava/io/PrintStream;");
                wrap.visitLdcInsn("[RxCapes] No session for this server, joining as in LAN");
                wrap.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/io/PrintStream", "println", "(Ljava/lang/String;)V", false);
                wrap.visitInsn(Opcodes.RETURN);
                wrap.visitMaxs(0, 0);
                wrap.visitEnd();
                return super.visitMethod(Opcodes.ACC_PRIVATE | Opcodes.ACC_SYNTHETIC, INNER, descriptor, signature, exceptions);
            }
        }, 0);
        if (patched[0] != 1) return null;
        System.out.println("[RxCapes] Patched LAN join");
        return writer.toByteArray();
    }

    /** До 1.20.2 первый аргумент — GameProfile, позже — UUID. */
    static boolean isJoin(int access, String name, String descriptor) {
        if ((access & (Opcodes.ACC_STATIC | Opcodes.ACC_ABSTRACT | Opcodes.ACC_BRIDGE | Opcodes.ACC_SYNTHETIC)) != 0) return false;
        return "joinServer".equals(name) && ("(Ljava/util/UUID;Ljava/lang/String;Ljava/lang/String;)V".equals(descriptor)
            || "(Lcom/mojang/authlib/GameProfile;Ljava/lang/String;Ljava/lang/String;)V".equals(descriptor));
    }
}
