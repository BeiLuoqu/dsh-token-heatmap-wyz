# Changelog

All notable changes to this repository.

## 0.1.0 (2026-08-24)

Initial public release.

- dsh web 设置页新增「Token 热力图」section：近 26 周（周日起始对齐）按天着色，GitHub 风格、深色/浅色主题自适应，格点强度为对数刻度，窄屏横向滚动。
- 今日 / 本周 / 本月 / 累计四个总量 chip；点选 chip 或热力图中某一天，明细表即锁定到对应时段。
- 按 `provider/model` 拆分的明细表：输入 / 输出 / 缓存读 / 缓存写 / 合计 / 占比（含占比条）。
- Host 端注册 `GET /api/dsh-token-heatmap-wyz/usage` 精确路由（仅允许回环地址访问）；增量聚合 live + persisted 会话事件日志，磁盘缓存位于 `~/.dsh/storages/dsh-token-heatmap-wyz-cache.json`（约 420 天保留，读取时裁剪）。
- 数据完全来自本机会话日志，无网络请求、无遥测。
