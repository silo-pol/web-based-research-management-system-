# PowerShell script to bulk-rename supervisor → advisor in backend JS files
# Uses UTF-8 encoding to avoid mangling non-ASCII characters

$backend = "c:\Users\alpha tech\Desktop\research-pms\backend"

# All JS files in src/ plus seed.js
$files = Get-ChildItem -Path "$backend\src" -Recurse -Include "*.js" | Select-Object -ExpandProperty FullName
$files += "$backend\prisma\seed.js"

$replacements = @(
    # Role string values
    @{ From = "'supervisor'"; To = "'advisor'" },
    # Prisma field names
    @{ From = "supervisorId"; To = "advisorId" },
    @{ From = "supervisorHistory"; To = "advisorHistory" },
    @{ From = "supervisorMark"; To = "advisorMark" },
    @{ From = "supervisorFeedback"; To = "advisorFeedback" },
    @{ From = "supervisorWeight"; To = "advisorWeight" },
    # Relation names
    @{ From = "supervisedProjects"; To = "advisedProjects" },
    @{ From = "ProjectSupervisor"; To = "ProjectAdvisor" },
    # Display labels (quoted strings used in JS/JSON)
    @{ From = '"supervisor"'; To = '"advisor"' },
    @{ From = '"Supervisor"'; To = '"Advisor"' },
    @{ From = "'Supervisor'"; To = "'Advisor'" }
)

$enc = New-Object System.Text.UTF8Encoding($false)

$changed = 0
foreach ($file in $files) {
    if (-not (Test-Path $file)) { continue }
    $content = [System.IO.File]::ReadAllText($file, $enc)
    $original = $content
    foreach ($r in $replacements) {
        $content = $content.Replace($r.From, $r.To)
    }
    if ($content -ne $original) {
        [System.IO.File]::WriteAllText($file, $content, $enc)
        $changed++
        Write-Host "Updated: $file"
    }
}
Write-Host ""
Write-Host "Done. $changed file(s) updated."
