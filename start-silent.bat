@echo off
title EShop Silent Launcher
color 0B
echo ====================================================================
echo   LAUNCHING ALL ESHOP SERVICES SILENTLY IN THE BACKGROUND
echo ====================================================================
echo.

set "ROOT=C:\Users\DHIRU BHAI\Desktop\Eshop\project2"

echo [1/11] Starting Vite Frontend...
powershell -Command "Start-Process cmd -ArgumentList '/c npm run dev' -WorkingDirectory '%ROOT%' -WindowStyle Hidden"

echo [2/11] Starting API Gateway...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\api-gateway' -WindowStyle Hidden"

echo [3/11] Starting Auth Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\auth-service' -WindowStyle Hidden"

echo [4/11] Starting User Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\user-service' -WindowStyle Hidden"

echo [5/11] Starting Product Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\product-service' -WindowStyle Hidden"

echo [6/11] Starting Cart Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\cart-service' -WindowStyle Hidden"

echo [7/11] Starting Order Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\order-service' -WindowStyle Hidden"

echo [8/11] Starting Payment Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\payment-service' -WindowStyle Hidden"

echo [9/11] Starting Notification Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\notification-service' -WindowStyle Hidden"

echo [10/11] Starting Inventory Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\inventory-service' -WindowStyle Hidden"

echo [11/11] Starting Recommendation Service...
powershell -Command "Start-Process node -ArgumentList 'server.js' -WorkingDirectory '%ROOT%\ecommerce-microservices\recommendation-service' -WindowStyle Hidden"

echo.
echo ====================================================================
echo   ALL SERVICES LAUNCHED SUCCESSFULLY IN THE BACKGROUND!
echo   No terminal windows will remain open.
echo   To stop all services, double-click: stop-all.bat
echo ====================================================================
echo.
