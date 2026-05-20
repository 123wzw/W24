$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8083/")
$listener.Start()

Write-Host "Server started at http://localhost:8083" -ForegroundColor Green
Write-Host "Press Ctrl+C to stop" -ForegroundColor Yellow
Write-Host ""

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $url = $request.Url.LocalPath
        if ($url -eq "/") {
            $url = "/index.html"
        }

        $filePath = Join-Path $PSScriptRoot $url.TrimStart("/")
        
        if (Test-Path $filePath) {
            $content = [System.IO.File]::ReadAllBytes($filePath)
            $extension = [System.IO.Path]::GetExtension($filePath)
            
            switch ($extension) {
                ".html" { $response.ContentType = "text/html; charset=utf-8" }
                ".css"  { $response.ContentType = "text/css; charset=utf-8" }
                ".js"   { $response.ContentType = "application/javascript; charset=utf-8" }
                ".json" { $response.ContentType = "application/json; charset=utf-8" }
                ".wasm" { $response.ContentType = "application/wasm" }
                ".fasta" { $response.ContentType = "text/plain; charset=utf-8" }
                ".fa"   { $response.ContentType = "text/plain; charset=utf-8" }
                ".txt"  { $response.ContentType = "text/plain; charset=utf-8" }
                default { $response.ContentType = "application/octet-stream" }
            }
            
            $response.ContentLength64 = $content.Length
            $response.OutputStream.Write($content, 0, $content.Length)
            Write-Host "200 $url" -ForegroundColor Green
        }
        else {
            $response.StatusCode = 404
            $buffer = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            Write-Host "404 $url" -ForegroundColor Red
        }
        
        $response.OutputStream.Close()
        $response.Close()
    }
}
finally {
    $listener.Stop()
    $listener.Dispose()
    Write-Host "`nServer stopped" -ForegroundColor Yellow
}
