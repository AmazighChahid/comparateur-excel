# Monte le jeu d'essai du comparateur : modele de jeu-essai.donnees.mjs, classeurs construits et enregistres par Excel (COM) hors OneDrive, copies dans Exemple\, controle par jeu-essai.controle.mjs.
#   .\jeu-essai.ps1                    suivi (livre d'abord), volume, complet, puis controle
#   .\jeu-essai.ps1 -Parties suivi     une partie seulement
param([string[]]$Parties = @("suivi", "volume", "complet"))
$ErrorActionPreference = "Stop"
$projet = Split-Path $PSScriptRoot -Parent
$exemple = "$projet\essais\jeu-essai"
$atelier = "$env:LOCALAPPDATA\Temp\cmpxl-l4"
$travail = "$atelier\jeu"
$node = "$env:LOCALAPPDATA\Programs\nodejs\node.exe"

& $node "$PSScriptRoot\jeu-essai.donnees.mjs" $travail
if ($LASTEXITCODE) { throw "jeu-essai.donnees.mjs : code $LASTEXITCODE" }
Add-Type -AssemblyName System.Web.Extensions
$lecteur = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$lecteur.MaxJsonLength = [int]::MaxValue
$plan = $lecteur.DeserializeObject([IO.File]::ReadAllText("$travail\plan.json", [Text.Encoding]::UTF8))

# Le lien COM de PowerShell passe la culture du poste : NumberFormat ecrit directement serait lu en francais ("General" refuse). InvokeMember en en-US le garde en anglais.
$anglais = [Globalization.CultureInfo]::GetCultureInfo("en-US")
function Poser-Format($plage, [string]$format) { [void][System.__ComObject].InvokeMember("NumberFormat", [Reflection.BindingFlags]::SetProperty, $null, $plage, @($format), $anglais) }

# Proprietes du document (societe, responsable, auteur) : sans type pour le lien COM, elles passent aussi par InvokeMember.
function Poser-Propriete($wb, [string]$nom, [string]$valeur) {
    $proprietes = [System.__ComObject].InvokeMember("BuiltinDocumentProperties", [Reflection.BindingFlags]::GetProperty, $null, $wb, $null, $anglais)
    $propriete = [System.__ComObject].InvokeMember("Item", [Reflection.BindingFlags]::GetProperty, $null, $proprietes, @($nom), $anglais)
    [void][System.__ComObject].InvokeMember("Value", [Reflection.BindingFlags]::SetProperty, $null, $propriete, @($valeur), $anglais)
}

function Poser-Proprietes($wb) { Poser-Propriete $wb "Company" ""; Poser-Propriete $wb "Manager" ""; Poser-Propriete $wb "Author" "Jonathan Benabdallah" }

function Couleur([string]$hex) { return [Convert]::ToInt32($hex.Substring(1, 2), 16) + 256 * [Convert]::ToInt32($hex.Substring(3, 2), 16) + 65536 * [Convert]::ToInt32($hex.Substring(5, 2), 16) }

function Livrer([string]$source, [string]$cible, $date) {
    New-Item -ItemType Directory -Force (Split-Path $cible -Parent) | Out-Null
    Copy-Item -LiteralPath $source -Destination $cible -Force
    if ($date) { (Get-Item -LiteralPath $cible).LastWriteTime = [datetime]::Parse($date) }
    Write-Output "Livre : $cible"
}

function Appliquer-Format($plage, $f) {
    if ($f.ContainsKey("fond")) { $plage.Interior.Color = Couleur $f["fond"] }
    if ($f.ContainsKey("theme")) { $plage.Interior.ThemeColor = [int]$f["theme"][0]; $plage.Interior.TintAndShade = [double]$f["theme"][1] }
    if ($f.ContainsKey("couleur")) { $plage.Font.Color = Couleur $f["couleur"] }
    if ($f.ContainsKey("gras")) { $plage.Font.Bold = [bool]$f["gras"] }
    if ($f.ContainsKey("italique")) { $plage.Font.Italic = [bool]$f["italique"] }
    if ($f.ContainsKey("taille")) { $plage.Font.Size = [double]$f["taille"] }
    if ($f.ContainsKey("centre")) { $plage.HorizontalAlignment = -4108 }
}

