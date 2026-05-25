# EShop E-Commerce Suite Control Panel - Consolidated Local Launcher
Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host "  STARTING ESHOP CONSOLIDATED MULTI-SERVICE SUITE" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host ""

$root = "C:\Users\DHIRU BHAI\Desktop\Eshop\project2"

# 0. Check and Start MongoDB silently if not running
Write-Host "[0/6] Checking MongoDB status on port 27017..." -ForegroundColor Cyan
$portActive = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $connection = $tcp.BeginConnect("localhost", 27017, $null, $null)
    $success = $connection.AsyncWaitHandle.WaitOne(1000, $true)
    if ($success) {
        $tcp.EndConnect($connection)
        $portActive = $true
    }
    $tcp.Close()
} catch {
    $portActive = $false
}

if ($portActive) {
    Write-Host ">> MongoDB is already active on port 27017." -ForegroundColor Green
} else {
    Write-Host ">> MongoDB is stopped. Launching mongod silently..." -ForegroundColor Yellow
    $dbPath = Join-Path $root "mongodb_data"
    if (-not (Test-Path $dbPath)) {
        New-Item -ItemType Directory -Force -Path $dbPath | Out-Null
    }

    $mongodPath = "mongod"
    $commonPaths = @(
        "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\5.0\bin\mongod.exe"
    )
    foreach ($p in $commonPaths) {
        if (Test-Path $p) { $mongodPath = $p; break }
    }

    Start-Process -FilePath $mongodPath -ArgumentList "--dbpath `"$dbPath`" --port 27017" -WindowStyle Hidden
    Write-Host ">> Waiting 3 seconds for MongoDB initialization..." -ForegroundColor Yellow
    Start-Sleep -Seconds 3
}

Write-Host ""

# Install consolidated root dependencies
Write-Host ">> Installing/checking consolidated microservice dependencies..." -ForegroundColor Yellow
$microservicesPath = Join-Path $root "ecommerce-microservices"
Start-Process cmd -ArgumentList "/c", "cd /d `"$microservicesPath`" && npm install" -Wait -WindowStyle Hidden
Write-Host ">> Dependencies checked successfully." -ForegroundColor Green

Write-Host ""

# 1. Vite Frontend - keep ONE visible window so you can see HMR output
Write-Host "[1/6] Starting Vite Frontend on port 5173 (visible window)..." -ForegroundColor Yellow
Start-Process cmd -ArgumentList "/k", "title Vite-Frontend && cd /d `"$root`" && npm run dev"

# 2-6. Consolidated microservices - start SILENTLY (no extra CMD windows)
$services = @(
    @{ name = "api-gateway";            script = "api-gateway/server.js";                           port = 3000; label = "API-Gateway" },
    @{ name = "auth-user-service";       script = "merged-services/auth-user-service/server.js";       port = 3001; label = "Auth-User-Service" },
    @{ name = "product-cart-service";    script = "merged-services/product-cart-service/server.js";    port = 3002; label = "Product-Cart-Service" },
    @{ name = "order-payment-service";   script = "merged-services/order-payment-service/server.js";   port = 3004; label = "Order-Payment-Service" },
    @{ name = "notification-service";   script = "notification-service/server.js";                   port = 3006; label = "Notification-Service" }
)

$idx = 2
foreach ($svc in $services) {
    Write-Host "[$idx/6] Starting $($svc.label) on port $($svc.port) (hidden)..." -ForegroundColor DarkCyan
    Start-Process cmd -ArgumentList "/c", "cd /d `"$microservicesPath`" && node $($svc.script)" -WindowStyle Hidden
    $idx++
}

Write-Host ""
Write-Host "====================================================================" -ForegroundColor Green
Write-Host "  ALL CONSOLIDATED SERVICES LAUNCHED!" -ForegroundColor Green
Write-Host "  Frontend   : http://localhost:5173  (one visible Vite window)" -ForegroundColor Green
Write-Host "  API Gateway: http://localhost:3000  (running silently)" -ForegroundColor Green
Write-Host "  Services run consolidated under 4 unified Node.js engines." -ForegroundColor Green
Write-Host "  To stop all: double-click stop-all.bat" -ForegroundColor Green
Write-Host "====================================================================" -ForegroundColor Green
Write-Host ""
Read-Host "Press Enter to close this launcher"
