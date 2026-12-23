# Open every copy of a folder in the installed Excel, read-only, and print the cells as JSON.
# Refuses to run next to an open Excel, and only ever stops the process that it started.
param([Parameter(Mandatory)][string]$Folder)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (Get-Process EXCEL -ErrorAction SilentlyContinue) { throw "Close Excel first" }
Add-Type -Namespace Native -Name Window -MemberDefinition @"
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
"@
$unset = [Type]::Missing
$pidFile = Join-Path $Folder "excel.pid"
$excel = New-Object -ComObject Excel.Application
[uint32]$id = 0
[void][Native.Window]::GetWindowThreadProcessId([IntPtr]$excel.Hwnd, [ref]$id)
$own = Get-Process -Id $id
Set-Content -Path $pidFile -Value $id
try {
  $excel.DisplayAlerts = $false
  $files = foreach ($file in Get-ChildItem $Folder -File | Where-Object Extension -in ".csv", ".xlsx") {
    # Local = true reads a CSV with the regional settings, as Excel does for its user.
    # Format, Origin and Delimiter stay unset: a value would override what Excel detects.
    # CorruptLoad is unset too: Open then never repairs, so a damaged workbook fails here.
    $book = $excel.Workbooks.Open($file.FullName, 0, $true, $unset, $unset, $unset, $true, $unset, $unset, $unset, $unset, $unset, $unset, $true)
    $sheet = $book.Worksheets.Item(1)
    $cells = foreach ($cell in $sheet.UsedRange.Cells) {
      if ($null -eq $cell.Value2) { continue }
      [pscustomobject]@{
        ref = $cell.Address($false, $false); value = $cell.Value2; text = $cell.Text
        type = $cell.Value2.GetType().Name; formula = $cell.HasFormula
      }
    }
    [pscustomobject]@{ name = $file.Name; cells = @($cells) }
    $book.Close($false)
  }
  $report = [pscustomobject]@{
    version = $excel.Version + "." + $excel.Build
    list = $excel.International(5); decimal = $excel.International(3); files = @($files)
  }
  ConvertTo-Json -Compress -Depth 5 -InputObject $report
} finally {
  $excel.Quit()
  $cell = $null; $sheet = $null; $book = $null
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
  $excel = $null
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  if (-not $own.WaitForExit(15000)) { $own.Kill() }
  Remove-Item $pidFile
}