function Ecrire-Tableau($xl, $wb, $ws, $t) {
    $cols = $t["colonnes"]; $nc = $cols.Count; $saisies = $t["saisies"]; $nl = $saisies.Count
    $l0 = [int]$t["ligne"]; $c0 = [int]$t["colonne"]
    $tab = New-Object 'object[,]' ($nl + 1), $nc
    for ($k = 0; $k -lt $nc; $k++) { $tab[0, $k] = [string]$cols[$k]["nom"] }
    for ($i = 0; $i -lt $nl; $i++) {
        $ligne = $saisies[$i]
        for ($k = 0; $k -lt $nc; $k++) { $x = $ligne[$k]; if ($null -ne $x) { if ($x -is [string] -or $x -is [bool]) { $tab[($i + 1), $k] = $x } else { $tab[($i + 1), $k] = [double]$x } } }
    }
    for ($k = 0; $k -lt $nc; $k++) {
        $ws.Columns.Item($c0 + $k).ColumnWidth = [double]$cols[$k]["largeur"]
        Poser-Format $ws.Range($ws.Cells.Item($l0 + 1, $c0 + $k), $ws.Cells.Item($l0 + $nl, $c0 + $k)) ([string]$cols[$k]["format"])
    }
    $plage = $ws.Range($ws.Cells.Item($l0, $c0), $ws.Cells.Item($l0 + $nl, $c0 + $nc - 1))
    $plage.Value2 = $tab
    $lo = $ws.ListObjects.Add(1, $plage, $null, 1)
    $lo.Name = [string]$t["nom"]
    $lo.TableStyle = [string]$t["style"]
    for ($k = 0; $k -lt $nc; $k++) {
        $c = $cols[$k]
        if ($c.ContainsKey("calcul")) { $lo.ListColumns.Item($k + 1).DataBodyRange.Formula = [string]$c["calcul"] }
        if ($c.ContainsKey("renvoi")) { $lo.ListColumns.Item($k + 1).DataBodyRange.WrapText = $true }
    }
    if ($t["totaux"]) {
        $lo.ShowTotals = $true
        for ($k = 1; $k -le $nc; $k++) { $lo.ListColumns.Item($k).TotalsCalculation = 0; Poser-Format $lo.ListColumns.Item($k).Total ([string]$cols[$k - 1]["format"]) }
        foreach ($nom in $t["totaux"].Keys) {
            $cellule = $lo.ListColumns.Item($nom).Total
            $x = [string]$t["totaux"][$nom]
            if ($x.StartsWith("=")) { $cellule.Formula = $x } else { $cellule.Value2 = $x }
        }
    }
    foreach ($b in $t["bandeau"]) {
        $ws.Rows.Item([int]$b["ligne"]).RowHeight = [double]$b["hauteur"]
        foreach ($c in $b["cellules"]) {
            $zone = $ws.Range($ws.Cells.Item([int]$b["ligne"], $c0 + [int]$c["debut"] - 1), $ws.Cells.Item([int]$b["ligne"], $c0 + [int]$c["fin"] - 1))
            if ([int]$c["fin"] -gt [int]$c["debut"]) { $zone.Merge() }
            $zone.Cells.Item(1, 1).Value2 = [string]$c["texte"]
            Appliquer-Format $zone $c
        }
    }
    foreach ($l in $t["liens"]) {
        $cellule = $lo.ListColumns.Item([string]$l["colonne"]).DataBodyRange.Cells.Item([int]$l["ligne"] + 1, 1)
        $ws.Hyperlinks.Add($cellule, [string]$l["adresse"], "", "", [string]$cellule.Value2) | Out-Null
    }
    foreach ($n in $t["notes"]) { $lo.ListColumns.Item([string]$n["colonne"]).DataBodyRange.Cells.Item([int]$n["ligne"] + 1, 1).AddComment([string]$n["texte"]) | Out-Null }
    foreach ($f in $t["directs"]) {
        if ($f["lignes"] -eq "entete") { Appliquer-Format $lo.HeaderRowRange $f }
        elseif ($f["lignes"] -eq "donnees") { foreach ($n in $f["colonnes"]) { Appliquer-Format $lo.ListColumns.Item([string]$n).DataBodyRange $f } }
        elseif ($f.ContainsKey("colonnes")) { foreach ($i in $f["lignes"]) { foreach ($n in $f["colonnes"]) { Appliquer-Format $lo.ListColumns.Item([string]$n).DataBodyRange.Cells.Item([int]$i + 1, 1) $f } } }
        else { foreach ($i in $f["lignes"]) { Appliquer-Format $lo.ListRows.Item([int]$i + 1).Range $f } }
    }
    foreach ($m in $t["mfc"]) {
        $rg = $lo.ListColumns.Item([string]$m["colonne"]).DataBodyRange
        switch ($m["sorte"]) {
            "barre" { $db = $rg.FormatConditions.AddDatabar(); $db.BarColor.Color = Couleur $m["couleur"]; $db.MinPoint.Modify(0, 0); $db.MaxPoint.Modify(0, 1) }
            "icones" {
                $ic = $rg.FormatConditions.AddIconSetCondition()
                $ic.IconSet = $wb.IconSets.Item(4)
                $ic.ReverseOrder = $true
                for ($j = 2; $j -le 3; $j++) { $cr = $ic.IconCriteria.Item($j); $cr.Type = 0; $cr.Value = [double]$m["seuils"][$j - 2]; $cr.Operator = 7 }
            }
            "valeur" { $fc = $rg.FormatConditions.Add(1, 3, "=""$($m["egal"])"""); $fc.Interior.Color = Couleur $m["fond"]; $fc.Font.Color = Couleur $m["couleur"] }
            "echelle" { $cs = $rg.FormatConditions.AddColorScale(3); for ($j = 1; $j -le 3; $j++) { $cs.ColorScaleCriteria.Item($j).FormatColor.Color = Couleur $m["couleurs"][$j - 1] } }
        }
    }
    if (-not $t["syntheseDessous"]) { $ws.Outline.SummaryRow = 0 }
    $niveaux = $t["niveaux"]
    for ($i = 0; $i -lt $nl; $i++) { if ([int]$niveaux[$i] -gt 1) { $ws.Rows.Item($l0 + 1 + $i).OutlineLevel = [int]$niveaux[$i] } }
    foreach ($g in $t["groupesColonnes"]) { $ws.Range($ws.Cells.Item(1, $c0 + [int]$g[0] - 1), $ws.Cells.Item(1, $c0 + [int]$g[1] - 1)).EntireColumn.Group() | Out-Null }
    foreach ($r in $t["replies"]) { $ws.Rows.Item($l0 + 1 + [int]$r).ShowDetail = $false }
    $ws.Activate()
    $fenetre = $xl.ActiveWindow
    $fenetre.ScrollRow = 1; $fenetre.ScrollColumn = 1
    if ($t["figer"]) { $fenetre.SplitRow = [int]$t["figer"]["lignes"]; $fenetre.SplitColumn = $c0 - 1 + [int]$t["figer"]["colonnes"]; $fenetre.FreezePanes = $true }
    [void]$ws.Range("A1").Select()
}

