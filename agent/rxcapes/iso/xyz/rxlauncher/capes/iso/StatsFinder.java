package xyz.rxlauncher.capes.iso;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.FieldVisitor;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Находит нужные для точной статистики классы и методы Minecraft без привязки к обфусцированным именам
 * (работает на vanilla, Fabric, Forge, NeoForge, Quilt, OptiFine от 1.16 до 26.3+):
 *   1) DeathScreen.<init> — открытие экрана смерти;
 *   2) ClientboundSetHealthPacket.handle — переход HP > 0 → <= 0 (мгновенный респавн на PvP-серверах);
 *   3) Gui / Hud (setOverlayMessage, setSubtitle, setTitle) — ActionBar, Title и Subtitle;
 *   4) ChatComponent.logChatMessage — живой Component чата с TranslatableContents (death.attack.*);
 *   5) MultiPlayerGameMode.attack — фиксация атак игрока по целям;
 *   6) LivingEntity.handleEntityEvent(byte) — точный момент смерти сущности (eventId == 3);
 *   7) StatsCounter.increment — реальное изменение ванильных счётчиков (mob_kills, player_kills, deaths);
 *   8) ChatComponent.addRecentChat(String) — то, что игрок сам отправил в чат (для «Итогов года»).
 */
final class StatsFinder {
    enum Kind {
        INIT_ARG1,
        ENTRY_THIS,
        ENTRY_ARG1,
        ENTRY_ARG1_ARG2,
        ENTRY_THIS_BYTE1,
        ENTRY_ARG2_INT3,
        FRAME
    }

    static final class Hook {
        final String method;
        final String descriptor;
        final Kind kind;
        final String tag;

        Hook(String method, String descriptor, Kind kind, String tag) {
            this.method = method;
            this.descriptor = descriptor;
            this.kind = kind;
            this.tag = tag;
        }
    }

    private static final byte[] DEATH_RESPAWN = utf8("deathScreen.respawn");
    private static final byte[] DEATH_TITLE = utf8("deathScreen.title");
    private static final byte[] GUI_RECORD = utf8("record.nowPlaying");
    private static final byte[] CHAT_FMT1 = utf8("[CHAT] {}");
    private static final byte[] CHAT_FMT2 = utf8("[CHAT] ");
    private static final byte[] GM_CLICK = utf8("Ignoring click in mismatching container");
    private static final byte[] GM_CREATIVE = utf8("Creative start");
    private static final byte[] LIVING_ABSORB = utf8("AbsorptionAmount");
    private static final byte[] LIVING_FALL = utf8("FallFlying");
    private static final byte[] GAME_PROFILE = utf8("com/mojang/authlib/GameProfile");
    private static final byte[] SET_HEALTH_INIT = utf8("(FIF)V");
    private static final byte[] STATS_MAP = utf8("Object2IntMap");

    private static final String[] SKIP_PREFIXES = {
        "java/", "javax/", "sun/", "jdk/", "com/sun/", "org/lwjgl/", "io/netty/",
        "com/google/", "org/apache/", "it/unimi/", "org/slf4j/", "org/objectweb/",
        "com/mojang/authlib/", "com/mojang/brigadier/", "com/mojang/datafixers/",
        "com/mojang/serialization/", "xyz/rxlauncher/"
    };

    private StatsFinder() {
    }

    /**
     * Метод, которым игра показывает готовый кадр. Имена LWJGL не обфусцированы: GLFW (1.13+), Display (до 1.12.2),
     * SDL и Vulkan (новые версии и моды). Описание null — любое: метод с таким именем в классе один.
     */
    private static Hook frameHook(String className) {
        switch (className) {
            case "org/lwjgl/glfw/GLFW": return new Hook("glfwSwapBuffers", null, Kind.FRAME, "frame");
            case "org/lwjgl/opengl/Display": return new Hook("update", "()V", Kind.FRAME, "frame");
            case "org/lwjgl/sdl/SDLVideo": return new Hook("SDL_GL_SwapWindow", null, Kind.FRAME, "frame");
            case "org/lwjgl/vulkan/KHRSwapchain": return new Hook("vkQueuePresentKHR", null, Kind.FRAME, "frame");
            default: return null;
        }
    }

