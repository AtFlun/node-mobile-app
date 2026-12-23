import * as NodeMobile from '@flun/nodejs-mobile-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, NativeModules, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { WebView } from 'react-native-webview';
import runtime from './mobileApp.runtime';

/**
 * 背景色解析,支持三种配置:
 *   - '#ffffff' / 'white' 等字符串:固定色
 *   - 'system':跟随系统(内部用默认浅/深色)
 *   - { light: '#fff', dark: '#000' }:按系统主题切换
 * @param {string|object} bg 背景色配置
 * @param {string|null|undefined} theme 当前系统主题
 * @returns {string} 解析后的颜色值
 */
const resolveBgColor = (bg: string | { light: string; dark: string }, theme: string | null | undefined): string => {
  if (typeof bg === 'object' && bg !== null)
    return (theme === 'dark' ? bg.dark : bg.light) || bg.light || '#ffffff';
  if (bg === 'system') return theme === 'dark' ? '#121212' : '#ffffff';
  return bg || '#ffffff';
};

/**
 * 从 deep link URL 提取快捷方式 path
 * 约定:node-mobile-app://shortcut/<id>,id 对应 runtime.appShortcuts[i].id
 * @param {string|null} url deep link URL
 * @returns {string|null} 匹配到的 path,无匹配返回 null
 */
const extractShortcutPath = (url: string | null): string | null => {
  if (!url) return null;
  const m = url.match(/^node-mobile-app:\/\/shortcut\/(.+)$/);
  if (!m) return null;
  let id = m[1];
  try { id = decodeURIComponent(id); } catch { /* 保持原样 */ }
  const sc = runtime.appShortcuts.find((s) => s.id === id);
  return sc ? sc.path : null;
};
/**
 * 应用根组件:启动 Node 服务,按消息切换 loading / 错误页 / WebView
 * >查看定义:@see {@link App}
 * @returns {JSX.Element} 当前状态对应的视图
 */
let cachedBaseUrl: string | null = null;
const ShortcutsMod = (NativeModules as any).DynamicShortcuts as any;

const App = () => {
  const systemTheme = useColorScheme(),
    [url, setUrl] = useState<string | null>(null), [failedReason, setFailedReason] = useState<string | null>(null),
    [showDetail, setShowDetail] = useState(false),
    baseUrlRef = useRef<string | null>(null), pendingPathRef = useRef<string | null>(null),
    styles = StyleSheet.create({
      fill: { flex: 1 },
      loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
      errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
      },
      errorTitle: { fontSize: 20, fontWeight: '600', marginBottom: 16, color: '#c00' },
      errorHint: { fontSize: 14, textAlign: 'center', color: '#888' },
      detailToggle: { fontSize: 13, marginTop: 24, color: '#06c' },
      detailText: {
        fontSize: 12,
        marginTop: 12,
        paddingHorizontal: 16,
        color: '#666',
        fontFamily: 'monospace',
        textAlign: 'center',
      },
    });
  useEffect(() => {
    NodeMobile.start('main.js');

    const listener = (msg: unknown) => {
      if (typeof msg !== 'string') return;
      if (msg.startsWith('Node started on ')) {
        const base = msg.slice('Node started on '.length).trim(),
          pending = pendingPathRef.current;
        baseUrlRef.current = base; cachedBaseUrl = base;
        pendingPathRef.current = null;
        setFailedReason(null);
        setUrl(pending ? base + pending : base);
      } else if (msg.startsWith('Node failed: ')) {
        const reason = msg.slice('Node failed: '.length).trim();
        setFailedReason(reason);
      }
    };

    NodeMobile.channel.addListener('message', listener);
    return () => { if (NodeMobile.channel && typeof NodeMobile.channel.removeListener === 'function') { NodeMobile.channel.removeListener('message', listener); } };
  }, []);

  // 监听快捷方式(deep link):冷启动用 getInitialURL,热启动用 url 事件
  useEffect(() => {
    Linking.getInitialURL().then((u) => {
      const p = extractShortcutPath(u);
      if (!p) return;
      const b = baseUrlRef.current || cachedBaseUrl; if (b) setUrl(b + p);
      else pendingPathRef.current = p;
    });
    const onUrl = (event: { url: string }) => {
      const p = extractShortcutPath(event.url);
      if (p) { const b = baseUrlRef.current || cachedBaseUrl; if (b) setUrl(b + p); else pendingPathRef.current = p; }
    };
    const sub = Linking.addEventListener('url', onUrl);
    return () => sub.remove();
  }, []);
  // 失败:显示错误页(用户看提示,开发者点开看详情)
  if (failedReason) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>应用启动失败</Text>
        <Text style={styles.errorHint}>请稍后重试,或联系应用发布者</Text>
        <Text
          style={styles.detailToggle}
          onPress={() => setShowDetail((v) => !v)}
        >
          {showDetail ? '▼ 收起详细信息' : '▶ 查看详细信息'}
        </Text>
        {showDetail && (
          <Text style={styles.detailText}>{failedReason}</Text>
        )}
      </View>
    );
  }

  // 尚未就绪:loading
  if (!url) {
    if (!runtime.showLoading) return <View style={styles.fill} />;
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
        <Text>{runtime.loadingText}</Text>
      </View>
    );
  }

  return (
    const onWebMessage = (e: any) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data || '{}');
        if (!msg || typeof msg.type !== 'string' || !ShortcutsMod) return;
        if (msg.type === 'shortcuts:set') ShortcutsMod.setShortcuts(msg.payload, () => {});
        else if (msg.type === 'shortcuts:remove') ShortcutsMod.removeShortcuts(msg.payload, () => {});
        else if (msg.type === 'shortcuts:pin') ShortcutsMod.pinShortcut(msg.id, msg.title, msg.path, () => {});
      } catch (e) { /* 忽略非JSON消息 */ }
    };
    const injectedShortcutBridge = `
      (function(){
        if (window.NativeShortcuts) return;
        window.NativeShortcuts = {
          set: function(list){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'shortcuts:set',payload:list})); },
          remove: function(ids){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'shortcuts:remove',payload:ids})); },
          pin: function(id,title,path){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'shortcuts:pin',id:id,title:title,path:path})); }
        };
      })();
    `;
    return (
    <WebView
      source={{ uri: url }}
      onMessage={onWebMessage}
      injectedJavaScript={injectedShortcutBridge}
      style={[styles.fill, { backgroundColor: resolveBgColor(runtime.webview.backgroundColor, systemTheme) }]}
      originWhitelist={['*']}
      javaScriptEnabled={runtime.webview.enableJavaScript}
      domStorageEnabled={runtime.webview.enableDomStorage}
      allowFileAccess={runtime.webview.allowFileAccess}
      allowUniversalAccessFromFileURLs={true}
      mixedContentMode={runtime.webview.mixedContentMode}
    />
  );
};

export { App };