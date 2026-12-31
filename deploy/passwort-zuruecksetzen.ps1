# Sets a new password for an account when nobody in the app can hand out a code.
# Run it on the computer that runs the app. The password is typed in here and only sent to this computer.
param(
  [string]$Container = "mieteinander-app-1",
  [string]$Url = "http://127.0.0.1:8091"
)
$ErrorActionPreference = "Stop"

function Read-Secret([string]$Prompt) {
  $secure = Read-Host $Prompt -AsSecureString
  (New-Object System.Net.NetworkCredential("", $secure)).Password
}

function Send-Json([string]$Method, [string]$Path, $Body, [string]$Token) {
  $headers = @{}
  if ($Token) { $headers["Authorization"] = $Token }
  $bytes = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json))
  Invoke-RestMethod -Method $Method -Uri "$Url$Path" -Headers $headers -ContentType "application/json; charset=utf-8" -Body $bytes
}

# A short-lived administrator does the work and is removed at the end
$helper = "reset-$([guid]::NewGuid().ToString('N'))@example.com"
$helperPassword = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$created = $false
try {
  docker exec $Container pocketbase superuser upsert $helper $helperPassword --dir=/data | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Die App läuft nicht. Bitte Docker Desktop starten und es noch einmal versuchen." }
  $created = $true
  $token = (Send-Json POST "/api/collections/_superusers/auth-with-password" @{ identity = $helper; password = $helperPassword }).token
  $users = @((Invoke-RestMethod -Uri "$Url/api/collections/users/records?perPage=100&sort=name" -Headers @{ Authorization = $token }).items)
  if ($users.Count -eq 0) { throw "Es gibt noch kein Konto." }

  $user = $users[0]
  if ($users.Count -gt 1) {
    for ($i = 0; $i -lt $users.Count; $i++) { Write-Host "$($i + 1): $($users[$i].name) ($($users[$i].email))" }
    $number = 0
    while ($number -lt 1 -or $number -gt $users.Count) {
      $number = (Read-Host "Nummer des Kontos") -as [int]
    }
    $user = $users[$number - 1]
  }
  Write-Host "Neues Passwort für $($user.name) ($($user.email))"
  Write-Host "Beim Tippen erscheinen nur Sternchen oder gar nichts."

  while ($true) {
    $password = Read-Secret "Neues Passwort (mindestens 10 Zeichen)"
    if ($password.Length -lt 10) { Write-Host "Das ist zu kurz."; continue }
    if ($password -cne (Read-Secret "Noch einmal dasselbe")) { Write-Host "Die beiden Eingaben sind verschieden."; continue }
    break
  }
  Send-Json PATCH "/api/collections/users/records/$($user.id)" @{ password = $password; passwordConfirm = $password } $token | Out-Null
  # Proves that signing in really works now
  Send-Json POST "/api/collections/users/auth-with-password" @{ identity = $user.email; password = $password } | Out-Null
  Write-Host ""
  Write-Host "Geschafft. Melde dich in der App mit $($user.email) und dem neuen Passwort an." -ForegroundColor Green
}
catch {
  Write-Host "Das hat nicht geklappt: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
finally {
  if ($created) {
    # The last administrator cannot be deleted. It stays with a random password that nobody has seen.
    docker exec $Container pocketbase superuser delete $helper --dir=/data | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host "Der Hilfszugang $helper bleibt bestehen, sein zufälliges Passwort kennt niemand." }
  }
}
