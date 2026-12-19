# 变更日志
## [4.5.1] - 2026-12-19 21:50
### 修复
- 修复 node-v26.14.0 产物更新为 '26.15.0" 没有成功的问题;

## [4.5.0] - 2026-12-19 21:30
### 更新
- 原 node-v26.14.0 产物先更新为 '26.15.0" ,这个版本支持NDK29;
- 更新依赖包为最新;

## [4.4.2] - 2026-12-15 22:25
### 修复
- 修复 `patchAppConfig` 未替换 `react-native.config.js` 中 `packageName` 占位符的问题:4.4.1 将 packageName 迁至 `template/react-native.config.js` 后,补丁逻辑只替换了 build.gradle / manifest / strings.xml / MainActivity.kt 的包名,漏掉该文件,导致新架构 autolinking 生成的 `ReactNativeApplicationEntryPoint.java` 仍 import `com.example.app.BuildConfig`,Release 编译报「程序包 com.example.app 不存在」;现于 `patchAppConfig` 新增第 5 步,按配置的 appId 替换 `packageName`(替换串须用反引号模板字符串,单引号会导致 `${appId}` 不被插值而写入字面量);