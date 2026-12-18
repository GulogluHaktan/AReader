import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { log } from '../log';
import { CONVERT_JS, PDFJS_MAIN, PDFJS_WORKER } from './sources';

export interface Converted {
  title: string;
  html: string;
  pages: number;
}

type Pending = {
  resolve: (c: Converted) => void;
  reject: (e: Error) => void;
  onProgress?: (page: number, total: number) => void;
};

let host: { run: (b64: string, id: number) => void } | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let readyWaiters: Array<() => void> = [];
let isReady = false;
let engineFatal = '';

/** Convert base64 PDF bytes into reflowable HTML, fully on-device (pdf.js in a hidden WebView). */
export async function convertPdfBase64(
  b64: string,
  onProgress?: (page: number, total: number) => void,
): Promise<Converted> {
  if (!isReady) {
    log('pdf', 'waiting for converter engine');
    const ok = await new Promise<boolean>((r) => {
      const t = setTimeout(() => r(false), 25000);
      readyWaiters.push(() => {
        clearTimeout(t);
        r(true);
      });
    });
    if (!ok) {
      log('pdf', 'converter engine never started (WebView could not run pdf.js)');
      throw new Error('PDF engine did not start. Update "Android System WebView" in the Play Store, restart the app and try again.');
    }
  }
  if (engineFatal) throw new Error(engineFatal);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    let watchdog: any;
    const arm = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        pending.delete(id);
        log('pdf', `converter stalled (no progress for 90s)`);
        reject(new Error('PDF conversion stalled'));
      }, 90000);
    };
    arm();
    pending.set(id, {
      resolve: (c) => (clearTimeout(watchdog), resolve(c)),
      reject: (e) => (clearTimeout(watchdog), reject(e)),
      onProgress: (p, t) => (arm(), onProgress?.(p, t)),
    });
    host!.run(b64, id);
  });
}

const esc = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1');

export function PdfConverterHost() {
  const ref = useRef<any>(null);

  const html = useMemo(
    () => `<!doctype html><html><body><script>(function(){var p=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));};window.onerror=function(m,s,l){p({log:'js error: '+m+' @'+l});};var m=navigator.userAgent.match(/Chrome\\/(\\d+)/);window.__chrome=m?parseInt(m[1],10):0;p({log:'boot, WebView Chrome/'+window.__chrome});})();</script><script>${esc(PDFJS_MAIN)}</script><script>${esc(CONVERT_JS)}</script>
<script>
(function(){
  var post=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));};
  window.addEventListener('unhandledrejection',function(e){post({log:'rejection: '+(e.reason&&e.reason.message||e.reason)});});
  if(typeof pdfjsLib==='undefined'||typeof convertPdf==='undefined'){post({fatal:'The PDF engine could not run on this phone (Android System WebView '+window.__chrome+' is probably too old). Update "Android System WebView" in the Play Store, then try again.'});return;}
  var WORKER=${JSON.stringify(PDFJS_WORKER).replace(/<\//g, '<\\/')};
  pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([WORKER],{type:'application/javascript'}));
  window.__convert=async function(id,b64){
    try{
      var bin=atob(b64),n=bin.length,bytes=new Uint8Array(n);
      for(var i=0;i<n;i++)bytes[i]=bin.charCodeAt(i);
      var r=await convertPdf(pdfjsLib,bytes,function(p,t){post({id:id,progress:[p,t]});});
      post({id:id,done:r});
    }catch(e){post({id:id,error:String(e&&e.message||e)});}
  };
  post({ready:true});
})();
</script></body></html>`,
    [],
  );

  useEffect(() => {
    host = {
      run: (b64, id) =>
        ref.current?.injectJavaScript(`window.__convert(${id}, ${JSON.stringify(b64)}); true;`),
    };
    return () => {
      host = null;
      isReady = false;
    };
  }, []);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: 64, height: 64, opacity: 0.02, overflow: 'hidden' }}>
    <WebView
      ref={ref}
      source={{ html, baseUrl: 'https://localhost/' }}
      originWhitelist={['*']}
      javaScriptEnabled
      onLoadEnd={() => log('pdf-js', 'engine page loaded')}
      androidLayerType="hardware"
      onError={(e: any) => log('pdf-js', 'WebView error', e?.nativeEvent?.description)}
      style={{ width: 300, height: 300 }}
      onMessage={(e: any) => {
        const m = JSON.parse(e.nativeEvent.data);
        if (m.log) return log('pdf-js', m.log);
        if (m.fatal) {
          engineFatal = m.fatal;
          log('pdf-js', `fatal: ${m.fatal}`);
          readyWaiters.forEach((f) => f());
          readyWaiters = [];
          return;
        }
        if (m.error && !pending.has(m.id)) log('pdf-js', 'error ' + m.error);
        if (m.ready) {
          isReady = true;
          readyWaiters.forEach((f) => f());
          readyWaiters = [];
          return;
        }
        const p = pending.get(m.id);
        if (!p) return;
        if (m.progress) p.onProgress?.(m.progress[0], m.progress[1]);
        else if (m.done) {
          pending.delete(m.id);
          p.resolve(m.done);
        } else if (m.error) {
          log('pdf-js', `convert error: ${m.error}`);
          pending.delete(m.id);
          p.reject(new Error(m.error));
        }
      }}
    />
    </View>
  );
}
