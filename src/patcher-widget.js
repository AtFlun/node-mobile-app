import path from 'path';
import fs from 'fs';

const DEF={label:'快捷方式',description:'快捷跳转小部件',minWidth:110,minHeight:40,resizeMode:'horizontal',widgetCategory:'home_screen'};
const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function writeIfChanged(f,c){try{if(fs.existsSync(f)&&fs.readFileSync(f,'utf8')===c)return false;fs.writeFileSync(f,c,'utf8');return true;}catch(e){return false;}}

function resolve(cfg){
  const w=(cfg&&cfg.appWidget)||{};
  if(w.enabled===false)return null;
  const src=(Array.isArray(w.items)&&w.items.length)?w.items:(cfg.appShortcuts||[]);
  const items=src.slice(0,4).map((it,i)=>({id:it.id||('item_'+i),label:it.title||it.label||('快捷方式 '+(i+1)),path:it.path||'/'}));
  return {label:w.label||DEF.label,description:w.description||DEF.description,minWidth:w.minWidth||DEF.minWidth,minHeight:w.minHeight||DEF.minHeight,resizeMode:w.resizeMode||DEF.resizeMode,widgetCategory:w.widgetCategory||DEF.widgetCategory,items};
}
const infoXml=w=>['<?xml version="1.0" encoding="utf-8"?>',
  '<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"',
  `    android:minWidth="${w.minWidth}dp"`,`    android:minHeight="${w.minHeight}dp"`,
  '    android:updatePeriodMillis="0"','    android:initialLayout="@layout/widget_shortcuts"',
  `    android:resizeMode="${esc(w.resizeMode)}"`,`    android:widgetCategory="${esc(w.widgetCategory)}"`,
  '    android:label="@string/widget_label"','    android:description="@string/widget_desc" />',''].join('\n');
function patchStrings(resDir,w){
  const f=path.join(resDir,'values','strings.xml'); if(!fs.existsSync(f))return;
  let c=fs.readFileSync(f,'utf8');
  c=c.replace(/^[ \t]*<string name="widget_(?:label|desc|item_\d+_(?:label|path))">[^<]*<\/string>[ \t]*\r?\n/gm,'');
  const L=[`    <string name="widget_label">${esc(w.label)}</string>`,`    <string name="widget_desc">${esc(w.description)}</string>`];
  for(let i=0;i<4;i++){const it=w.items[i];L.push(`    <string name="widget_item_${i}_label">${esc(it?it.label:'')}</string>`);L.push(`    <string name="widget_item_${i}_path">${esc(it?it.path:'')}</string>`);}
  if(c.includes('</resources>'))c=c.replace('</resources>',L.join('\n')+'\n</resources>');
  writeIfChanged(f,c);
}
function patchReceiver(mf){
  if(!fs.existsSync(mf))return; let c=fs.readFileSync(mf,'utf8');
  if(c.includes('.ShortcutsWidget'))return;
  const r=['<receiver android:name=".ShortcutsWidget" android:exported="true">',
    '<intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>',
    '<meta-data android:name="android.appwidget.provider" android:resource="@xml/shortcuts_widget_info" /></receiver>'].join('\n      ');
  if(c.includes('</application>')){c=c.replace('</application>','      '+r+'\n  </application>');writeIfChanged(mf,c);}
}
export function patchAndroidWidget(buildDir,cfg){
  const w=resolve(cfg);
  const main=path.join(buildDir,'android','app','src','main');
  const resDir=path.join(main,'res'),xmlDir=path.join(resDir,'xml'),mf=path.join(main,'AndroidManifest.xml');
  if(!w){console.log('    · Android 小部件:已禁用');return;}
  writeIfChanged(path.join(xmlDir,'shortcuts_widget_info.xml'),infoXml(w));
  patchStrings(resDir,w); patchReceiver(mf);
  console.log('    ✓ Android 小部件:'+w.items.length+' 项 · "'+w.label+'"');
}
export default patchAndroidWidget;