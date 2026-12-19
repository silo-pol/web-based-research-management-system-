# PowerShell script to bulk-rename supervisor → advisor in frontend JS/JSX files

$frontend = "c:\Users\alpha tech\Desktop\research-pms\research-pms\src"

$files = Get-ChildItem -Path $frontend -Recurse -Include "*.js","*.jsx" | Select-Object -ExpandProperty FullName

$replacements = @(
    # Role constant value string
    @{ From = "SUPERVISOR: 'supervisor'"; To = "SUPERVISOR: 'advisor'" },
    @{ From = "'supervisor'"; To = "'advisor'" },
    @{ From = '"supervisor"'; To = '"advisor"' },
    # Route names/paths (do specific ones first to avoid partial replacements)
    @{ From = "dashboardSupervisor"; To = "dashboardAdvisor" },
    @{ From = "supervisorAssignment"; To = "advisorAssignment" },
    @{ From = "dashboard-supervisor"; To = "dashboard-advisor" },
    @{ From = "supervisor-assignment"; To = "advisor-assignment" },
    # Prisma field names used in mappers / bootstrap
    @{ From = "supervisorId"; To = "advisorId" },
    @{ From = "supervisorHistory"; To = "advisorHistory" },
    @{ From = "supervisorMark"; To = "advisorMark" },
    @{ From = "supervisorFeedback"; To = "advisorFeedback" },
    @{ From = "supervisorWeight"; To = "advisorWeight" },
    # Relation names
    @{ From = "supervisedProjects"; To = "advisedProjects" },
    # Display text labels (UI strings)
    @{ From = "'Supervisor'"; To = "'Advisor'" },
    @{ From = '"Supervisor"'; To = '"Advisor"' },
    # JSX text nodes and template literals
    @{ From = ">Supervisor<"; To = ">Advisor<" },
    @{ From = ">Supervisors<"; To = ">Advisors<" },
    @{ From = "Supervisor:"; To = "Advisor:" },
    @{ From = "Supervisor "; To = "Advisor " },
    @{ From = " Supervisor"; To = " Advisor" },
    @{ From = "supervisor "; To = "advisor " },
    @{ From = " supervisor"; To = " advisor" },
    # CamelCase component/function patterns
    @{ From = "SupervisorPages"; To = "AdvisorPages" },
    @{ From = "supervisorPages"; To = "advisorPages" },
    # Role checks
    @{ From = "ROLES.SUPERVISOR"; To = "ROLES.ADVISOR" }
)

$enc = New-Object System.Text.UTF8Encoding($false)

$changed = 0
foreach ($file in $files) {
    $content = [System.IO.File]::ReadAllText($file, $enc)
    $original = $content
    foreach ($r in $replacements) {
        $content = $content.Replace($r.From, $r.To)
    }
    if ($content -ne $original) {
        [System.IO.File]::WriteAllText($file, $content, $enc)
        $changed++
        Write-Host "Updated: $(Split-Path $file -Leaf)"
    }
}
Write-Host ""
Write-Host "Done. $changed file(s) updated."
