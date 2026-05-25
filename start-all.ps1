# EShop E-Commerce Suite Control Panel - Silent Backend Launch
Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host "  STARTING ESHOP INTEGRATED MULTI-SERVICE SUITE" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host ""

$root = "C:\Users\DHIRU BHAI\Desktop\Eshop\project2"

# 0. Check and Start MongoDB silently if not running
Write-Host "[0/11] Checking MongoDB status on port 27017..." -ForegroundColor Cyan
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

# 1. Vite Frontend - keep ONE visible window so you can see HMR output
Write-Host "[1/11] Starting Vite Frontend on port 5173 (visible window)..." -ForegroundColor Yellow
Start-Process cmd -ArgumentList "/k", "title Vite-Frontend && cd /d `"$root`" && npm run dev"

# 2-11. All backend microservices - start SILENTLY (no extra CMD windows)
$services = @(
    @{ name = "api-gateway";            port = 3000; label = "API-Gateway" },
    @{ name = "auth-service";           port = 3008; label = "Auth-Service" },
    @{ name = "user-service";           port = 3001; label = "User-Service" },
    @{ name = "product-service";        port = 3002; label = "Product-Service" },
    @{ name = "cart-service";           port = 3003; label = "Cart-Service" },
    @{ name = "order-service";          port = 3004; label = "Order-Service" },
    @{ name = "payment-service";        port = 3005; label = "Payment-Service" },
    @{ name = "notification-service";   port = 3006; label = "Notification-Service" },
    @{ name = "inventory-service";      port = 3007; label = "Inventory-Service" },
    @{ name = "recommendation-service"; port = 3009; label = "Recommendation-Service" }
)

$idx = 2
foreach ($svc in $services) {
    Write-Host "[$idx/11] Starting $($svc.label) on port $($svc.port) (hidden)..." -ForegroundColor DarkCyan
    $svcPath = Join-Path $root "ecommerce-microservices\$($svc.name)"
    Start-Process cmd -ArgumentList "/c", "cd /d `"$svcPath`" && npm run dev" -WindowStyle Hidden
    $idx++
}

Write-Host ""
Write-Host "====================================================================" -ForegroundColor Green
Write-Host "  ALL ESHOP SERVICES LAUNCHED!" -ForegroundColor Green
Write-Host "  Frontend   : http://localhost:5173  (one visible Vite window)" -ForegroundColor Green
Write-Host "  API Gateway: http://localhost:3000  (running silently)" -ForegroundColor Green
Write-Host "  Backend services run silently - no extra CMD windows." -ForegroundColor Green
Write-Host "  To stop all: double-click stop-all.bat" -ForegroundColor Green
Write-Host "====================================================================" -ForegroundColor Green
Write-Host ""
Read-Host "Press Enter to close this launcher"
