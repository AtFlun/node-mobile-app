# 变更日志
## [4.4.0] - 2026-12-14 21:53
### 新增
- 安卓新增支持node v26.14.0;
### 更新
- 更新依赖包为最新;

## [4.3.4] - 2026-11-21 20:34
### 变更
- 本仓库地址中的用户名由 OpenFlun 改为 AtFlun,请注意!!!;

## [4.3.3] - 2026-11-20 21:35
### 优化
- `findNativePackages` 遍历合二为一:先按 `@scope` 生成候选包名数组(`@scope/sub` 或单个包名),再统一检查 `binding.gyp`;
  去掉重复的 `statSync` 目录判断与 `if/else if` 分支,结构与 `desktop-builder` 的 allowScripts 合并块同构;