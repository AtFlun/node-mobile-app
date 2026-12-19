# 变更日志
## [4.5.0] - 2026-12-19 21:30
### 更新
- 原 node-v26.14.0 产物先更新为 '26.15.0" ,这个版本支持NDK29;
- 更新依赖包为最新;

## [4.4.2] - 2026-12-15 22:25
### 修复
- 修复 `patchAppConfig` 未替换 `react-native.config.js` 中 `packageName` 占位符的问题:4.4.1 将 packageName 迁至 `template/react-native.config.js` 后,补丁逻辑只替换了 build.gradle / manifest / strings.xml / MainActivity.kt 的包名,漏掉该文件,导致新架构 autolinking 生成的 `ReactNativeApplicationEntryPoint.java` 仍 import `com.example.app.BuildConfig`,Release 编译报「程序包 com.example.app 不存在」;现于 `patchAppConfig` 新增第 5 步,按配置的 appId 替换 `packageName`(替换串须用反引号模板字符串,单引号会导致 `${appId}` 不被插值而写入字面量);

## [4.4.1] - 2026-12-15 16:41
### 修复
- 修复包名可配置(变量/多 flavor)时,`:app:generateAutolinkingPackageList` 报 `Could not find project.android.packageName` 导致 Android 构建失败的问题:将 packageName 配置由 `template/package.json` 的 `react-native` 字段迁移至新增的 `template/react-native.config.js`(ESM,显式声明 `project.android.packageName`),RN CLI 不再依赖对 `applicationId`/`namespace` 字面量的正则猜测;
- 修复 `MainActivity.kt` 中 `DefaultReactActivityDelegate` 构造参数不匹配的问题:恢复 2 参构造,移除当前 RN 版本不存在的 `fabricEnabled` 参数;
### 新增
- 新增 `patches/` 升级补丁集(`apply-patches.ps1` 覆盖 / `verify.ps1` 自检 / `PATCHES.md` 清单 / `files/` 定制文件 / `.gitignore`),固化上述修复,避免升级 RN/AGP 后重复踩坑;
- `Android构建指南.md` 新增第五章:升级适配与定制点清单(风险表 / packageName 说明 / 升级建议 / 补丁集);
### 优化
- `README.md` 包目录树同步 `react-native.config.js` 与 `patches/`;
- `template/package.json` 删除已迁移的 `react-native.packageName` 段并去除末尾换行;