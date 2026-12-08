@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang khoi dong may chu LAN... (can cai Node.js)
node server.js --quota 5 --difficulty hard --rounds 30
pause
