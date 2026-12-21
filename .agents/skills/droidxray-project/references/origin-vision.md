# DroidXRay 原始愿景备忘（Origin Vision）

本文件完整保留项目立项时的最初愿景，供产品定位、README 叙事、Demo 设计与路线图演进持续校准。

---

## 原始愿景全文

> **1. DroidXRay（原立项暂名 DroidMCP，现正式定名 DroidXRay）：一行 `debugImplementation`，让 Claude Code / Cursor 直接“透视”安卓真机的 AI 调试桥**
>
> **为什么有望极快引爆**：当前 GitHub 上涨星最凶猛的赛道就是 AI Coding Agent 基础设施（MCP）。写前端时，AI 助手有 Chrome DevTools MCP，能自己看网络报错、查存储、审视 DOM；但用 Claude Code、Cursor 或 Codex 写安卓时，AI 几乎处于“半盲”状态——现有的外部 `adb` 类 MCP 大多只能慢吞吞截屏、靠无障碍树盲点坐标，根本看不到进程内部的报错上下文。
>
> **产品形态与核心壁垒**：做一个嵌入宿主 App 内部、仅在 Debug 包生效的轻量运行时库（Release 包提供空壳 no-op 接口，经 R8 优化后对正式包几乎无负担）。App 启动后免 Root 自动通过 `adb forward` 或局域网同时暴露 **标准 MCP 协议端点** 与 **内置单文件 Web 调试台**：
>
> - **给 AI 编程助手装上透视眼**：Claude Code / Cursor 可直接调用进程内工具——查询 Room / SQLite 实时表数据、读取或修改 DataStore / MMKV 键值、拉取最近失败的 OkHttp 完整请求与响应体、检视 Compose 语义树与重组次数、甚至现场注入接口 Mock 数据。
> - **给人类开发者当现代调试台**：浏览器打开就是现代版的 `Android-Debug-Database`（原 8.6k Star 老库已断更多年）。
>
> **README 首屏 5 秒暴击点**：放一段 10 秒分屏动图——左侧终端里对 Claude Code 说一句“刚点登录按钮没反应，帮我查原因”，AI 自动连进真机 DroidXRay 抓出 OkHttp 的 401 响应体与 MMKV 里过期的 Token，当场定位并修好 Bug。这种演示在 Hacker News、X 和各大 AI 编程社区通常自带极强的转发驱动力。

---

## 与 V1.0 规格基线的映射关系

为避免“原始愿景”与“V1.0 范围锁死”产生指令冲突，按版本阶段明确边界（详见 `docs/01-PRD-and-Scope.md` 与 `docs/06-Domain-Contracts-Spec.md`）：

| 愿景要素 | V1.0 落地映射 | 后续演进（V1.x+） |
| :--- | :--- | :--- |
| 一行 `debugImplementation` + Release 空壳无负担 | `App Startup` 自动挂载 + `:droidxray-noop` 镜像签名（Release 增量 `< 2 KB`） | — |
| 单端口暴露 MCP + 单文件 Web 调试台 | `127.0.0.1:18080` 同时服务 `/mcp`（Streamable HTTP）与 `/`（`index.html.gz <= 180 KB`） | — |
| Room / SQLite、DataStore / MMKV / SP、OkHttp 抓包与 Mock、沙盒文件 | 完整纳入 V1.0 14 个内置标准 MCP 工具 | Proto DataStore Schema 扩展 |
| Compose 语义树与重组次数 | **V1.0 实现 `ui_dump_hierarchy`（View + Compose Semantics 融合树）** | Compose 重组次数统计（Recomposition Counter）列为 V1.x 增强项，不阻塞 V1.0 零字节码插桩原则 |
| README 10 秒分屏动图（登录 401 + MMKV 过期 Token） | Milestone 5 核心交付物，`:sample-app` 须内置可一键复现该故障链路的真实演练场景 | — |
