# Retouche l'onglet Revue d'un classeur comme le ferait un utilisateur dans Excel (essai de la reprise par l'outil) : statuts « A justifier » passes a « Justifie », un commentaire remplace, tri par Pivot ; Excel a soi, invisible, macros bloquees, arrete par son PID s'il reste.
# Sortie : JSON (lignes passees a « Justifie », commentaire remplace, tri pose). Code 0, ou 2 sur erreur (message brut dans le JSON).
#   .\essais\retoucher-revue.ps1 -Classeur <copie.xlsx> [-Justifier] [-Commentaire "texte"] [-Trier]
param([Parameter(Mandatory)][string]$Classeur, [switch]$Justifier, [string]$Commentaire = "", [switch]$Trier)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$constat = [ordered]@{ classeur = $Classeur; justifies = 0; commentaire = $null; trie = $false; erreur = $null }
$pidExcel = 0
Add-Type -Namespace RetoucherRevue -Name Fenetre -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'
$xl = $null
try {
    $xl = New-Object -ComObject Excel.Application
    $p = [uint32]0
    [RetoucherRevue.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$p) | Out-Null
    $pidExcel = $p
    $xl.Visible = $false
    $xl.DisplayAlerts = $false
    $xl.AutomationSecurity = 3
    $wb = $xl.Workbooks.Open((Resolve-Path -LiteralPath $Classeur).Path)
    $table = $null
    foreach ($ws in $wb.Worksheets) { foreach ($t in $ws.ListObjects) { if ($t.Name -like "T_Revue*") { $table = $t } } }
    if (-not $table) { throw "Aucun tableau T_Revue dans $Classeur" }
    $statuts = $table.ListColumns.Item("Statut").DataBodyRange
    $commentaires = $table.ListColumns.Item("Commentaire").DataBodyRange
    if ($Justifier) {
        foreach ($cellule in $statuts.Cells) { if ($cellule.Value2 -eq "À justifier") { $cellule.Value2 = "Justifié"; $constat.justifies++ } }
    }
    if ($Commentaire) {
        foreach ($cellule in $commentaires.Cells) {
            if ([string]$cellule.Value2) { $constat.commentaire = [ordered]@{ avant = [string]$cellule.Value2; apres = $Commentaire }; $cellule.Value2 = $Commentaire; break }
        }
    }
    if ($Trier) {
        $table.Sort.SortFields.Clear()
        $table.Sort.SortFields.Add($table.ListColumns.Item("Pivot").DataBodyRange) | Out-Null
        $table.Sort.Apply()
        $constat.trie = $true
    }
    $wb.Save()
    $wb.Close($false)
} catch {
    $constat.erreur = $_.Exception.Message
} finally {
    if ($xl) {
        $xl.Quit()
        [Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
    # Un Excel reste ouvert : arret par le PID releve au lancement, jamais par le nom du processus.
    if ($pidExcel -and (Get-Process -Id $pidExcel -ErrorAction SilentlyContinue)) { Stop-Process -Id $pidExcel -Force }
}
$constat | ConvertTo-Json -Depth 3
if ($constat.erreur) { exit 2 }
