# Starts MySQL 8.4 (:3306), Laravel API (:8000), and React Vite (:5173) if not already running,
# then checks all three local endpoints.
$ErrorActionPreference = 'Stop'

function Test-LocalPort {
    param([int]$Port)
    foreach ($targetHost in @('127.0.0.1', '::1')) {
        $client = New-Object System.Net.Sockets.TcpClient(
            $(if ($targetHost -eq '::1') { [System.Net.Sockets.AddressFamily]::InterNetworkV6 } else { [System.Net.Sockets.AddressFamily]::InterNetwork })
        )
        try {
            $client.Connect($targetHost, $Port)
            $client.Close()
            return $true
        } catch {
            $client.Dispose()
        }
    }
    return $false
}

function Wait-LocalPort {
    param([int]$Port, [int]$TimeoutSeconds = 20)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-LocalPort -Port $Port) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

$mysqlExe = 'C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysqld.exe'
$mysqlIni = 'C:\laragon\bin\mysql\mysql-8.4.3-winx64\my.ini'

if (-not (Test-LocalPort -Port 3306)) {
    Write-Host 'Starting MySQL 8.4 on port 3306...'
    Start-Process -FilePath $mysqlExe -ArgumentList "--defaults-file=`"$mysqlIni`" --console"
    if (-not (Wait-LocalPort -Port 3306 -TimeoutSeconds 25)) {
        Write-Warning 'MySQL did not open port 3306 within 25s. Ensure Laragon is exited from the tray and check the MySQL window.'
    }
} else {
    Write-Host 'MySQL (3306) is already running.'
}

if (-not (Test-LocalPort -Port 8000)) {
    Write-Host 'Starting Laravel API on http://127.0.0.1:8000...'
    Start-Process powershell -ArgumentList '-NoExit', '-Command', 'Set-Location c:\TaskManager\backend\task-manager-api; php artisan config:clear; php artisan serve --port=8000'
    [void](Wait-LocalPort -Port 8000 -TimeoutSeconds 15)
} else {
    Write-Host 'Laravel API (8000) is already running.'
}

if (-not (Test-LocalPort -Port 5173)) {
    Write-Host 'Starting React Frontend on http://localhost:5173...'
    Start-Process powershell -ArgumentList '-NoExit', '-Command', 'Set-Location c:\TaskManager\frontend; npm run dev'
    [void](Wait-LocalPort -Port 5173 -TimeoutSeconds 15)
} else {
    Write-Host 'React Frontend (5173) is already running.'
}

Write-Host "`n=== Local Health Check ==="
Write-Host ("MySQL (3306):      " + ($(if (Test-LocalPort -Port 3306) { '[OK] LISTENING' } else { '[FAIL] CLOSED' })))

try {
    $api = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 5
    Write-Host "Laravel API (8000): [OK] $($api.status) ($($api.service))"
} catch {
    Write-Host "Laravel API (8000): [FAIL] $($_.Exception.Message)"
}

try {
    $ui = Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 5
    $proxyApi = Invoke-RestMethod -Uri 'http://localhost:5173/api/health' -TimeoutSec 5
    Write-Host "React UI (5173):   [OK] HTTP $($ui.StatusCode) | Proxy -> $($proxyApi.status)"
} catch {
    Write-Host "React UI (5173):   [FAIL] $($_.Exception.Message)"
}

Write-Host "`nOpen http://localhost:5173 in your browser."
