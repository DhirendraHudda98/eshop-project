@echo off
title EShop Service Terminator
color 0C
echo ====================================================================
echo   STOPPING ALL ESHOP BACKGROUND SERVICES
echo ====================================================================
echo.

taskkill /f /im node.exe >nul 2>&1
echo [x] Stopped all Node.js background services (Vite, Gateway, Microservices).

taskkill /f /im mongod.exe >nul 2>&1
echo [x] Stopped MongoDB local instance.

echo.
echo ====================================================================
echo   ALL ESHOP SERVICES STOPPED SUCCESSFULLY!
echo ====================================================================
echo.
pause
