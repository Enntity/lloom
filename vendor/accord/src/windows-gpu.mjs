// SPDX-License-Identifier: MIT
// Opt-in fallback for incomplete or stalled NVIDIA samples.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import { serialDriver } from './bounded-probe.mjs';
import os from 'node:os';
export const windowsGPU=process.env.ACCORD_WINDOWS_GPU==='1' &&
  (process.platform==='win32'||(process.platform==='linux'&&/microsoft.*WSL/i.test(os.release())));

const driver=serialDriver();
export const nvidiaQuery=(probe,ms)=>windowsGPU?driver(probe,ms):probe();

// English Windows performance counter names. Match the adapter by its LUID,
// sum process contributions per physical engine, then take the busiest engine.
const script=String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$eng=[Diagnostics.PerformanceCounterCategory]::new('GPU Engine')
$a=$eng.ReadCategory()['Utilization Percentage']
$cards=Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\DirectX\*' | Where-Object { $_.Description -match 'NVIDIA' -and $_.DedicatedVideoMemory -gt 0 }
Start-Sleep -Milliseconds 150
$b=$eng.ReadCategory()['Utilization Percentage']
$mem=[Diagnostics.PerformanceCounterCategory]::new('GPU Adapter Memory').ReadCategory()['Dedicated Usage']
foreach($card in $cards){
  $key='luid_0x{0:x8}_0x{1:x8}_phys_0' -f ($card.AdapterLuid -shr 32),($card.AdapterLuid -band 4294967295L)
  if(!$mem.Contains($key)){continue}
  $loads=@{}
  foreach($instance in $b.Keys){
    if($instance -notmatch "^pid_\d+_$($key)_eng_(\d+)_" -or !$a.Contains($instance)){continue}
    $id=$Matches[1]
    $elapsed=$b[$instance].Sample.TimeStamp100nSec-$a[$instance].Sample.TimeStamp100nSec
    $delta=$b[$instance].RawValue-$a[$instance].RawValue
    if($elapsed -gt 0 -and $delta -ge 0){$loads[$id]+=100.0*$delta/$elapsed}
  }
  $peak=($loads.Values | Measure-Object -Maximum).Maximum
  [pscustomobject]@{id=$key;name=$card.Description;used=$mem[$key].RawValue;total=$card.DedicatedVideoMemory;busy=$peak} | ConvertTo-Json -Compress
}`;
export async function windowsCounters(){
  const wsl=process.platform==='linux';
  const root=wsl?'/mnt/c/Windows/System32':process.env.SystemRoot+'/System32';
  const env={...process.env};
  if(wsl)env.WSL_INTEROP ||= '/run/WSL/1_interop';
  const {stdout}=await promisify(execFile)(root+'/WindowsPowerShell/v1.0/powershell.exe',
    ['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
    {cwd:root,env,timeout:2000,killSignal:'SIGKILL',windowsHide:true,maxBuffer:65536});
  return parseCounters(stdout);
}
export function parseCounters(stdout){
  const devices=[];
  for(const line of stdout.trim().split(/\r?\n/).filter(Boolean)){
    const {id,name,used,total,busy}=JSON.parse(line);
    if(!/^luid_0x[\da-f]{8}_0x[\da-f]{8}_phys_0$/i.test(id)||typeof name!=='string'||
      !Number.isSafeInteger(used)||used<0||!Number.isSafeInteger(total)||total<=0||used>total)continue;
    devices.push({id:'windows:'+id,name:name.slice(0,200),vendor:'nvidia',backend:'windows-pdh',
      utilization:Number.isFinite(busy)&&busy>=0?Math.min(100,busy):null,
      memoryUsedMb:used/1048576,memoryTotalMb:total/1048576});
  }
  return devices;
}
