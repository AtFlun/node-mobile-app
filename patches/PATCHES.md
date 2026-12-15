# 定制点补丁集 (patches)

升级 React Native / AGP 后,用本目录把定制重新应用到全新模板。

## 用法

    # 预演:只看会覆盖哪些文件,不写入
    pwsh patches\apply-patches.ps1 -DryRun
    # 真实覆盖到 template
    pwsh patches\apply-patches.ps1
    # 覆盖到指定目录
    pwsh patches\apply-patches.ps1 -Target D:\path\to\template

> 本补丁集是"整文件覆盖"式(比 unified diff 更抗升级漂移):files\ 下保存定制文件的完整当前版本,
> apply 脚本按相对路径覆盖回 template。升级后先 apply 再逐文件比对 RN 新模板差异。

## 定制点清单

| 文件(files\ 下) | 改了什么 | 为什么 | 脆弱度 | 对应版本 |
|---|---|---|---|---|
| react-native.config.js | 新增,声明 project.android.packageName | 包名可配置(变量),RN CLI 正则抓不到,显式喂给 autolinking | 低 | RN CLI |
| android\...\MainActivity.kt | Delegate 用 2 参,去掉 fabricEnabled | 本项目 RN 无 fabricEnabled 符号 | 中 | RN 0.89 |
| package.json | 删除 react-native.packageName 段 | 已挪到 react-native.config.js | 低 | - |
| android\app\build.gradle | packagingOptions / so / overrideLibcxx | native lib 打包、c++_shared 冲突 | 中高 | AGP 8/9 |
| android\build.gradle | Windows 支持、Gradle 9 providers.exec | 构建脚本兼容 | 中 | Gradle 9 |
| android\gradle.properties | reactNativeArchitectures=arm64-v8a,x86_64 | ABI 限制 | 低 | - |
| scripts\copy-files.js | mainDevDeps 版本同步 | 依赖版本对齐 | 中 | - |

## 升级复查步骤

1. react-native upgrade / 官方升级助手 生成新模板
2. pwsh patches\apply-patches.ps1 -DryRun 看覆盖清单
3. 对每个文件,比对"新模板 vs patches\files",手工合并 RN 模板变更与我们的定制
4. 需要时更新本目录 files\ 与清单
5. 清缓存重跑 test 验证

## 若要严格 unified .diff

拿到一份干净上游模板(upstream\)后,对每个文件:
    git diff --no-index upstream\MainActivity.kt template\...\MainActivity.kt > patches\MainActivity.kt.patch