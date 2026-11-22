# Ouvre un classeur dans un Excel a soi (invisible, macros bloquees), dit s'il a ete repare, liste onglets, tableaux (et leurs lignes masquees), tableaux croises, connexions et presence de VBA ; -Enregistrer : le fait reenregistrer par Excel sous un autre nom.
# Sortie : JSON sur la sortie standard. Code de sortie : 0 classeur sain, 1 repare, 2 illisible ou erreur, 3 delai depasse (l'Excel lance est arrete par son PID).
param([Parameter(Mandatory)][string]$Classeur, [string]$Enregistrer, [int]$Delai = 180)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not (Test-Path -LiteralPath $Classeur)) { [ordered]@{ classeur = $Classeur; erreur = "Classeur introuvable." } | ConvertTo-Json; exit 2 }
$Classeur = (Resolve-Path -LiteralPath $Classeur).Path
if ($Enregistrer) { $Enregistrer = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Enregistrer) }
$fichierPid = [IO.Path]::GetTempFileName()

# Dans un job : une fenetre d'Excel qui bloque l'appel COM n'arrete pas le script, le delai s'applique.
$travail = {
    param([string]$Classeur, [string]$Enregistrer, [string]$FichierPid)
    $ErrorActionPreference = "Stop"
    $constat = [ordered]@{ classeur = $Classeur; repare = $false; refus = $null; journal = @(); onglets = @(); tableaux = @(); tcd = @(); connexions = @(); vba = $false; enregistre = $null; erreur = $null }
    $journaux = @(Get-ChildItem $env:TEMP -Filter "error*.xml" | ForEach-Object FullName)
    try {
        Add-Type -Namespace VerifierExcel -Name Fenetre -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'
        $xl = New-Object -ComObject Excel.Application
        $p = [uint32]0
        [VerifierExcel.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$p) | Out-Null
        Set-Content -LiteralPath $FichierPid $p
        $xl.Visible = $false
        $xl.DisplayAlerts = $false
        $xl.AutomationSecurity = 3
        try { $wb = $xl.Workbooks.Open($Classeur, 0, $true) }
        catch {
            # DisplayAlerts = $false : Excel refuse d'ouvrir un classeur qui demande reparation ; l'ouverture en mode reparation (CorruptLoad = 1) ecrit le journal dans %TEMP%.
            $refus = $_.Exception.Message
            $wb = $xl.Workbooks.Open($Classeur, 0, $true, 5, "", "", $true, 2, ",", $false, $false, 0, $false, $false, 1)
            $constat.repare = $true
            $constat.refus = $refus
        }
        foreach ($j in @(Get-ChildItem $env:TEMP -Filter "error*.xml" | Where-Object { $journaux -notcontains $_.FullName })) {
            $texte = Get-Content -LiteralPath $j.FullName -Raw -Encoding UTF8
            # Un journal ecrit au meme moment par un autre Excel ne nomme pas ce classeur.
            if (-not $texte.Contains([IO.Path]::GetFileName($Classeur))) { continue }
            $constat.journal += @([regex]::Matches($texte, "<(repairedRecord|removedRecord|repairedPart|removedPart)>([^<]*)<") | ForEach-Object { $_.Groups[2].Value })
        }
        if ($constat.journal.Count -or $xl.Caption -match "paration|Repair") { $constat.repare = $true }
        $visibilite = @{ "-1" = "visible"; "0" = "masque"; "2" = "tresMasque" }
        foreach ($ws in $wb.Worksheets) {
            $constat.onglets += [ordered]@{ nom = $ws.Name; visibilite = $visibilite[[string]$ws.Visible] }
            foreach ($lo in $ws.ListObjects) {
                # Lignes de donnees masquees (filtre, masquage) : visibles comptees sur la premiere colonne, SpecialCells leve si aucune ne l est et vise toute la feuille sur une seule cellule.
                $masquees = 0
                if ($lo.ListRows.Count -eq 1) { $masquees = [int][bool]$lo.DataBodyRange.Rows.Item(1).Hidden }
                elseif ($lo.DataBodyRange) { try { $masquees = $lo.ListRows.Count - $lo.DataBodyRange.Columns.Item(1).SpecialCells(12).Count } catch { $masquees = $lo.ListRows.Count } }
                $constat.tableaux += [ordered]@{ onglet = $ws.Name; nom = $lo.Name; plage = $lo.Range.Address($false, $false); masquees = $masquees }
            }
            foreach ($pt in $ws.PivotTables()) { $constat.tcd += [ordered]@{ onglet = $ws.Name; nom = $pt.Name } }
        }
        for ($i = 1; $i -le $wb.Connections.Count; $i++) { $constat.connexions += $wb.Connections.Item($i).Name.Replace([char]0xA0, ' ') }
        $constat.vba = [bool]$wb.HasVBProject
        if ($Enregistrer -and -not $constat.repare) {
            $wb.SaveCopyAs($Enregistrer)
            $constat.enregistre = $Enregistrer
        }
    } catch {
        $constat.erreur = $_.Exception.Message
    } finally {
        if ($wb) { $wb.Close($false); [Runtime.InteropServices.Marshal]::ReleaseComObject($wb) | Out-Null }
        if ($xl) { $xl.Quit(); [Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null }
    }
    $constat | ConvertTo-Json -Depth 4
}

$job = Start-Job -ScriptBlock $travail -ArgumentList $Classeur, $Enregistrer, $fichierPid
try {
    if (-not (Wait-Job $job -Timeout $Delai)) {
        $p = Get-Content -LiteralPath $fichierPid
        if ($p) { Stop-Process -Id ([int]$p) -Force }
        [ordered]@{ classeur = $Classeur; erreur = "Delai de $Delai s depasse ; Excel (PID $p) arrete." } | ConvertTo-Json
        exit 3
    }
    $sortie = (Receive-Job $job) -join "`n"
} finally {
    Remove-Job $job -Force
    Remove-Item -LiteralPath $fichierPid
}
$sortie
$constat = $sortie | ConvertFrom-Json
if ($constat.repare) { exit 1 }
if ($constat.erreur) { exit 2 }
exit 0
