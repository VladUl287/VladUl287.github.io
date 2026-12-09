---
sidebar: false
aside: false
prev: false
next: false
pageClass: wide-benchmark-page
---

# Benchmarks

## BenchmarkDotNet

> **Benchmark Source Code:** [WebSocketComparisonBenchmarks.cs](https://github.com/VladUl287/WebSockets.Otp/blob/main/WebSockets.Otp.Benchmark/WebSocketComparisonBenchmarks.cs)

```cmd
BenchmarkDotNet v0.15.8
12th Gen Intel Core i7-12700H 2.30GHz, 1 CPU, 20 logical and 14 physical cores
.NET SDK 10.0.101
  [Host]    : .NET 8.0.22 (8.0.22, 8.0.2225.52707), X64 RyuJIT x86-64-v3
  .NET 10.0 : .NET 10.0.1 (10.0.1, 10.0.125.57005), X64 RyuJIT x86-64-v3
  .NET 8.0  : .NET 8.0.22 (8.0.22, 8.0.2225.52707), X64 RyuJIT x86-64-v3
  .NET 9.0  : .NET 9.0.11 (9.0.11, 9.0.1125.51716), X64 RyuJIT x86-64-v3
```

| Method        | Job       | Runtime   | Mean     | Error     | StdDev    | Ratio | RatioSD | Gen0   | Gen1   | Allocated | Alloc Ratio |
|-------------- |---------- |---------- |---------:|----------:|----------:|------:|--------:|-------:|-------:|----------:|------------:|
| SignalR       | .NET 10.0 | .NET 10.0 | 5.287 us | 0.0434 us | 0.0384 us |  0.92 |    0.01 | 0.1831 |      - |   2.84 KB |        1.00 |
| WebSockets.Otp | .NET 10.0 | .NET 10.0 | 3.490 us | 0.0190 us | 0.0159 us |  0.61 |    0.01 | 0.2289 | 0.0153 |    2.8 KB |        0.98 |
| SignalR       | .NET 8.0  | .NET 8.0  | 5.730 us | 0.0621 us | 0.0551 us |  1.00 |    0.01 | 0.2136 |      - |   2.84 KB |        1.00 |
| WebSockets.Otp | .NET 8.0  | .NET 8.0  | 3.826 us | 0.0247 us | 0.0219 us |  0.67 |    0.01 | 0.2289 | 0.0153 |   2.78 KB |        0.98 |
| SignalR       | .NET 9.0  | .NET 9.0  | 5.217 us | 0.0851 us | 0.0796 us |  0.91 |    0.02 | 0.1831 |      - |   2.84 KB |        1.00 |
| WebSockets.Otp | .NET 9.0  | .NET 9.0  | 3.652 us | 0.0227 us | 0.0212 us |  0.64 |    0.01 | 0.2289 | 0.0153 |   2.78 KB |        0.98 |
