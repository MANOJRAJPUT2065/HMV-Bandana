# Text-to-speech worker using the Microsoft voice built into Windows (no download).
# Reads JSON lines {"text": "...", "file": "C:\\...\\x.wav"} on stdin, writes the WAV and prints its length in ms.
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = if ($env:TTS_VOICE) { $env:TTS_VOICE } else { 'Microsoft Zira Desktop' }
try { $s.SelectVoice($voice) } catch { }
$s.Rate = if ($env:TTS_RATE) { [int]$env:TTS_RATE } else { 2 }
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
while (($line = [Console]::In.ReadLine()) -ne $null) {
  $req = $line | ConvertFrom-Json
  $s.SetOutputToWaveFile($req.file, $fmt)
  $s.Speak($req.text)
  $s.SetOutputToNull()
  $len = (Get-Item $req.file).Length
  [Console]::Out.WriteLine([int](($len - 44) / 44.1))
  [Console]::Out.Flush()
}
