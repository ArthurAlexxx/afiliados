#!/usr/bin/env bash
# Instala o app Achadinhos 2R numa VPS Ubuntu (rodar como root, uma vez):
#   curl -fsSL https://raw.githubusercontent.com/ArthurAlexxx/afiliados/main/desktop/linux/instalar.sh | bash
# - área de trabalho leve (XFCE) + acesso pela Área de Trabalho Remota do Windows (xrdp, porta 3389)
# - usuário "robo" para entrar pelo acesso remoto (a senha você cria no fim)
# - app Achadinhos 2R (AppImage) abrindo sozinho quando o usuário entra; ele se atualiza sozinho
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
USUARIO=robo

echo ">> Atualizando o sistema e instalando a área de trabalho (leva uns 5 a 10 minutos)"
apt-get update -y
apt-get install -y xfce4 xfce4-goodies xrdp dbus-x11 curl ca-certificates libfuse2t64 2>/dev/null || apt-get install -y xfce4 xfce4-goodies xrdp dbus-x11 curl ca-certificates libfuse2
apt-get install -y fonts-noto fonts-noto-color-emoji language-pack-pt || true
timedatectl set-timezone America/Sao_Paulo || true

echo ">> Acesso remoto (xrdp) com XFCE"
adduser xrdp ssl-cert || true
systemctl enable --now xrdp
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 3389/tcp; fi

echo ">> Usuário $USUARIO"
id "$USUARIO" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$USUARIO"
H=/home/$USUARIO
echo "xfce4-session" > "$H/.xsession"
# não desligar a tela nem bloquear: o robô precisa da sessão aberta
mkdir -p "$H/.config/autostart" "$H/Apps"

echo ">> Baixando o app (última versão Linux do GitHub)"
URL=$(curl -fsSL https://api.github.com/repos/ArthurAlexxx/afiliados/releases/latest | grep -o '"browser_download_url": *"[^"]*\.AppImage"' | head -1 | cut -d'"' -f4)
[ -n "$URL" ] || { echo "Não achei a versão Linux do app na release mais nova"; exit 1; }
curl -fL "$URL" -o "$H/Apps/Achadinhos-2R.AppImage"
chmod +x "$H/Apps/Achadinhos-2R.AppImage"

cat > "$H/.config/autostart/achadinhos-2r.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Achadinhos 2R
Exec=$H/Apps/Achadinhos-2R.AppImage --no-sandbox
X-GNOME-Autostart-enabled=true
DESK
mkdir -p "$H/Desktop"
cp "$H/.config/autostart/achadinhos-2r.desktop" "$H/Desktop/"
chmod +x "$H/Desktop/achadinhos-2r.desktop"
chown -R "$USUARIO:$USUARIO" "$H"

echo
echo ">> Pronto. Agora crie a senha do usuário $USUARIO (é com ela que você entra pela Área de Trabalho Remota):"
passwd "$USUARIO" </dev/tty
echo
echo "No Windows: abra 'Conexão de Área de Trabalho Remota', digite o IP desta VPS e entre com o usuário $USUARIO."