    static List<Hook> find(String className, byte[] bytes) {
        if (bytes == null || bytes.length < 64) return Collections.emptyList();
        Hook frame = className == null ? null : frameHook(className);
        if (frame != null) return Collections.singletonList(frame);
        if (className != null) {
            for (String prefix : SKIP_PREFIXES) {
                if (className.startsWith(prefix)) return Collections.emptyList();
            }
        }

        // Быстрый отсев по байтам до разбора ClassReader (почти нулевые затраты на старте игры)
        boolean maybeDeath = contains(bytes, DEATH_RESPAWN) && contains(bytes, DEATH_TITLE);
        boolean maybeGui = contains(bytes, GUI_RECORD);
        boolean maybeChat = contains(bytes, CHAT_FMT1) || contains(bytes, CHAT_FMT2);
        boolean maybeGm = contains(bytes, GM_CLICK) || contains(bytes, GM_CREATIVE);
        boolean maybeLiving = contains(bytes, LIVING_ABSORB) && contains(bytes, LIVING_FALL) && !contains(bytes, GAME_PROFILE);
        boolean maybeHealth = contains(bytes, SET_HEALTH_INIT);
        boolean maybeStats = contains(bytes, STATS_MAP);

        if (!maybeDeath && !maybeGui && !maybeChat && !maybeGm && !maybeLiving && !maybeHealth && !maybeStats) {
            return Collections.emptyList();
        }

        List<Hook> hooks = new ArrayList<>();
        String[] ownerRef = {className != null ? className : ""};
        List<String> nonStaticFields = new ArrayList<>();
        List<String> allFields = new ArrayList<>();
        boolean[] hasInitFIF = {false};
        List<String[]> byteMethods = new ArrayList<>();
        List<String[]> statIncCandidates = new ArrayList<>();
        List<String[]> setHealthCandidates = new ArrayList<>();
        List<String[]> sayCandidates = new ArrayList<>();
        boolean[] logsChat = {false};

        new ClassReader(bytes).accept(new ClassVisitor(Opcodes.ASM9) {
            @Override
            public void visit(int version, int access, String name, String sig, String sup, String[] interfaces) {
                ownerRef[0] = name;
            }

            @Override
            public FieldVisitor visitField(int access, String name, String desc, String sig, Object value) {
                allFields.add(desc);
                if ((access & Opcodes.ACC_STATIC) == 0) nonStaticFields.add(desc);
                return null;
            }

            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                boolean isStatic = (access & Opcodes.ACC_STATIC) != 0;
                boolean isAbstract = (access & Opcodes.ACC_ABSTRACT) != 0;
                boolean isSynth = (access & (Opcodes.ACC_SYNTHETIC | Opcodes.ACC_BRIDGE)) != 0;
                if (isAbstract) return null;

                if ("<init>".equals(name) && "(FIF)V".equals(desc)) hasInitFIF[0] = true;

                // 1. DeathScreen.<init>(LComponent;...)V
                if (maybeDeath && "<init>".equals(name) && desc.startsWith("(L")) {
                    hooks.add(new Hook(name, desc, Kind.INIT_ARG1, "deathScreen"));
                    return null;
                }

                if (isStatic || isSynth) return null;

                // 6. LivingEntity.handleEntityEvent(B)V
                if (maybeLiving && "(B)V".equals(desc)) {
                    byteMethods.add(new String[]{name, desc});
                    return null;
                }

                if (maybeChat && (access & Opcodes.ACC_PUBLIC) != 0 && "(Ljava/lang/String;)V".equals(desc) && !"<init>".equals(name)) {
                    sayCandidates.add(new String[]{name, desc});
                }

                boolean isObjVoid = isOneObjVoid(desc);
                boolean isObjBoolVoid = isOneObjBoolVoid(desc);
                boolean isTwoObjVoid = isTwoObjVoid(desc);
                boolean isStatMethod = maybeStats && isTwoObjIntVoid(desc);

                if (!maybeGui && !maybeChat && !maybeGm && !maybeHealth && !isStatMethod) return null;

                final String selfType = ownerRef[0];
                final String arg1Type = isObjVoid || isObjBoolVoid ? firstObjType(desc) : null;
                final String[] twoTypes = isTwoObjVoid ? twoObjTypes(desc) : null;

                return new MethodVisitor(Opcodes.ASM9) {
                    boolean hasChatLiteral;
                    boolean has60;
                    boolean callsAB;
                    boolean dispatchesThis;
                    boolean callsMapPut;
                    boolean callsSelfSameDesc;
                    final List<String> puts = new ArrayList<>();

                    @Override
                    public void visitLdcInsn(Object value) {
                        if (maybeChat && value instanceof String) {
                            String s = (String) value;
                            if ("[CHAT] {}".equals(s) || "[CHAT] ".equals(s)) {
                                hasChatLiteral = true;
                                logsChat[0] = true;
                            }
                        }
                    }

                    @Override
                    public void visitIntInsn(int opcode, int operand) {
                        if (maybeGui && (opcode == Opcodes.BIPUSH || opcode == Opcodes.SIPUSH) && operand == 60) {
                            has60 = true;
                        }
                    }

                    @Override
                    public void visitFieldInsn(int opcode, String owner, String fname, String fdesc) {
                        if (maybeGui && opcode == Opcodes.PUTFIELD && owner.equals(selfType)) {
                            puts.add(fdesc);
                        }
                    }

                    @Override
                    public void visitMethodInsn(int opcode, String owner, String mname, String mdesc, boolean itf) {
                        if (maybeGm && twoTypes != null && owner.equals(twoTypes[0]) && mdesc.equals("(L" + twoTypes[1] + ";)V")) {
                            callsAB = true;
                        }
                        if (maybeHealth && isObjVoid && itf && mdesc.equals("(L" + selfType + ";)V")) {
                            dispatchesThis = true;
                        }
                        if (isStatMethod) {
                            if (owner.contains("Object2IntMap") && "put".equals(mname)) callsMapPut = true;
                            if (owner.equals(selfType) && mdesc.equals(desc)) callsSelfSameDesc = true;
                        }
                    }

                    @Override
                    public void visitEnd() {
                        if (maybeChat && isObjVoid && hasChatLiteral) {
                            hooks.add(new Hook(name, desc, Kind.ENTRY_ARG1, "chat"));
                        }
                        if (maybeGui && arg1Type != null) {
                            String arg1Desc = "L" + arg1Type + ";";
                            if (isObjBoolVoid && has60 && puts.size() == 3 && arg1Desc.equals(puts.get(0)) && "I".equals(puts.get(1)) && "Z".equals(puts.get(2))) {
                                hooks.add(new Hook(name, desc, Kind.ENTRY_ARG1, "overlay"));
                            } else if (isObjVoid && puts.size() == 1 && arg1Desc.equals(puts.get(0))) {
                                hooks.add(new Hook(name, desc, Kind.ENTRY_ARG1, "subtitle"));
                            } else if (isObjVoid && puts.size() == 2 && arg1Desc.equals(puts.get(0)) && "I".equals(puts.get(1))) {
                                hooks.add(new Hook(name, desc, Kind.ENTRY_ARG1, "title"));
                            }
                        }
                        if (maybeGm && isTwoObjVoid && callsAB) {
                            hooks.add(new Hook(name, desc, Kind.ENTRY_ARG1_ARG2, "attack"));
                        }
                        if (maybeHealth && isObjVoid && dispatchesThis) {
                            setHealthCandidates.add(new String[]{name, desc});
                        }
                        if (isStatMethod && !callsMapPut && callsSelfSameDesc) {
                            statIncCandidates.add(new String[]{name, desc});
                        }
                    }
                };
            }
        }, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);

