; Обновление портативной версии на месте.
; Лаунчер запускает этот установщик из <папка>\data\updates. Обычная установка положила бы вторую, пустую копию
; в %LOCALAPPDATA%\RxLauncher: вход, настройки и сборки остались бы рядом со старым exe, а игроку казалось бы, что всё пропало.
; Проверка стоит до первой страницы: дальше установщик уже трогает реестр, ярлыки и обычную копию лаунчера.
!include LogicLib.nsh
!include FileFunc.nsh

!define RX_HOOKS_DIR "${__FILEDIR__}"
!ifndef RX_PORTABLE_EXE
  !define RX_PORTABLE_EXE "${RX_HOOKS_DIR}\..\target\release\RxLauncher.exe"
!endif
!ifndef RX_PORTABLE_RESOURCES
  !define RX_PORTABLE_RESOURCES "${RX_HOOKS_DIR}\..\resources"
!endif

!define MUI_CUSTOMFUNCTION_GUIINIT RxUpdatePortable

Function RxUpdatePortable
  ${GetFileName} "$EXEDIR" $R0
  ${GetParent} "$EXEDIR" $R1
  ${GetFileName} "$R1" $R2
  ${GetParent} "$R1" $R3 ; папка портативного лаунчера
  ${If} $R0 != "updates"
  ${OrIf} $R2 != "data"
  ${OrIfNot} ${FileExists} "$R3\RxLauncher.exe"
    Return
  ${EndIf}
  ${IfNot} ${FileExists} "$R3\portable.txt"
  ${AndIfNot} ${FileExists} "$R3\rxlauncher.portable"
    Return
  ${EndIf}

  ; Старый лаунчер закрывается в ту же секунду, когда запускает установщик: ждём, пока он отпустит файл
  StrCpy $R4 0
  rx_wait:
    ClearErrors
    FileOpen $R5 "$R3\RxLauncher.exe" a
    ${If} ${Errors}
      ${If} $R4 < 80
        IntOp $R4 $R4 + 1
        Sleep 250
        Goto rx_wait
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Закройте RxLauncher и нажмите «Повторить».$\r$\n$\r$\nClose RxLauncher and press Retry.$\r$\n$\r$\n$R3" IDRETRY rx_again
      SetErrorLevel 1
      Quit
      rx_again:
      StrCpy $R4 0
      Goto rx_wait
    ${EndIf}
  FileClose $R5

  SetOverwrite on
  SetOutPath "$R3\resources"
  File /r "${RX_PORTABLE_RESOURCES}\*.*"
  SetOutPath "$R3"
  ; Новый exe встаёт на место целиком: обрыв посреди записи не оставит игрока без лаунчера
  Delete "$R3\RxLauncher.exe.old"
  ClearErrors
  File "/oname=RxLauncher.exe.new" "${RX_PORTABLE_EXE}"
  ${IfNot} ${Errors}
    Rename "$R3\RxLauncher.exe" "$R3\RxLauncher.exe.old"
    Rename "$R3\RxLauncher.exe.new" "$R3\RxLauncher.exe"
    ${IfNot} ${FileExists} "$R3\RxLauncher.exe"
      Rename "$R3\RxLauncher.exe.old" "$R3\RxLauncher.exe"
    ${EndIf}
  ${EndIf}
  Delete "$R3\RxLauncher.exe.old"
  Delete "$R3\RxLauncher.exe.new"

  Exec '"$R3\RxLauncher.exe"'
  SetErrorLevel 0
  Quit
FunctionEnd
