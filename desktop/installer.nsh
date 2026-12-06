; Instala no D: por padrão (regra do projeto: nada do sistema no C:).
; As atualizações automáticas reaproveitam a pasta escolhida na primeira instalação.
!macro preInit
  SetRegView 64
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCmp $0 "" 0 +3
  IfFileExists "D:\*.*" 0 +2
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "D:\Projetos Arthur\Apps\Achadinhos 2R"
  SetRegView 32
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCmp $0 "" 0 +3
  IfFileExists "D:\*.*" 0 +2
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "D:\Projetos Arthur\Apps\Achadinhos 2R"
!macroend