function Monter-Classeur($xl, $classeur, [string]$chemin) {
    $wb = $xl.Workbooks.Add()
    $feuilles = @()
    foreach ($t in $classeur["tableaux"]) {
        $ws = if ($feuilles.Count -eq 0) { $wb.Worksheets.Item(1) } else { $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count)) }
        $ws.Name = [string]$t["feuille"]
        $feuilles += $ws.Name
        Ecrire-Tableau $xl $wb $ws $t
    }
    for ($i = $wb.Worksheets.Count; $i -ge 1; $i--) { if ($feuilles -notcontains $wb.Worksheets.Item($i).Name) { $wb.Worksheets.Item($i).Delete() } }
    $wb.Worksheets.Item(1).Activate()
    Poser-Proprietes $wb
    $wb.SaveAs($chemin, 51)
    $wb.Close($false)
    Write-Output "Enregistre par Excel : $chemin"
}

function Monter-Complet($xl, $c, [string]$dossier) {
    $wb = $xl.Workbooks.Add()
    $f = $c["feuilles"]
    $wsD = $wb.Worksheets.Item(1); $wsD.Name = [string]$f["donnees"]
    $lignes = $c["lignes"]; $nc = $c["colonnes"].Count
    $tab = New-Object 'object[,]' ($lignes.Count + 1), $nc
    for ($k = 0; $k -lt $nc; $k++) { $tab[0, $k] = [string]$c["colonnes"][$k] }
    for ($i = 0; $i -lt $lignes.Count; $i++) { for ($k = 0; $k -lt $nc; $k++) { $x = $lignes[$i][$k]; if ($x -is [string]) { $tab[($i + 1), $k] = $x } else { $tab[($i + 1), $k] = [double]$x } } }
    for ($k = 0; $k -lt $nc; $k++) { Poser-Format $wsD.Range($wsD.Cells.Item(2, $k + 1), $wsD.Cells.Item($lignes.Count + 1, $k + 1)) ([string]$c["formats"][$k]); $wsD.Columns.Item($k + 1).ColumnWidth = 12 }
    $plage = $wsD.Range($wsD.Cells.Item(1, 1), $wsD.Cells.Item($lignes.Count + 1, $nc))
    $plage.Value2 = $tab
    $lo = $wsD.ListObjects.Add(1, $plage, $null, 1); $lo.Name = "T_Ventes"; $lo.TableStyle = "TableStyleMedium2"

    $wsT = $wb.Worksheets.Add([Type]::Missing, $wsD); $wsT.Name = [string]$f["tcd"]
    $cache = $wb.PivotCaches().Create(1, "T_Ventes", 5)
    $tcd = $cache.CreatePivotTable($wsT.Range("A3"), "TCD_Ventes", $true, 5)
    $tcd.PivotFields([string]$c["colonnes"][1]).Orientation = 1
    $tcd.PivotFields([string]$c["colonnes"][2]).Orientation = 2
    $tcd.AddDataField($tcd.PivotFields([string]$c["colonnes"][4]), "Somme de Montant", -4157) | Out-Null

    $wsR = $wb.Worksheets.Add([Type]::Missing, $wsT); $wsR.Name = [string]$f["requete"]
    $wb.Queries.Add([string]$c["requete"], [string]$c["m"]) | Out-Null
    $connexion = "OLEDB;Provider=Microsoft.Mashup.OleDb.1;Data Source=`$Workbook`$;Location=$($c["requete"]);Extended Properties=`"`""
    $lr = $wsR.ListObjects.Add(0, $connexion, $true, 1, $wsR.Range("A1"))
    $lr.QueryTable.CommandType = 2
    $lr.QueryTable.CommandText = "SELECT * FROM [$($c["requete"])]"
    $lr.QueryTable.BackgroundQuery = $false
    $lr.QueryTable.Refresh($false) | Out-Null
    $lr.Name = "T_Synthese"

    $wsG = $wb.Worksheets.Add([Type]::Missing, $wsR); $wsG.Name = [string]$f["graphique"]
    $graphique = $wsG.ChartObjects().Add(20, 20, 480, 300).Chart
    $graphique.ChartType = 51
    # Union demande ses 30 arguments depuis PowerShell : tableau entier, puis retrait de la serie des quantites.
    $graphique.SetSourceData($lr.Range)
    $graphique.SeriesCollection(1).Delete() | Out-Null
    $graphique.HasTitle = $true
    $graphique.ChartTitle.Text = [string]$c["titreGraphique"]

    $vba = $true
    try { $module = $wb.VBProject.VBComponents.Add(1) } catch { $vba = $false; Write-Host "Projet VBA inaccessible : $($_.Exception.Message)" }
    if ($vba) { $module.Name = "Outils"; $module.CodeModule.AddFromString([string]$c["vba"]) }
    $wsD.Activate()
    $chemin = if ($vba) { "$dossier\Classeur complet.xlsm" } else { "$dossier\Classeur complet.xlsx" }
    Poser-Proprietes $wb
    $wb.SaveAs($chemin, $(if ($vba) { 52 } else { 51 }))
    $wb.Close($false)
    Write-Host "Enregistre par Excel : $chemin"
    return $chemin
}

# Ouverture de controle : Excel ecrit un journal error*.xml dans %TEMP% quand il repare un classeur.
function Rouvrir($xl, [string]$chemin) {
    $avant = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue).Count
    $wb = $xl.Workbooks.Open($chemin, 0, $true)
    $feuilles = @(for ($i = 1; $i -le $wb.Worksheets.Count; $i++) { $wb.Worksheets.Item($i).Name }) -join ", "
    $wb.Close($false)
    $apres = @(Get-ChildItem $env:TEMP -Filter "error*.xml" -ErrorAction SilentlyContinue).Count
    if ($apres -ne $avant) { throw "Classeur repare par Excel a l'ouverture : $chemin" }
    Write-Output "Rouvert sans reparation : $([IO.Path]::GetFileName($chemin)) ($feuilles)"
}

Add-Type -Namespace Comparateur -Name Fenetre -MemberDefinition '[DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int p);'
$xl = New-Object -ComObject Excel.Application
$pidExcel = 0
[void][Comparateur.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$pidExcel)
Write-Output "Excel lance, PID $pidExcel"
try {
    $xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.AutomationSecurity = 3; $xl.ScreenUpdating = $false
    $livres = @()
    if ($Parties -contains "suivi") {
        New-Item -ItemType Directory -Force "$travail\suivi" | Out-Null
        foreach ($c in $plan["suivi"]) { Monter-Classeur $xl $c "$travail\suivi\$($c["fichier"])" }
        foreach ($c in $plan["suivi"]) { Livrer "$travail\suivi\$($c["fichier"])" "$exemple\$($c["fichier"])" $c["date"]; $livres += "$travail\suivi\$($c["fichier"])" }
        Livrer "$travail\attendu.json" "$exemple\attendu.json" $null
    }
    if ($Parties -contains "volume") {
        New-Item -ItemType Directory -Force "$travail\Volume" | Out-Null
        foreach ($c in $plan["volume"]) { Monter-Classeur $xl $c "$travail\Volume\$($c["fichier"])"; Livrer "$travail\Volume\$($c["fichier"])" "$exemple\Volume\$($c["fichier"])" $null; $livres += "$travail\Volume\$($c["fichier"])" }
    }
    if ($Parties -contains "complet") {
        New-Item -ItemType Directory -Force "$travail\Complet" | Out-Null
        $chemin = Monter-Complet $xl $plan["complet"] "$travail\Complet"
        Livrer $chemin "$exemple\Complet\$([IO.Path]::GetFileName($chemin))" $null
        $livres += $chemin
    }
    foreach ($f in $livres) { Rouvrir $xl $f }
} finally {
    $xl.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl)
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    Start-Sleep -Seconds 2
    if (Get-Process -Id $pidExcel -ErrorAction SilentlyContinue) { Stop-Process -Id $pidExcel -Force; Write-Output "Excel $pidExcel arrete par son PID" }
}

& $node "$PSScriptRoot\jeu-essai.controle.mjs" $travail $exemple ($Parties -join ",")
if ($LASTEXITCODE) { throw "jeu-essai.controle.mjs : code $LASTEXITCODE" }
