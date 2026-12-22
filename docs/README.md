# DroidXRay 文档中心（Spec-Driven Docs）

本目录沉淀了 **DroidXRay** 在进入工程编码前的全部规格驱动文档（`01` ~ `08`），并与根目录的 [AGENTS.md](../AGENTS.md) 共同构成整个仓库的**唯一事实来源（Single Source of Truth）**。

所有代码实现、接口变更、测试用例与 CI 门禁均须严格对齐本目录规范；若确需调整已锁定架构决策，须先补充或修订对应文档与 ADR 记录。

---

## 一、核心文档清单与职责矩阵

| 序号 | 文档路径 | 核心职责 | 直接上游依赖 | 主要下游消费方 |
| :---: | :--- | :--- | :--- | :--- |
| **宪章** | [AGENTS.md](../AGENTS.md) | 全局工程红线、模块体积/依赖约束与并发代码纪律（`CLAUDE.md` 软链接指向此文件） | 全套 `01` ~ `08` 规范提炼 | 所有人类开发者与 AI 编码代理 |
| **01** | [01-PRD-and-Scope.md](01-PRD-and-Scope.md) | 痛点定义、产品愿景、MVP V1.0 P0/P1 范围、反目标清单（Non-Goals）与硬性 SLO 指标 | 无（项目顶层输入） | `02`、`05`、`06`、`07`、`08` |
| **02** | [02-Public-API-and-DX.md](02-Public-API-and-DX.md) | 冻结的 5 个公开 Kotlin 类型签名、可选依赖门面物理拆分原则、接入体验与错误分级 | `01` | `03`、`04`、`05`、`06`、`08`、`:droidxray` & `:droidxray-noop` |
| **03** | [03-Monorepo-Topology.md](03-Monorepo-Topology.md) | Gradle + pnpm 混合单仓目录拓扑、`compileOnly` 版本基线、构建缓存与体积/API 一致性任务 | `01`、`02` | `04`、`08`、根目录构建与 CI 流水线 |
| **04** | [04-Technical-Architecture.md](04-Technical-Architecture.md) | 运行时三层架构、`ServerSocket` HTTP/SSE 微内核、主进程与首帧延迟启动、线程池与内存水位治理 | `01`、`02`、`03` | `06`、`07`、`:droidxray` 运行时核心实现 |
| **05** | [05-ADR-Log.md](05-ADR-Log.md) | 已锁定的 6 项不可轻易推翻的关键架构决策（ADR-001 ~ ADR-006）及取舍理由 | `01`、`02`、`03`、`04` | 所有架构评审与后续迭代方案 |
| **06** | [06-Domain-Contracts-Spec.md](06-Domain-Contracts-Spec.md) | 全部 HTTP/SSE 路由、安全中间件顺序、14 个内置 MCP 工具精确入参 Schema 与探针防坑实施细则 | `01`、`02`、`04`、`05` | `07`、`:droidxray` 探针/协议层、`web-console/` |
| **07** | [07-Golden-Verification.md](07-Golden-Verification.md) | JVM 黄金测试夹具（`G-MCP`/`G-SEC`/`G-SQL`/`G-MASK`）、`:sample-barebone` 与压测 E2E、Release 零残留清单 | `01`、`02`、`04`、`06` | `08`、自动化单元测试/集成测试与发版检查脚本 |
| **08** | [08-Engineering-Guardrails.md](08-Engineering-Guardrails.md) | Explicit API、API 镜像锁、R8 Consumer 规则、Detekt 静态门禁与 5 个垂直切片里程碑（Milestone 1–5） | `02`、`03`、`06`、`07` | 全部研发排期、CI 门禁配置与交付验收 |
| **跨端** | [cross-platform.zh-CN.md](cross-platform.zh-CN.md) / [cross-platform.md](cross-platform.md) | React Native、Expo、Flutter、Kotlin Multiplatform（KMP / CMP）与 Capacitor 跨平台能力矩阵与 60 秒真机接入指南（中英双语） | `02`、`06` | 跨平台移动应用开发者与 AI 编码代理 |
| **基准** | [benchmarks.md](benchmarks.md) | 实测产物体积（Web UI / Bridge / Debug & No-Op AAR / Release R8 DEX 增量）、POM 纯净度、CI 预算与可复现验证命令及架构对比 | `01`、`07`、`08` | 技术选型评审者、QA 与 CI 门禁验收 |
| **运维** | [releasing.md](releasing.md) | 版本号同步检查单、Tag 触发 GitHub Release 流水线、`droidxray-mcp-bridge` npm 发布（含 OIDC Provenance）与 Sonatype Maven Central Portal 上传手册 | `03`、`07`、`08` | 发版维护者、`.github/workflows/{ci,release}.yml` |

---

## 二、上下游依赖拓扑

