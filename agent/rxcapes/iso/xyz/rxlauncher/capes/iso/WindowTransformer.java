package xyz.rxlauncher.capes.iso;

import java.lang.instrument.ClassFileTransformer;
import java.security.ProtectionDomain;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;
import org.objectweb.asm.Type;

/**
 * Вставка вызовов Bridge.WINDOW.accept(событие, данные) в класс GLFW (окно игры 1.13 и новее): имена LWJGL не обфусцированы.
 * Без ветвлений, как и StatsTransformer: таблицы фреймов остаются верными на Java 8–25.
 */
final class WindowTransformer implements ClassFileTransformer {
    private static final String GLFW = "org/lwjgl/glfw/GLFW";

    @Override
    public byte[] transform(ClassLoader loader, String className, Class<?> redefined, ProtectionDomain domain, byte[] bytes) {
        if (redefined != null || bytes == null || loader == null || !GLFW.equals(className)) return null;
        try {
            return patch(bytes);
        } catch (Throwable error) {
            System.err.println("[RxCapes] Window patch skipped: " + error);
            return null;
        }
    }

    static byte[] patch(byte[] bytes) {
        ClassReader reader = new ClassReader(bytes);
        ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        reader.accept(new ClassVisitor(Opcodes.ASM9, writer) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                MethodVisitor next = super.visitMethod(access, name, desc, sig, ex);
                switch (name + desc) {
                    case "nglfwCreateWindow(IIJJJ)J": return new Hook(next, "create", "created");
                    case "glfwWindowHint(II)V": return new Hook(next, "hint", null);
                    case "glfwDefaultWindowHints()V": return new Hook(next, "defaults", null);
                    case "glfwDestroyWindow(J)V": return new Hook(next, "destroy", null);
                    case "glfwShowWindow(J)V":
                    case "glfwMaximizeWindow(J)V":
                    case "glfwRestoreWindow(J)V": return new Hook(next, null, "shown");
                    case "glfwPollEvents()V":
                    case "glfwWaitEventsTimeout(D)V": return new Hook(next, "poll", null);
                    default: return next;
                }
            }
        }, 0);
        return writer.toByteArray();
    }

    private static final class Hook extends MethodVisitor {
        private final String enter;
        private final String exit;

        Hook(MethodVisitor next, String enter, String exit) {
            super(Opcodes.ASM9, next);
            this.enter = enter;
            this.exit = exit;
        }

        @Override
        public void visitCode() {
            super.visitCode();
            if (enter == null) return;
            bridge(enter);
            switch (enter) {
                case "create":
                    super.visitLdcInsn(Type.getObjectType(GLFW));
                    break;
                case "hint":
                    // Оба числа одним long: подсказка в старших битах, значение в младших
                    super.visitVarInsn(Opcodes.ILOAD, 0);
                    super.visitInsn(Opcodes.I2L);
                    super.visitIntInsn(Opcodes.BIPUSH, 32);
                    super.visitInsn(Opcodes.LSHL);
                    super.visitVarInsn(Opcodes.ILOAD, 1);
                    super.visitInsn(Opcodes.I2L);
                    super.visitLdcInsn(0xFFFFFFFFL);
                    super.visitInsn(Opcodes.LAND);
                    super.visitInsn(Opcodes.LOR);
                    box();
                    break;
                case "destroy":
                    super.visitVarInsn(Opcodes.LLOAD, 0);
                    box();
                    break;
                default:
                    super.visitInsn(Opcodes.ACONST_NULL);
                    break;
            }
            accept();
        }

        @Override
        public void visitInsn(int opcode) {
            if (exit != null && opcode == Opcodes.LRETURN) {
                super.visitInsn(Opcodes.DUP2);
                box();
                bridge(exit);
                // [номер окна, приёмник, событие] → [приёмник, событие, номер окна]
                super.visitInsn(Opcodes.DUP2_X1);
                super.visitInsn(Opcodes.POP2);
                accept();
            } else if (exit != null && opcode == Opcodes.RETURN) {
                bridge(exit);
                super.visitVarInsn(Opcodes.LLOAD, 0);
                box();
                accept();
            }
            super.visitInsn(opcode);
        }

        private void box() {
            super.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Long", "valueOf", "(J)Ljava/lang/Long;", false);
        }

        // Bridge из системного загрузчика: виден из любого загрузчика классов игры
        private void bridge(String event) {
            super.visitLdcInsn("xyz.rxlauncher.capes.Bridge");
            super.visitInsn(Opcodes.ICONST_1);
            super.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/ClassLoader", "getSystemClassLoader", "()Ljava/lang/ClassLoader;", false);
            super.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Class", "forName", "(Ljava/lang/String;ZLjava/lang/ClassLoader;)Ljava/lang/Class;", false);
            super.visitLdcInsn("WINDOW");
            super.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/Class", "getField", "(Ljava/lang/String;)Ljava/lang/reflect/Field;", false);
            super.visitInsn(Opcodes.ACONST_NULL);
            super.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/reflect/Field", "get", "(Ljava/lang/Object;)Ljava/lang/Object;", false);
            super.visitTypeInsn(Opcodes.CHECKCAST, "java/util/function/BiConsumer");
            super.visitLdcInsn(event);
        }

        private void accept() {
            super.visitMethodInsn(Opcodes.INVOKEINTERFACE, "java/util/function/BiConsumer", "accept", "(Ljava/lang/Object;Ljava/lang/Object;)V", true);
        }
    }
}
