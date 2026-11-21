# 变更日志

## [4.3.4] - 2026-11-21 20:34
### 变更
- 本仓库地址中的用户名由 OpenFlun 改为 AtFlun,请注意!!!;

## [4.3.3] - 2026-11-20 21:35
### 优化
- `findNativePackages` 遍历合二为一:先按 `@scope` 生成候选包名数组(`@scope/sub` 或单个包名),再统一检查 `binding.gyp`;
  去掉重复的 `statSync` 目录判断与 `if/else if` 分支,结构与 `desktop-builder` 的 allowScripts 合并块同构;

## [4.3.2] - 2026-11-20 19:34
### 优化
- 原生模块白名单提示措辞与 `desktop-builder` 统一:改为绿色 `原生模块[<包名>, ...]无条件加入allowScripts白名单`,
  多个模块合并为一行、逗号分隔;`mergeNativeAllowScripts` 行为不变,仍无条件并入;