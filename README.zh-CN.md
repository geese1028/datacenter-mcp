# DCFG 数据中心免费工具箱

[官网 AI Tools](https://datacenterfieldguides.com/ai-auditor) · [单文件离线版](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-offline.zip) · [示例和 CSV 模板](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-examples.zip) · [English](README.md)

两项维护共用一名见证人。第一项晚开工 15 分钟，第二项还来得及吗？

打开[维护窗口示例](https://datacenterfieldguides.com/ai-auditor#window)，第二项工作会晚 10 分钟结束。把第二项的 `Transfer (min)` 改为 4，点击 `Run review`，缺口增加到 14 分钟。点 `Excel` 即可下载时间表和待复核事项，补充责任人、日期与复测结果。

[官网 AI Tools](https://datacenterfieldguides.com/ai-auditor) 同时收录 [DCFG 3P Review](https://datacenterfieldguides.com/ai-auditor#review)、[Data Center Auditor](https://datacenterfieldguides.com/ai-auditor#auditor) 和 [GB300 Clearance](https://datacenterfieldguides.com/ai-auditor#gb300)。离线包内的十个工具均免费。网页界面为英文，支持本地使用，无需注册、API 密钥、购买图书或安装 AI 客户端。下载离线版 ZIP 并解压，双击里面的 HTML 文件即可使用。`Save offline` 保存工具本身，`Save inputs` 单独保存当前填写的数据。

[![维护窗口示例显示第二项检查比见证人可用时间多出 10 分钟](https://datacenterfieldguides.com/downloads/ai-tools/samples/maintenance-window.png)](https://datacenterfieldguides.com/ai-auditor#window)

[十份 Excel 示例报告](https://datacenterfieldguides.com/downloads/ai-tools/samples/dcfg-sample-reports.zip) · [单独下载维护窗口报告](https://datacenterfieldguides.com/downloads/ai-tools/samples/window.xlsx) · [逐项复现示例](examples/README.md)

例如，技术尽调的虚构项目声称可用 IT 容量为 32 MW。冷却证据只能支持最高 29 MW，公用电力条件还没核实。查看[示例报告](https://datacenterfieldguides.com/downloads/ai-tools/samples/diligence.xlsx)，可以看到这 3 MW 差额和仍待补充的材料。

| 工具 | 能回答的问题 |
| --- | --- |
| [维护窗口](https://datacenterfieldguides.com/ai-auditor#window) | 人员、仪表和场地的时间冲突在哪里？ |
| [SOP、MOP、EOP 台账](https://datacenterfieldguides.com/ai-auditor#library) | 引用的版本还有效吗？接收角色能对上吗？ |
| [移交与缺陷](https://datacenterfieldguides.com/ai-auditor#handover) | 哪些签收项缺少见证、复测或责任人？ |
| [值班演练](https://datacenterfieldguides.com/ai-auditor#drill) | 新证据出现后，原来的判断还成立吗？ |
| [遥测日志](https://datacenterfieldguides.com/ai-auditor#telemetry) | 哪些行缺样、重复、乱序或质量异常？ |
| [CDU 热平衡](https://datacenterfieldguides.com/ai-auditor#cdu) | 实测流量和温升对应多少热量，跟液侧计量值差多少？ |
| [腐蚀试片](https://datacenterfieldguides.com/ai-auditor#corrosion) | 铜银是否配对？暴露时长、空白样和实验室方法能否比较？ |
| [CFD 校验](https://datacenterfieldguides.com/ai-auditor#cfd) | 哪个机架、哪个高度偏差最大？哪些点还缺实测？ |
| [技术尽调](https://datacenterfieldguides.com/ai-auditor#diligence) | 相同工况和日期下，哪个有证据的边界最先限制 IT 负载？ |
| [IDC 公开研究](https://datacenterfieldguides.com/ai-auditor#idc) | 拟交易、修订公告、持股变动和分期交付各有什么证据？ |

## 使用自己的资料

1. 先在本地脱敏。选择 `Start blank`，用 `Open JSON` 加载完整输入，或按各表的 `Template` 字段填写 CSV，再用 `Open CSV` 导入。替换演示数据或公开快照时会清空相应的示例设置，请填写自己的条件和限值。
2. 日期范围包含首尾两天。时间必须带时区。CSV 的空数值留空，JSON 省略缺失的可选字段。缺测值不能填零代替。文件上限为 32 MiB，各工具还有独立行数限制。
3. 点击 `Run review`。Excel 包含概览、待复核队列和明细。CSV 只导出问题。每个列表至多显示 10,000 条，打印至多显示 250 条，超出时请缩小范围。刷新页面会清除尚未另存的输入。

数据在当前浏览器内计算。只有主动加载 IDC 公开数据时，工具会从官网读取日历与公开文章索引，筛选条件在本地处理。访问网页及点击外链会产生正常的网络请求。第三方 AI 客户端的计费和数据处理规则独立适用。

## MCP、Agent 和 Skill

[下载完整插件](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.zip) · [只下载十个技能](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-skills.zip) · [文件校验值](https://datacenterfieldguides.com/downloads/ai-tools/SHA256SUMS.txt)

本地 MCP 使用 Node.js 20 或更新版本，提供 17 个工具、10 份虚构输入和 3 个组合评审提示。支持插件市场的 Codex 可以直接安装。

```sh
codex plugin marketplace add https://github.com/geese1028/datacenter-mcp.git
codex plugin add dcfg-field-tools@dcfg-field
```

如果只需要某个技能，可用 [skills 安装器](https://github.com/vercel-labs/skills)。安装器 v1.12.2 需要 Node.js 22.20 或更新版本。第一条命令列出全部 10 个技能，第二条命令在当前项目中为 Codex 安装维护窗口技能。

```sh
npx skills@1.12.2 add https://datacenterfieldguides.com --list
npx skills@1.12.2 add https://datacenterfieldguides.com --skill dcfg-maintenance-window -a codex
```

也可以把网址换成 `geese1028/datacenter-mcp`。[技能索引](https://datacenterfieldguides.com/.well-known/agent-skills/index.json) 给出了每个 ZIP 的下载地址和 SHA-256 校验值。每个技能包含使用说明、虚构输入和网页工具链接。需要计算时，可以直接用免费网页，也可以连接本地 MCP 或命令行工具。

如果桌面客户端支持 MCPB，可直接下载 [MCPB 本地扩展](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.mcpb)，通过客户端的本地扩展安装功能打开。扩展未签名，请核对[文件校验值](https://datacenterfieldguides.com/downloads/ai-tools/dcfg-field-tools.mcpb.sha256)和权限。它与完整插件内置同一个 MCP 服务，每个客户端选一种方式即可。独立技能包可按需下载。

也可以在支持 stdio 的客户端配置 `node`，参数填完整插件解压后的 `server/index.mjs` 绝对路径。技能说明和表格字段在 [skills](plugins/dcfg-field-tools/skills/) 目录。三个组合评审分别覆盖维护、调试和容量核查。命令行也能独立输出待复核清单。

```sh
git clone https://github.com/geese1028/datacenter-mcp.git
cd datacenter-mcp
npm ci --omit=dev --ignore-scripts
node bin/field.js pack maintenance --demo
node bin/field.js pack commissioning --demo
node bin/field.js pack capacity --demo
```

完整命令和输入见[英文文档](README.md)。工具只对输入证据做初筛。未发现问题不等于通过验收，缺少记录也不能证明现场没有相应措施。值班演练使用虚构情境。所有结果均不构成现场操作授权、合规认证、保修结论或投资建议。

软件、技能和虚构示例采用 [MIT 许可](LICENSE)。[配套书籍](https://datacenterfieldguides.com/buy)、原稿与工程插图版权归 Tristan Howard 所有。工具不附赠付费章节、整书文件或商业图纸。
