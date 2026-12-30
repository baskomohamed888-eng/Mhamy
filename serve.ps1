param(
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Root) { $Root = (Get-Location).Path }
$RootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar

$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.webp' = 'image/webp'
    '.ico'  = 'image/x-icon'
    '.txt'  = 'text/plain; charset=utf-8'
    '.md'   = 'text/markdown; charset=utf-8'
    '.webmanifest' = 'application/manifest+json; charset=utf-8'
}

$Listener = $null
$SelectedPort = $null

for ($p = $Port; $p -le ($Port + 10); $p++) {
    $candidate = New-Object System.Net.HttpListener
    $prefix = "http://localhost:$p/"
    $candidate.Prefixes.Add($prefix)
    try {
        $candidate.Start()
        $Listener = $candidate
        $SelectedPort = $p
        break
    } catch {
        try { $candidate.Close() } catch {}
    }
}

if (-not $Listener) {
    Write-Error "Could not bind any port in range $Port..$($Port + 10)."
    exit 1
}

Write-Output "Serving $RootFull at http://localhost:$SelectedPort/ (Press Ctrl+C to stop)"

try {
    while ($Listener.IsListening) {
        $context = $Listener.GetContext()
        $req = $context.Request
        $res = $context.Response
        try {
            $rawPath = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)
            if ($rawPath -eq '/' -or $rawPath -eq '') {
                $rawPath = '/index.html'
            }
            $rel = $rawPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)

            if ($rel.Contains('..') -or [System.IO.Path]::IsPathRooted($rel)) {
                $res.StatusCode = 403
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('Forbidden')
                $res.ContentType = 'text/plain; charset=utf-8'
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
                continue
            }

            $filePath = [System.IO.Path]::GetFullPath((Join-Path $RootFull $rel))
            if (-not $filePath.StartsWith($RootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
                $res.StatusCode = 403
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('Forbidden')
                $res.ContentType = 'text/plain; charset=utf-8'
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
                continue
            }

            if ((Test-Path -LiteralPath $filePath -PathType Leaf)) {
                $ext = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
                $ct = $MimeTypes[$ext]
                if (-not $ct) { $ct = 'application/octet-stream' }
                $res.StatusCode = 200
                $res.ContentType = $ct
                $res.Headers.Add('Cache-Control', 'no-cache')
                $fileBytes = [System.IO.File]::ReadAllBytes($filePath)
                $res.ContentLength64 = $fileBytes.Length
                if ($req.HttpMethod -ne 'HEAD') {
                    $res.OutputStream.Write($fileBytes, 0, $fileBytes.Length)
                }
            } else {
                $res.StatusCode = 404
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('Not Found')
                $res.ContentType = 'text/plain; charset=utf-8'
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
            }
        } catch {
            try {
                $res.StatusCode = 500
                $bytes = [System.Text.Encoding]::UTF8.GetBytes("Internal Server Error")
                $res.ContentType = 'text/plain; charset=utf-8'
                $res.OutputStream.Write($bytes, 0, $bytes.Length)
            } catch {}
        } finally {
            try { $res.OutputStream.Close() } catch {}
        }
    }
} finally {
    if ($Listener -and $Listener.IsListening) { $Listener.Stop() }
    if ($Listener) { $Listener.Close() }
}