        // Только в самом классе чата и только если такой метод там один
        if (logsChat[0] && sayCandidates.size() == 1) {
            String[] say = sayCandidates.get(0);
            boolean taken = false;
            for (Hook hook : hooks) if (hook.method.equals(say[0]) && say[1].equals(hook.descriptor)) taken = true;
            if (!taken) hooks.add(new Hook(say[0], say[1], Kind.ENTRY_ARG1, "say"));
        }

        if (maybeLiving && byteMethods.size() == 1) {
            hooks.add(new Hook(byteMethods.get(0)[0], byteMethods.get(0)[1], Kind.ENTRY_THIS_BYTE1, "entityEvent"));
        }

        if (maybeHealth && hasInitFIF[0] && setHealthCandidates.size() == 1) {
            int fCount = 0;
            int iCount = 0;
            for (String f : nonStaticFields) {
                if ("F".equals(f)) fCount++;
                else if ("I".equals(f)) iCount++;
            }
            if (fCount == 2 && iCount == 1) {
                hooks.add(new Hook(setHealthCandidates.get(0)[0], setHealthCandidates.get(0)[1], Kind.ENTRY_THIS, "setHealth"));
            }
        }

        if (maybeStats && allFields.size() == 1 && allFields.get(0).contains("Object2IntMap") && statIncCandidates.size() == 1) {
            hooks.add(new Hook(statIncCandidates.get(0)[0], statIncCandidates.get(0)[1], Kind.ENTRY_ARG2_INT3, "statInc"));
        }

        return hooks;
    }

    private static boolean isOneObjVoid(String d) {
        int end = d.indexOf(')');
        return d.startsWith("(L") && d.endsWith(";)V") && d.indexOf(';') == end - 1;
    }

    private static boolean isOneObjBoolVoid(String d) {
        return d.startsWith("(L") && d.endsWith(";Z)V") && d.indexOf(';') == d.length() - 4;
    }

    private static boolean isTwoObjVoid(String d) {
        if (!d.startsWith("(L") || !d.endsWith(";)V")) return false;
        int first = d.indexOf(';');
        if (first < 2 || first + 1 >= d.length() - 3) return false;
        if (d.charAt(first + 1) != 'L') return false;
        int second = d.indexOf(';', first + 2);
        return second == d.length() - 3;
    }

    private static boolean isTwoObjIntVoid(String d) {
        if (!d.startsWith("(L") || !d.endsWith(";I)V")) return false;
        int first = d.indexOf(';');
        if (first < 2 || first + 1 >= d.length() - 4) return false;
        if (d.charAt(first + 1) != 'L') return false;
        int second = d.indexOf(';', first + 2);
        return second == d.length() - 4;
    }

    private static String firstObjType(String d) {
        return d.substring(2, d.indexOf(';'));
    }

    private static String[] twoObjTypes(String d) {
        int first = d.indexOf(';');
        return new String[]{d.substring(2, first), d.substring(first + 2, d.length() - 3)};
    }

    private static byte[] utf8(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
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
