param([switch]$PreferEnglish)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$memory = $null
$stream = $null
$bitmap = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $processingTime = [System.Diagnostics.Stopwatch]::StartNew()

    # Read the image bytes from stdin; no image path or channel name is passed to PowerShell.
    $inputStream = [Console]::OpenStandardInput()
    $memory = New-Object System.IO.MemoryStream
    $chunk = New-Object byte[] 65536
    while (($count = $inputStream.Read($chunk, 0, $chunk.Length)) -gt 0) {
        $memory.Write($chunk, 0, $count)
    }
    if ($memory.Length -eq 0) { throw 'No image bytes supplied.' }

    $memory.Position = 0
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memory)

    function Wait-WinRT($operation, [Type]$resultType) {
        # WinRT's projected async objects report as System.__ComObject in Windows PowerShell;
        # determine the generic TResult from the known API call rather than introspection.
        $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            if ($_.Name -ne 'AsTask' -or -not $_.IsGenericMethod) { return $false }
            try {
                $parameters = $_.GetParameters()
                return $parameters.Count -eq 1 -and $parameters[0].ParameterType.Name -eq 'IAsyncOperation`1'
            } catch { return $false }
        } | Select-Object -First 1
        if ($null -eq $method) { throw 'WinRT operation await helper is unavailable.' }
        $method = $method.MakeGenericMethod(@($resultType))
        $task = $method.Invoke($null, @($operation))
        return $task.GetAwaiter().GetResult()
    }

    $decoderType = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $ocrEngineType = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
    $bitmapDecoderResultType = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $softwareBitmapResultType = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $ocrResultType = [Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType = WindowsRuntime]
    $transformType = [Windows.Graphics.Imaging.BitmapTransform, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $format = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType = WindowsRuntime]::Bgra8
    $alpha = [Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]::Ignore
    $orientation = [Windows.Graphics.Imaging.ExifOrientationMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]::IgnoreExifOrientation
    $color = [Windows.Graphics.Imaging.ColorManagementMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]::DoNotColorManage
    $decoder = Wait-WinRT ($decoderType::CreateAsync($stream)) $bitmapDecoderResultType

    # Small live-player crops can put checkpoint letters below the OCR engine's useful size.
    if ($PreferEnglish -and $decoder.PixelWidth -gt 0 -and $decoder.PixelHeight -gt 0 -and $decoder.PixelWidth -lt 1440) {
        $maximum = [double]$ocrEngineType::MaxImageDimension
        $scale = [Math]::Min(2, [Math]::Min(1440 / [double]$decoder.PixelWidth, $maximum / [Math]::Max($decoder.PixelWidth, $decoder.PixelHeight)))
        if ($scale -ge 1.15) {
            try {
                $transform = New-Object $transformType
                $transform.ScaledWidth = [uint32][Math]::Floor($decoder.PixelWidth * $scale)
                $transform.ScaledHeight = [uint32][Math]::Floor($decoder.PixelHeight * $scale)
                $bitmap = Wait-WinRT ($decoder.GetSoftwareBitmapAsync($format, $alpha, $transform, $orientation, $color)) $softwareBitmapResultType
            } catch { }
        }
    }
    if ($null -eq $bitmap) { $bitmap = Wait-WinRT ($decoder.GetSoftwareBitmapAsync()) $softwareBitmapResultType }

    $languageType = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
    $english = New-Object $languageType('en-US')
    $profileEngine = $ocrEngineType::TryCreateFromUserProfileLanguages()
    $engine = $profileEngine
    if ($PreferEnglish) { $engine = $ocrEngineType::TryCreateFromLanguage($english) }
    if ($null -eq $engine) {
        $engine = if ($PreferEnglish) { $profileEngine } else { $ocrEngineType::TryCreateFromLanguage($english) }
    }
    if ($null -eq $engine) { throw 'Windows OCR has no available recognizer language.' }

    $pixelWidth = [double]$bitmap.PixelWidth
    $pixelHeight = [double]$bitmap.PixelHeight
    function Read-Words($recognizer, $image, [double]$fullWidth, [double]$fullHeight) {
        $ocr = Wait-WinRT ($recognizer.RecognizeAsync($image)) $ocrResultType
        foreach ($line in $ocr.Lines) {
            foreach ($word in $line.Words) {
                $rect = $word.BoundingRect
                [ordered]@{
                    text = [string]$word.Text
                    x = $rect.X / $fullWidth
                    y = $rect.Y / $fullHeight
                    width = $rect.Width / $fullWidth
                    height = $rect.Height / $fullHeight
                }
            }
        }
    }
    $output = [ordered]@{ width = $pixelWidth; height = $pixelHeight; words = @(Read-Words $engine $bitmap $pixelWidth $pixelHeight) }
    $alternateEngine = if ($PreferEnglish -and $null -ne $profileEngine -and
        $profileEngine.RecognizerLanguage.LanguageTag -ne $engine.RecognizerLanguage.LanguageTag) { $profileEngine }
    if ($null -ne $alternateEngine -and $processingTime.ElapsedMilliseconds -lt 9000) {
        try { $output['alternateWords'] = @(Read-Words $alternateEngine $bitmap $pixelWidth $pixelHeight) } catch { }
    }

    # Known live channels use small white checkpoint text next to colored badges.
    # Read an enlarged board with the badge colors and dark background reduced.
    if ($PreferEnglish -and $processingTime.ElapsedMilliseconds -lt 9000) {
        try {
            $boardWidth = 0.75
            $boardHeight = 0.625
            $maximum = [double]$ocrEngineType::MaxImageDimension
            $scale = [Math]::Min(3, [Math]::Min(
                [Math]::Min(2400, $maximum) / ($decoder.PixelWidth * $boardWidth),
                $maximum / ($decoder.PixelHeight * $boardHeight)))
            $transform = New-Object $transformType
            $transform.ScaledWidth = [uint32][Math]::Floor($decoder.PixelWidth * $scale)
            $transform.ScaledHeight = [uint32][Math]::Floor($decoder.PixelHeight * $scale)
            $transform.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]::Cubic
            $bounds = New-Object 'Windows.Graphics.Imaging.BitmapBounds, Windows.Graphics.Imaging, ContentType=WindowsRuntime'
            $bounds.Width = [uint32][Math]::Floor($transform.ScaledWidth * $boardWidth)
            $bounds.Height = [uint32][Math]::Floor($transform.ScaledHeight * $boardHeight)
            $transform.Bounds = $bounds

            $pixelDataType = [Windows.Graphics.Imaging.PixelDataProvider, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
            $pixelData = Wait-WinRT ($decoder.GetPixelDataAsync($format, $alpha, $transform, $orientation, $color)) $pixelDataType
            $pixels = $pixelData.DetachPixelData()
            Add-Type -TypeDefinition @'
using System;

public static class CheckpointBoardPixels
{
    public static void ImproveContrast(byte[] pixels, int firstTextPixel, bool suppressBadges)
    {
        int threshold = suppressBadges ? 112 : 82;
        int gain = suppressBadges ? 3 : 2;
        for (int i = firstTextPixel * 4; i < pixels.Length; i += 4)
        {
            int white = Math.Min(pixels[i], Math.Min(pixels[i + 1], pixels[i + 2]));
            int peak = Math.Max(pixels[i], Math.Max(pixels[i + 1], pixels[i + 2]));
            byte value = suppressBadges && peak - white > 61 ? (byte)0 :
                (byte)Math.Max(0, Math.Min(255, (white - threshold) * gain));
            pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
        }
    }
}
'@
            # Keep the yellow title at the top. The crop origin is still the full frame origin.
            $firstTextRow = [int][Math]::Floor($transform.ScaledHeight * 0.097)
            function Read-BoardWords($recognizer, [byte[]]$boardPixels, [bool]$suppressBadges) {
                [CheckpointBoardPixels]::ImproveContrast($boardPixels, $bounds.Width * $firstTextRow, $suppressBadges)
                $buffer = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer($boardPixels)
                $boardBitmap = $softwareBitmapResultType::CreateCopyFromBuffer($buffer, $format, [int]$bounds.Width, [int]$bounds.Height, $alpha)
                try { Read-Words $recognizer $boardBitmap $transform.ScaledWidth $transform.ScaledHeight }
                finally { $boardBitmap.Dispose() }
            }

            $alternatePixels = $null
            if ($null -ne $alternateEngine) { $alternatePixels = $pixels.Clone() }
            $output['boardWords'] = @(Read-BoardWords $engine $pixels $false)
            # The profile recognizer can recover isolated digits missed by the English pass.
            if ($null -ne $alternatePixels -and $processingTime.ElapsedMilliseconds -lt 9000) {
                $output['alternateBoardWords'] = @(Read-BoardWords $alternateEngine $alternatePixels $true)
            }
        } catch {
            # The original OCR results remain usable when the optional board pass fails.
        }
    }
    $output | ConvertTo-Json -Depth 5 -Compress
} catch {
    [Console]::Error.WriteLine($_.Exception.ToString())
    exit 2
} finally {
    if ($null -ne $bitmap) { try { $bitmap.Dispose() } catch {} }
    if ($null -ne $stream) { try { $stream.Dispose() } catch {} }
    if ($null -ne $memory) { try { $memory.Dispose() } catch {} }
}
