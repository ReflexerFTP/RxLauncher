package xyz.rxlauncher.capes.iso;

import java.lang.instrument.ClassFileTransformer;
import java.security.ProtectionDomain;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Значок Rx в табе: в методе «ник игрока для таба» (его находит TabFinder) перед каждым return
 * вставляет результат = Bridge.TAB.apply(результат, данные игрока). Вставка без ветвлений, как в AuthlibTransformer.
 */
final class TabTransformer implements ClassFileTransformer {
    private static final String BRIDGE = "xyz.rxlauncher.capes.Bridge";

    @Override
    public byte[] transform(ClassLoader loader, String className, Class<?> redefined, ProtectionDomain domain, byte[] bytes) {
        if (redefined != null || bytes == null || loader == null || loader == TabTransformer.class.getClassLoader()) return null;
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
            String[] target = TabFinder.find(bytes);
            return target == null ? null : patch(bytes, target[0], target[1], className);
        } catch (Throwable error) {
            System.err.println("[RxCapes] Could not patch tab list: " + error);
            return null;
        }
    }

    static byte[] patch(byte[] bytes, String method, String descriptor, String className) {
        ClassReader reader = new ClassReader(bytes);
        ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        String returnType = descriptor.substring(descriptor.indexOf(')') + 2, descriptor.length() - 1);
        reader.accept(new ClassVisitor(Opcodes.ASM9, writer) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
                MethodVisitor next = super.visitMethod(access, name, desc, signature, exceptions);
                if (!method.equals(name) || !descriptor.equals(desc)) return next;
                return new MethodVisitor(Opcodes.ASM9, next) {
                    @Override
                    public void visitInsn(int opcode) {
                        if (opcode == Opcodes.ARETURN) {
                            // стек: результат
                            super.visitLdcInsn(BRIDGE);
                            super.visitInsn(Opcodes.ICONST_1);
                            super.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/ClassLoader", "getSystemClassLoader", "()Ljava/lang/ClassLoader;", false);
                            super.visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/Class", "forName", "(Ljava/lang/String;ZLjava/lang/ClassLoader;)Ljava/lang/Class;", false);
                            super.visitLdcInsn("TAB");
                            super.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/Class", "getField", "(Ljava/lang/String;)Ljava/lang/reflect/Field;", false);
                            super.visitInsn(Opcodes.ACONST_NULL);
                            super.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/reflect/Field", "get", "(Ljava/lang/Object;)Ljava/lang/Object;", false);
                            super.visitTypeInsn(Opcodes.CHECKCAST, "java/util/function/BiFunction");
                            // стек: результат, функция → функция, результат, данные игрока
                            super.visitInsn(Opcodes.SWAP);
                            super.visitVarInsn(Opcodes.ALOAD, 1);
                            super.visitMethodInsn(Opcodes.INVOKEINTERFACE, "java/util/function/BiFunction", "apply", "(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;", true);
                            super.visitTypeInsn(Opcodes.CHECKCAST, returnType);
                        }
                        super.visitInsn(opcode);
                    }
                };
            }
        }, 0);
        System.out.println("[RxCapes] Tab badge hooked: " + className + "." + method + descriptor);
        return writer.toByteArray();
    }
}
