package xyz.rxlauncher.capes.iso;

import java.lang.instrument.ClassFileTransformer;
import java.security.ProtectionDomain;
import java.util.List;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;
import org.objectweb.asm.Type;

/**
 * Безветвенная вставка вызовов Bridge.STATS.accept(tag, payload) в методы, найденные StatsFinder.
 * COMPUTE_MAXS без ветвлений гарантирует корректные таблицы фреймов на Java 8–25 и совместимость с Mixin/Forge.
 */
final class StatsTransformer implements ClassFileTransformer {
    private static final String BRIDGE = "xyz.rxlauncher.capes.Bridge";
    private final StatsService service;
    private final boolean frames;

    StatsTransformer(StatsService service, boolean frames) {
        this.service = service;
        this.frames = frames;
    }

    @Override
    public byte[] transform(ClassLoader loader, String className, Class<?> redefined, ProtectionDomain domain, byte[] bytes) {
        if (redefined != null || bytes == null || loader == null || loader == StatsTransformer.class.getClassLoader()) return null;
        if (className == null
                || className.startsWith("java/")
                || className.startsWith("javax/")
                || className.startsWith("jdk/")
                || className.startsWith("sun/")
                || className.startsWith("com/sun/")
                || className.startsWith("xyz/rxlauncher/")
                || className.startsWith("org/objectweb/")) {
            return null;
        }
        try {
            List<StatsFinder.Hook> hooks = StatsFinder.find(className, bytes);
            if (hooks.isEmpty() || !frames && hooks.get(0).kind == StatsFinder.Kind.FRAME) return null;
            byte[] patched = patch(bytes, hooks);
            for (StatsFinder.Hook hook : hooks) {
                service.onHooked(hook.tag, className + "." + hook.method + (hook.descriptor == null ? "" : hook.descriptor));
            }
            return patched;
        } catch (Throwable error) {
            System.err.println("[RxCapes] Stats patch skipped for " + className + ": " + error);
            return null;
        }
    }

    static byte[] patch(byte[] bytes, List<StatsFinder.Hook> hooks) {
        ClassReader reader = new ClassReader(bytes);
        ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        reader.accept(new ClassVisitor(Opcodes.ASM9, writer) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                MethodVisitor next = super.visitMethod(access, name, desc, sig, ex);
                StatsFinder.Hook matched = null;
                for (StatsFinder.Hook hook : hooks) {
                    if (hook.method.equals(name) && (hook.descriptor == null || hook.descriptor.equals(desc))) {
                        matched = hook;
                        break;
                    }
                }
                if (matched == null) return next;
                final StatsFinder.Hook hook = matched;
                return new MethodVisitor(Opcodes.ASM9, next) {
                    @Override
                    public void visitCode() {
                        super.visitCode();
                        if (hook.kind != StatsFinder.Kind.INIT_ARG1) {
                            emitCall(this, hook, reader.getClassName());
                        }
                    }

                    @Override
                    public void visitInsn(int opcode) {
                        if (hook.kind == StatsFinder.Kind.INIT_ARG1 && opcode == Opcodes.RETURN) {
                            emitCall(this, hook, reader.getClassName());
                        }
                        super.visitInsn(opcode);
                    }
                };
            }
        }, 0);
        return writer.toByteArray();
    }

    private static void emitCall(MethodVisitor mv, StatsFinder.Hook hook, String owner) {
        // Получаем Bridge.STATS из системного загрузчика (работает из любого модульного/модового ClassLoader)
        mv.visitLdcInsn(BRIDGE);
        mv.visitInsn(Opcodes.ICONST_1);
        mv.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/ClassLoader", "getSystemClassLoader", "()Ljava/lang/ClassLoader;", false);
        mv.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Class", "forName", "(Ljava/lang/String;ZLjava/lang/ClassLoader;)Ljava/lang/Class;", false);
        mv.visitLdcInsn("STATS");
        mv.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/Class", "getField", "(Ljava/lang/String;)Ljava/lang/reflect/Field;", false);
        mv.visitInsn(Opcodes.ACONST_NULL);
        mv.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/reflect/Field", "get", "(Ljava/lang/Object;)Ljava/lang/Object;", false);
        mv.visitTypeInsn(Opcodes.CHECKCAST, "java/util/function/BiConsumer");
        mv.visitLdcInsn(hook.tag);

        switch (hook.kind) {
            case FRAME:
                // Сам класс: по нему FrameService узнаёт, активно ли окно
                mv.visitLdcInsn(Type.getObjectType(owner));
                break;
            case INIT_ARG1:
            case ENTRY_ARG1:
                mv.visitVarInsn(Opcodes.ALOAD, 1);
                break;
            case ENTRY_THIS:
                mv.visitVarInsn(Opcodes.ALOAD, 0);
                break;
            case ENTRY_ARG1_ARG2:
                mv.visitInsn(Opcodes.ICONST_2);
                mv.visitTypeInsn(Opcodes.ANEWARRAY, "java/lang/Object");
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_0);
                mv.visitVarInsn(Opcodes.ALOAD, 1);
                mv.visitInsn(Opcodes.AASTORE);
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_1);
                mv.visitVarInsn(Opcodes.ALOAD, 2);
                mv.visitInsn(Opcodes.AASTORE);
                break;
            case ENTRY_THIS_BYTE1:
                mv.visitInsn(Opcodes.ICONST_2);
                mv.visitTypeInsn(Opcodes.ANEWARRAY, "java/lang/Object");
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_0);
                mv.visitVarInsn(Opcodes.ALOAD, 0);
                mv.visitInsn(Opcodes.AASTORE);
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_1);
                mv.visitVarInsn(Opcodes.ILOAD, 1);
                mv.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Byte", "valueOf", "(B)Ljava/lang/Byte;", false);
                mv.visitInsn(Opcodes.AASTORE);
                break;
            case ENTRY_ARG2_INT3:
                mv.visitInsn(Opcodes.ICONST_2);
                mv.visitTypeInsn(Opcodes.ANEWARRAY, "java/lang/Object");
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_0);
                mv.visitVarInsn(Opcodes.ALOAD, 2);
                mv.visitInsn(Opcodes.AASTORE);
                mv.visitInsn(Opcodes.DUP);
                mv.visitInsn(Opcodes.ICONST_1);
                mv.visitVarInsn(Opcodes.ILOAD, 3);
                mv.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Integer", "valueOf", "(I)Ljava/lang/Integer;", false);
                mv.visitInsn(Opcodes.AASTORE);
                break;
        }
        mv.visitMethodInsn(Opcodes.INVOKEINTERFACE, "java/util/function/BiConsumer", "accept", "(Ljava/lang/Object;Ljava/lang/Object;)V", true);
    }
}
