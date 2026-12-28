# Windows GPU counters for Accord

Set `ACCORD_WINDOWS_GPU=1` in the coordinator service environment on an English
Windows or WSL2 host and restart Accord. On WSL, this requires Windows interop,
PowerShell under /mnt/c/Windows/System32 and a working WSL_INTEROP socket
(default /run/WSL/1_interop). The opt-in launches Windows PowerShell as the
signed-in Windows user. Only enable this across a trusted WSL/Windows boundary.

Accord always tries nvidia-smi first. With this setting it serializes the
three NVIDIA queries. Windows counters start on failure or if a query takes
over 950 ms (100 ms for 30 seconds after a miss). Only failed, incomplete or
timed-out NVIDIA readings are replaced. Healthy NVIDIA readings always win.
If both sources exceed the host budget the sample has no GPU data.

The fallback reads NVIDIA adapter IDs and dedicated capacity from the DirectX registry.
It matches the current physical adapter 0 by LUID, reads dedicated usage in bytes
and reports MiB. Utilization is the busiest GPU engine, summed across processes
over a short sampling interval. Desktop rendering can contribute. This does not
measure CUDA occupancy, throughput, or model health. It excludes shared memory.

Inspect `accord telemetry` for host.gpu.backend and host.collectors. A
windows-pdh sample reports partial status and a reason. It lacks temperature
and power. Inventory and process attribution still use NVIDIA, with their own
deadlines. Docker and provider reports remain independent. Remove the setting
and restart to disable Windows counters.

On either backend, a stuck GPU child holds its probe slot until exit. Readers
stop waiting at the deadline and discard late samples. A later poll can retry
after exit. This bounds the number of stuck probes per coordinator. A service
restart cannot clear an existing kernel wait.
