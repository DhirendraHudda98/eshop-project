@echo off
setlocal enabledelayedexpansion
title EShop E-Commerce Suite Control Panel
color 0A
echo ====================================================================
echo   STARTING ESHOP INTEGRATED MULTI-SERVICE SUITE
echo ====================================================================
echo.

set "ROOT=C:\Users\DHIRU BHAI\Desktop\Eshop\project2"
set "DB_PATH=%ROOT%\mongodb_data"

:: Check & Start MongoDB silently if not running
netstat -ano | findstr 27017 >nul
if !errorlevel! equ 0 (
    echo [0/11] MongoDB is already active on port 27017.
) else (
    echo [0/11] MongoDB is stopped. Launching silently...
    if not exist "!DB_PATH!" mkdir "!DB_PATH!"

    set "MONGOD_EXE=mongod"
    if exist "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe" set "MONGOD_EXE=C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe"
    if exist "C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe" set "MONGOD_EXE=C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe"
    if exist "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe" set "MONGOD_EXE=C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe"
    if exist "C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe" set "MONGOD_EXE=C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe"
    if exist "C:\Program Files\MongoDB\Server\5.0\bin\mongod.exe" set "MONGOD_EXE=C:\Program Files\MongoDB\Server\5.0\bin\mongod.exe"

    :: Start MongoDB silently (no visible CMD window)
    powershell -WindowStyle Hidden -Command "Start-Process -FilePath '\"!MONGOD_EXE!\"' -ArgumentList '--dbpath \"!DB_PATH!\" --port 27017' -WindowStyle Hidden"
    echo Waiting 3 seconds for MongoDB initialization...
    timeout /t 3 /nobreak >nul
)
echo.

:: [1] Vite Frontend — ONE visible window so you can see HMR and dev output
echo [1/11] Starting Vite Frontend on port 5173 (visible)...
start "Vite-Frontend" cmd /k "cd /d !ROOT! && npm run dev"

:: [2-11] All backend microservices — SILENT (no extra CMD pop-ups)
echo [2/11] Starting API Gateway on port 3000 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\api-gateway\" && npm run dev' -WindowStyle Hidden"

echo [3/11] Starting Auth Service on port 3008 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\auth-service\" && npm run dev' -WindowStyle Hidden"

echo [4/11] Starting User Service on port 3001 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\user-service\" && npm run dev' -WindowStyle Hidden"

echo [5/11] Starting Product Service on port 3002 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\product-service\" && npm run dev' -WindowStyle Hidden"

echo [6/11] Starting Cart Service on port 3003 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\cart-service\" && npm run dev' -WindowStyle Hidden"

echo [7/11] Starting Order Service on port 3004 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\order-service\" && npm run dev' -WindowStyle Hidden"

echo [8/11] Starting Payment Service on port 3005 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\payment-service\" && npm run dev' -WindowStyle Hidden"

echo [9/11] Starting Notification Service on port 3006 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\notification-service\" && npm run dev' -WindowStyle Hidden"

echo [10/11] Starting Inventory Service on port 3007 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\inventory-service\" && npm run dev' -WindowStyle Hidden"

echo [11/11] Starting Recommendation Service on port 3009 (silent)...
powershell -WindowStyle Hidden -Command "Start-Process cmd -ArgumentList '/c cd /d \"!ROOT!\ecommerce-microservices\recommendation-service\" && npm run dev' -WindowStyle Hidden"

echo.
echo ====================================================================
echo   ALL ESHOP SERVICES LAUNCHED SUCCESSFULLY!
echo   Frontend   : http://localhost:5173  (one visible Vite window)
echo   API Gateway: http://localhost:3000  (running silently)
echo   All backend services run silently in the background.
echo   To stop all services, double-click: stop-all.bat
echo ====================================================================
echo.
pause