```text
                      ┌──────────────────────────┐
                      │   ../AGENTS.md (总宪章)   │
                      └────────────┬─────────────┘
                                   │ 提炼全局红线与约束
                                   ▼
                      ┌──────────────────────────┐
                      │   01-PRD-and-Scope.md    │
                      └────────────┬─────────────┘
                                   │
                                   ▼
                      ┌──────────────────────────┐
                      │  02-Public-API-and-DX.md │
                      └─────┬──────────────┬─────┘
                            │              │
                            ▼              ▼
             ┌──────────────────────┐  ┌──────────────────────────┐
             │03-Monorepo-Topology  │  │04-Technical-Architecture │
             └──────────┬───────────┘  └────────────┬─────────────┘
                        │                           │
                        └─────────────┬─────────────┘
                                      ▼
                         ┌────────────────────────┐
                         │     05-ADR-Log.md      │
                         └────────────┬───────────┘
                                      │
                                      ▼
                      ┌──────────────────────────────┐
                      │ 06-Domain-Contracts-Spec.md  │
                      └──────────────┬───────────────┘
                                     │
                                     ▼
                      ┌──────────────────────────────┐
                      │   07-Golden-Verification.md  │
                      └──────────────┬───────────────┘
                                     │
                                     ▼
                      ┌──────────────────────────────┐
                      │ 08-Engineering-Guardrails.md │
                      └──────────────────────────────┘
```

---

## 三、推荐阅读顺序（按角色）

### 1. AI 编码代理 / 首次参与项目的贡献者（完整通读顺序）
1. [AGENTS.md](../AGENTS.md) — 先牢记五条不可触碰的工程红线与线程纪律。
2. [01-PRD-and-Scope.md](01-PRD-and-Scope.md) — 明确 V1.0 做什么、坚决不做什么（Non-Goals）及 SLO 目标。
3. [02-Public-API-and-DX.md](02-Public-API-and-DX.md) — 掌握冻结的 5 个公开类及物理拆分防崩溃原则。
4. [03-Monorepo-Topology.md](03-Monorepo-Topology.md) & [08-Engineering-Guardrails.md](08-Engineering-Guardrails.md) — 熟悉目录拓扑、CI 门禁与当前所处的 Milestone 垂直切片范围。
5. 按任务模块精读 [04-Technical-Architecture.md](04-Technical-Architecture.md)、[05-ADR-Log.md](05-ADR-Log.md)、[06-Domain-Contracts-Spec.md](06-Domain-Contracts-Spec.md) 与 [07-Golden-Verification.md](07-Golden-Verification.md)。

### 2. Android 核心运行时与探针开发者
- 必读：[AGENTS.md](../AGENTS.md) → [02-Public-API-and-DX.md](02-Public-API-and-DX.md) → [04-Technical-Architecture.md](04-Technical-Architecture.md) → [06-Domain-Contracts-Spec.md](06-Domain-Contracts-Spec.md) → [07-Golden-Verification.md](07-Golden-Verification.md)。
- 重点核查：`ClassPresenceGate` 隔离、`verifyNoopApiParity`、`SafeCatcher.runIsolated` 与主线程首帧末尾延迟绑定机制。

### 3. Web 调试台（`web-console/`）与 MCP 集成开发者
- 必读：[06-Domain-Contracts-Spec.md](06-Domain-Contracts-Spec.md)（重点看第 1 节 HTTP/SSE 路由、安全头与第 2 节 14 个工具 Schema）→ [03-Monorepo-Topology.md](03-Monorepo-Topology.md)（关注 `buildWebConsole` 与 `index.html.gz <= 180 KB` 体积门禁）→ [07-Golden-Verification.md](07-Golden-Verification.md)。

### 4. QA 与发版验收负责人
- 必读：[01-PRD-and-Scope.md](01-PRD-and-Scope.md)（第 6 节 SLO）→ [07-Golden-Verification.md](07-Golden-Verification.md)（黄金测试矩阵与 Release 零残留三项硬断言）→ [benchmarks.md](benchmarks.md)（实测产物体积、Release DEX 增量基线与一键复现命令）→ [08-Engineering-Guardrails.md](08-Engineering-Guardrails.md)（各 Milestone DoD）→ [releasing.md](releasing.md)（GitHub Releases、npm Provenance 与 Maven Central Portal 发版操作手册）。

### 5. 跨平台应用开发者（React Native / Expo / Flutter / KMP / Capacitor）
- 必读：[cross-platform.zh-CN.md](cross-platform.zh-CN.md)（英文版：[cross-platform.md](cross-platform.md)）— 查看各框架开箱即用能力速查表、RN `OkHttpClientProvider` / Expo Config Plugin、Flutter `MethodChannel` 自定义 AI 工具与 KMP `Ktor` `OkHttp` 拦截器配置。

---

## 四、文档变更纪律

- **架构决策不可绕过**：若拟议改动与 [05-ADR-Log.md](05-ADR-Log.md) 中已锁定的 `ADR-001` ~ `ADR-006` 冲突，必须先新增取代性 ADR 并在评审通过后再改代码。
- **契约先行**：任何新增或调整的公开 API、HTTP 路由或 MCP 工具参数，必须先同步更新 [02-Public-API-and-DX.md](02-Public-API-and-DX.md) 与 [06-Domain-Contracts-Spec.md](06-Domain-Contracts-Spec.md)，再落地实现与 [07-Golden-Verification.md](07-Golden-Verification.md) 黄金用例。

返回项目首页：[README.md](../README.md)
