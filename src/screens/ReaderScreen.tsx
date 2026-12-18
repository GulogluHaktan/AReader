import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { cleanPaperHtml, fetchFullText, pdfCandidates } from '../api/papers';
import { log, setWebviewVersion } from '../log';
import { fetchAsDataUrl } from '../api/images';
import { Btn, Loading } from '../components/common';
import { addReadingSeconds, addToLibrary, getLibraryEntry, getOffline, markFinished, saveOffline, setProgress } from '../db';
import { convertFromUrl, wrapHtml } from '../pdf/fetchPdf';
import { palettes, serif, ThemeName, useSettings } from '../settings';

type Mode = 'loading' | 'html' | 'none';
interface TocItem { i: number; level: number; text: string }
const FINISH_AT = 0.96;

/** Reading styles tuned for a phone: single column, left-aligned, generous leading, scrollable equations/tables. */
function css(theme: ThemeName, fontSize: number) {
  const c = palettes[theme];
  return `
  *{box-sizing:border-box}
  html,body{background:${c.bg}!important;color:${c.text}!important;width:100%!important;max-width:100%!important;overflow-x:hidden;-webkit-text-size-adjust:100%}
  body{font-family:Georgia,'Noto Serif',serif!important;font-size:${fontSize}px!important;line-height:1.72!important;
       margin:0 auto!important;padding:20px 20px 120px!important;overflow-wrap:break-word;hyphens:auto}
  body *{font-family:inherit!important;max-width:100%;color:inherit!important;background:transparent!important;
         text-align:left!important;float:none!important;position:static!important;text-indent:0!important}
  body math,body math *,body code,body pre,body .ltx_font_typewriter{font-family:'Noto Sans Math','STIX Two Math',ui-monospace,monospace!important}
  p,.ltx_p,dd{font-size:1em!important;line-height:inherit!important;margin:0 0 1.05em!important}
  li{margin:0 0 .5em!important;line-height:inherit!important}
  ul,ol{padding-left:1.3em!important;margin:0 0 1em!important}
  /* LaTeXML lists: bullet/number tag and body are separate blocks — keep them on one line */
  ul.ltx_itemize,ol.ltx_enumerate,ul.ltx_itemize>li,ol.ltx_enumerate>li{list-style:none!important}
  ul.ltx_itemize,ol.ltx_enumerate{padding-left:.2em!important}
  li.ltx_item{display:flex!important;gap:.6em;align-items:baseline}
  li.ltx_item>.ltx_tag{flex:none;margin:0!important;opacity:.8}
  li.ltx_item>.ltx_para,li.ltx_item>div{flex:1;min-width:0}
  li.ltx_item .ltx_p:last-child{margin-bottom:0!important}
  a,a *,.ltx_cite,.ltx_cite *{color:${c.accent}!important;text-decoration:none;font-style:normal!important}
  sup,sub{line-height:0}
  /* headings: sans, bold, clear hierarchy */
  h1,h2,h3,h4,h5,h6,.ltx_title{font-family:system-ui,Roboto,sans-serif!important;line-height:1.28!important;font-weight:700!important;letter-spacing:-.01em}
  h1,.ltx_title_document{font-size:1.5em!important;margin:.3em 0 .9em!important;letter-spacing:-.02em}
  h2,.ltx_title_section,.ltx_title_appendix,.ltx_title_bibliography{font-size:1.28em!important;margin:2em 0 .6em!important;padding-top:.7em;border-top:1px solid ${c.border}}
  h3,.ltx_title_subsection{font-size:1.1em!important;margin:1.6em 0 .5em!important}
  h4,h5,.ltx_title_subsubsection,.ltx_title_paragraph{font-size:1em!important;margin:1.3em 0 .4em!important;opacity:.9}
  .ltx_tag{margin-right:.5em;opacity:.6}
  /* abstract card */
  .ltx_abstract{background:${c.card}!important;border-radius:14px;padding:14px 16px;margin:1.2em 0 1.6em!important;border:1px solid ${c.border}}
  .ltx_abstract p{font-size:.95em!important;margin:0!important}
  .ltx_abstract .ltx_title,.ltx_title_abstract{font-size:.72em!important;letter-spacing:.12em;text-transform:uppercase;margin:0 0 .5em!important;padding:0!important;border:0!important;opacity:.7;color:${c.accent}!important}
  /* figures, tables, equations */
  figure,.ltx_figure,.ltx_table{margin:1.4em 0!important;text-align:center!important;overflow-x:auto;display:block}
  img,svg,canvas{max-width:100%!important;height:auto!important}
  img{background:#fff!important;border-radius:8px}
  img.ar-big{display:block;margin:0 auto}
  img.ar-sm{display:inline-block!important;vertical-align:middle;margin:0 .15em!important;background:#fff!important;border-radius:3px;padding:1px 2px}
  svg.ltx_picture{background:#fff;border-radius:8px}
  .ltx_flex_figure{display:flex!important;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:10px}
  .ltx_flex_cell{flex:1 1 42%!important;min-width:140px;width:auto!important;margin:0!important}
  .ltx_flex_break{display:none!important}
  .ltx_figure img,.ltx_flex_cell img{margin:0 auto}
  figcaption,.ltx_caption,p.cap{font-size:.82em!important;line-height:1.5!important;opacity:.75;margin-top:.6em!important;text-align:left!important}
  /* tables wrap to fit the screen; the figure container scrolls sideways only if still too wide */
  figure.ltx_table,.ltx_table,.ltx_block.ltx_align_center{overflow-x:auto}
  table,.ltx_tabular{display:table!important;border-collapse:collapse;font-size:.76em;width:100%!important;max-width:100%;table-layout:auto;white-space:normal!important}
  tr{display:table-row!important} td,th{display:table-cell!important}
  td,th{border-bottom:1px solid ${c.border};padding:5px 8px;white-space:normal!important;vertical-align:top;text-align:left!important}
  th{font-weight:700}
  math[display=block],.ltx_equation,.ltx_equationgroup,.ltx_eqn_table{display:block;overflow-x:auto;overflow-y:hidden;padding:.35em 0;text-align:center!important}
  .ltx_eqn_cell{white-space:nowrap}
  blockquote{border-left:3px solid ${c.accent};margin:1em 0;padding-left:14px;opacity:.9}
  pre{overflow-x:auto;font-size:.8em}
  .ltx_bibliography,.ltx_biblist,.ltx_bibitem,p.ref{font-size:.8em!important;line-height:1.5!important}
  .ltx_bibitem,p.ref{margin:0 0 .7em!important}
  p.ref{opacity:.9}
  /* chrome we never want */
  header,nav,footer,dialog,.ltx_page_header,.ltx_page_footer,.ltx_role_footnotemark,.ltx_authors,.ltx_dates,.ltx_role_email,
  .arxiv-html-site-chrome,.ar5iv-footer,.package-alerts,#header,.ltx_pagination,.ltx_ERROR,.ltx_listing_data{display:none!important}
  `;
}

const bridge = (initialCss: string, restore: number, proxy: boolean) => `
(function(){
  if (window.__ar) return; window.__ar = true;
  var st = document.createElement('style'); st.id='ar-style'; st.textContent = ${JSON.stringify(initialCss)};
  document.head.appendChild(st);
  var m = document.createElement('meta'); m.name='viewport'; m.content='width=device-width,initial-scale=1';
  document.head.appendChild(m);
  var post=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));};
  // small images (icons, inline glyphs) stay inline; real figures become centred blocks
  [].forEach.call(document.images,function(im){
    function cls(){ var w=parseInt(im.getAttribute('width'))||im.naturalWidth||0;
      if(!w) return; im.classList.toggle('ar-sm', w<90); im.classList.toggle('ar-big', w>=90); }
    cls(); im.addEventListener('load',cls);
  });
  window.__setCss = function(c){ document.getElementById('ar-style').textContent = c; };

  // images: report broken ones (or all, in proxy mode) so the app can fetch them itself
  var __rep={};
  function report(l){ var o=l.filter(function(u){ if(!u||__rep[u]||u.indexOf('data:')===0) return false; __rep[u]=1; return true; }); if(o.length) post({imgs:o}); }
  window.__fixImg=function(u,d){ [].forEach.call(document.images,function(im){ if(im.src===u){ im.removeAttribute('srcset'); im.src=d; } }); };
  if(${proxy}){ report([].map.call(document.images,function(i){return i.src;})); }
  [].forEach.call(document.images,function(im){ im.addEventListener('error',function(){ report([im.src]); }); });
  window.addEventListener('load',function(){ setTimeout(function(){
    report([].filter.call(document.images,function(i){return i.complete&&i.naturalWidth===0;}).map(function(i){return i.src;}));
  },800); });
  post({ua:navigator.userAgent});

  // table of contents
  var hs=[].slice.call(document.querySelectorAll('h1,h2,h3,h4,h6.ltx_title_abstract')).filter(function(h){return h.textContent.trim().length>0;});
  var toc=[];
  hs.forEach(function(h,idx){
    h.setAttribute('data-ar',idx);
    var tag=h.querySelector('.ltx_tag'), t;
    if(tag){ var tt=tag.textContent.trim(); t=tt+' '+h.textContent.replace(tag.textContent,'').trim(); } else t=h.textContent.trim();
    t=t.replace(/\\s+/g,' ');
    var lv=h.tagName==='H1'?0:h.tagName==='H2'||h.tagName==='H6'?1:h.tagName==='H3'?2:3;
    toc.push({i:idx,level:lv,text:t});
  });
  post({toc:toc});
  window.__jump=function(i){var e=document.querySelector('[data-ar="'+i+'"]'); if(e) window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-12);};

  function ratio(){ var h=document.documentElement.scrollHeight-window.innerHeight; return h>window.innerHeight?Math.min(1,window.scrollY/h):0; }
  function active(){ var a=-1; for(var k=0;k<hs.length;k++){ if(hs[k].getBoundingClientRect().top<140) a=k; else break; } return a; }
  var t=null;
  window.addEventListener('scroll', function(){
    if (t) return;
    t=setTimeout(function(){ t=null; post({p:ratio(),a:active()}); }, 250);
  }, {passive:true});
  // Resume: re-apply the saved position while the page is still growing (late images), until the reader scrolls by hand.
  var moved=false, target=${restore};
  ['touchstart','wheel','keydown','mousedown'].forEach(function(ev){ window.addEventListener(ev,function(){ moved=true; },{passive:true}); });
  function restore(){ if(moved||!target) return; var h=document.documentElement.scrollHeight-window.innerHeight; if(h>0) window.scrollTo(0, target*h); }
  [].forEach.call(document.images,function(im){ if(!im.complete) im.addEventListener('load',restore); });
  [150,400,800,1500,2500].forEach(function(ms){ setTimeout(restore,ms); });
  window.addEventListener('load', function(){ setTimeout(restore, 350); });
})(); true;`;

const QUICK: [string, RegExp][] = [
  ['Abstract', /^(\d+\.?\s*)?abstract/i],
  ['Intro', /introduction/i],
  ['Related', /related|background|prior work|preliminar/i],
  ['Method', /method|approach|model|architecture|framework|proposed|algorithm|design/i],
  ['Experiments', /experiment|evaluation|setup|implementation|dataset/i],
  ['Results', /result|analysis|ablation|findings/i],
  ['Discussion', /discussion|limitation/i],
  ['Conclusion', /conclusion|summary|future work/i],
  ['References', /reference|bibliograph/i],
];

export default function ReaderScreen({ route, navigation }: any) {
  const { colors, theme, fontSize, proxyImages, update } = useSettings();
  const paper = route.params.paper;
  const [mode, setMode] = useState<Mode>('loading');
  const [status, setStatus] = useState('Opening…');
  const [failure, setFailure] = useState('');
  const [src, setSrc] = useState<{ html: string; baseUrl: string } | null>(null);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [panel, setPanel] = useState(false);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [active, setActive] = useState(-1);
  const [progress, setProg] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [done, setDone] = useState(false);
  const finishedRef = useRef(false);
  const web = useRef<any>(null);
  const lastSaved = useRef(0);
  const [webview, setWebview] = useState(0);
  const [bannerOff, setBannerOff] = useState(false);
  const settingsWebview = useRef<string | undefined>(undefined);
  settingsWebview.current = useSettings().webview;
  const repaired = useRef(new Set<string>());

  // Re-fetch images the WebView could not load, using the app's own network stack.
  const repairImages = useCallback(async (urls: string[]) => {
    const queue = urls.filter((u) => !repaired.current.has(u)).slice(0, 80);
    queue.forEach((u) => repaired.current.add(u));
    const worker = async () => {
      for (let u = queue.shift(); u; u = queue.shift()) {
        try {
          const data = await fetchAsDataUrl(u);
          web.current?.injectJavaScript(`window.__fixImg(${JSON.stringify(u)}, ${JSON.stringify(data)}); true;`);
        } catch (e) {
          log('image', `repair failed ${u.slice(0, 90)}`, e);
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }, []);
  const slide = useRef(new Animated.Value(0)).current;
  const lastActive = useRef(Date.now());
  const loadedAt = useRef(0);
  const nearEnd = useRef(0);
  const modeRef = useRef<Mode>('loading');
  modeRef.current = mode;

  // Reading-time tracking: count 10s ticks while the paper is open, the app is in front and the user is active.
  useEffect(() => {
    const id = setInterval(() => {
      if (
        modeRef.current === 'html' &&
        AppState.currentState === 'active' &&
        navigation.isFocused() &&
        Date.now() - lastActive.current < 90000
      ) {
        addReadingSeconds(paper.id, 10);
      }
    }, 10000);
    return () => clearInterval(id);
  }, [paper.id, navigation]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await addToLibrary(paper);
      const entry = await getLibraryEntry(paper.id);
      finishedRef.current = entry?.status === 'finished';
      setStartAt(entry && entry.progress < FINISH_AT ? entry.progress : 0);
      setProg(entry?.progress ?? 0);

      let text = await getOffline(paper.id);
      if (!text && paper.arxivId) {
        setStatus('Fetching paper…');
        try {
          const t = await fetchFullText(paper.arxivId);
          if (t) {
            await saveOffline(paper.id, t.html, t.baseUrl);
            text = t;
          }
        } catch (e) {
          log('reader', `full text failed for ${paper.arxivId}`, e);
        }
      }
      if (!text && !cancelled) {
        setStatus('Looking for a free PDF…');
        let lastErr = '';
        for (const url of await pdfCandidates(paper)) {
          if (cancelled) return;
          try {
            const out = await convertFromUrl(url, setStatus);
            const html = wrapHtml(paper.title, out.html);
            await saveOffline(paper.id, html, '');
            text = { html, baseUrl: '' };
            break;
          } catch (e: any) {
            lastErr = e?.message ?? String(e);
            log('reader', `PDF candidate failed ${url}`, e);
          }
        }
        if (!text) setFailure(lastErr);
      }
      if (cancelled) return;
      if (text) {
        let base = text.baseUrl || 'https://localhost/';
        // Earlier builds cached arxiv.org/html/<id>/ with a trailing slash, which breaks relative image paths.
        if (/^https:\/\/arxiv\.org\/html\/[^/]+\/$/.test(base)) base = base.slice(0, -1);
        setSrc({ html: cleanPaperHtml(text.html), baseUrl: base });
        loadedAt.current = Date.now();
        setMode('html');
      } else setMode('none');
    })();
    return () => {
      cancelled = true;
    };
  }, [paper]);

  useEffect(() => {
    navigation.setOptions({
      title: '',
      headerRight: () => (
        <View style={{ flexDirection: 'row', gap: 20, alignItems: 'center' }}>
          <Pressable onPress={() => setPanel((p) => !p)} hitSlop={10}>
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 18 }}>Aa</Text>
          </Pressable>
          <Pressable onPress={() => toggleDrawer(true)} hitSlop={10}>
            <Ionicons name="list" size={26} color={colors.accent} />
          </Pressable>
        </View>
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, colors.accent]);

  useEffect(() => {
    web.current?.injectJavaScript(`window.__setCss && window.__setCss(${JSON.stringify(css(theme, fontSize))}); true;`);
  }, [theme, fontSize]);

  const toggleDrawer = (open: boolean) => {
    if (open) setDrawer(true);
    Animated.timing(slide, { toValue: open ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(
      () => !open && setDrawer(false),
    );
  };

  const jump = (i: number) => {
    lastActive.current = Date.now();
    web.current?.injectJavaScript(`window.__jump(${i}); true;`);
    toggleDrawer(false);
  };

  const finish = useCallback(async () => {
    finishedRef.current = true;
    await markFinished(paper.id);
    setDone(true);
  }, [paper.id]);

  const onMessage = useCallback(
    (e: any) => {
      lastActive.current = Date.now();
      let m: any;
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.toc) return setToc(m.toc);
      if (m.ua) {
        const v = String(m.ua).match(/Chrome\/(\d+)/)?.[1];
        if (v) {
          setWebview(parseInt(v, 10));
          setWebviewVersion(v);
          if (settingsWebview.current !== v) update({ webview: v });
        }
        return;
      }
      if (m.imgs) {
        log('image', `${(m.imgs as string[]).length} image(s) failed in WebView, re-fetching`);
        return repairImages(m.imgs as string[]);
      }
      if (typeof m.a === 'number') setActive(m.a);
      if (typeof m.p === 'number') {
        setProg(m.p);
        if (Math.abs(m.p - lastSaved.current) > 0.01) {
          lastSaved.current = m.p;
          if (!finishedRef.current) setProgress(paper.id, m.p);
        }
        // Finish only after the page has settled and two consecutive scroll reports are at the very end.
        if (m.p >= FINISH_AT && Date.now() - loadedAt.current > 5000) nearEnd.current += 1;
        else nearEnd.current = 0;
        if (nearEnd.current >= 2 && !finishedRef.current) finish();
      }
    },
    [paper.id, finish],
  );

  const injected = useMemo(
    () => (startAt === null ? '' : bridge(css(theme, fontSize), startAt, proxyImages)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startAt],
  );

  const quick = useMemo(() => {
    const top = toc.filter((t) => t.level >= 1 && t.level <= 2);
    const out: { label: string; i: number }[] = [];
    for (const [label, re] of QUICK) {
      const hit = top.find((t) => re.test(t.text));
      if (hit && !out.some((o) => o.i === hit.i)) out.push({ label, i: hit.i });
    }
    return out;
  }, [toc]);

  const tx = slide.interpolate({ inputRange: [0, 1], outputRange: [340, 0] });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <View style={{ height: 3, backgroundColor: colors.border }}>
        <View style={{ height: 3, width: `${Math.round(progress * 100)}%`, backgroundColor: colors.accent }} />
      </View>

      {webview > 0 && webview < 109 && !bannerOff && (
        <Pressable onPress={() => setBannerOff(true)} style={{ backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: colors.onAccent, fontSize: 13, lineHeight: 18 }}>
            Your Android System WebView (v{webview}) is too old to draw equations. Update it in the Play Store. Tap to dismiss.
          </Text>
        </Pressable>
      )}
      {mode === 'loading' || startAt === null ? (
        <Loading text={status} />
      ) : mode === 'html' && src ? (
        <WebView
          ref={web}
          originWhitelist={['*']}
          source={{ html: src.html, baseUrl: src.baseUrl }}
          injectedJavaScript={injected}
          onMessage={onMessage}
          onError={(e: any) => log('reader', 'WebView error', e?.nativeEvent?.description)}
          onHttpError={(e: any) => log('reader', `WebView HTTP ${e?.nativeEvent?.statusCode} ${String(e?.nativeEvent?.url).slice(0, 90)}`)}
          style={{ backgroundColor: colors.bg }}
          setSupportMultipleWindows={false}
          mixedContentMode="always"
          onShouldStartLoadWithRequest={(r: any) => {
            if (r.url === 'about:blank' || r.url.startsWith('data:')) return true;
            if (r.url.startsWith(src.baseUrl) && !r.url.includes('#')) return true;
            if (r.url.includes('#')) return true; // in-page anchors (citations, footnotes)
            if (/^https?:/.test(r.url) && r.navigationType === 'click') {
              Linking.openURL(r.url);
              return false;
            }
            return true;
          }}
        />
      ) : (
        <View style={s.center}>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 20, fontWeight: '800', marginBottom: 8 }}>
            Can't open this one
          </Text>
          <Text style={{ color: colors.sub, textAlign: 'center', marginBottom: 18, lineHeight: 21 }}>
            No free full text could be opened{failure ? ` (${failure})` : ''}.{'\n\n'}If you have the PDF, add it from Library → +
            and aReader will convert it.
          </Text>
          {paper.doi && <Btn label="Open publisher page" onPress={() => Linking.openURL(`https://doi.org/${paper.doi}`)} />}
        </View>
      )}

      {panel && (
        <View style={[s.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={s.row}>
            {(['light', 'sepia', 'dark'] as ThemeName[]).map((t) => (
              <Pressable
                key={t}
                onPress={() => update({ theme: t })}
                style={[s.swatch, { backgroundColor: palettes[t].bg, borderColor: theme === t ? colors.accent : colors.border }]}
              >
                <Text style={{ color: palettes[t].text, fontSize: 12, fontWeight: '700' }}>{t}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[s.row, { marginTop: 12, justifyContent: 'center' }]}>
            <Btn label="A−" kind="ghost" onPress={() => update({ fontSize: Math.max(13, fontSize - 1) })} />
            <Text style={{ color: colors.text, width: 56, textAlign: 'center', fontWeight: '700' }}>{fontSize}px</Text>
            <Btn label="A+" kind="ghost" onPress={() => update({ fontSize: Math.min(30, fontSize + 1) })} />
          </View>
        </View>
      )}

      {drawer && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)', opacity: slide }]}>
            <Pressable style={{ flex: 1 }} onPress={() => toggleDrawer(false)} />
          </Animated.View>
          <Animated.View style={[s.drawer, { backgroundColor: colors.card, borderLeftColor: colors.border, transform: [{ translateX: tx }] }]}>
            <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
              <Text style={{ color: colors.text, fontFamily: serif, fontSize: 22, fontWeight: '800', padding: 18, paddingBottom: 10 }}>
                Contents
              </Text>
              {quick.length > 0 && (
                <View style={s.quick}>
                  {quick.map((q) => (
                    <Pressable key={q.i} onPress={() => jump(q.i)} style={[s.qchip, { backgroundColor: colors.accent }]}>
                      <Text style={{ color: colors.onAccent, fontWeight: '700', fontSize: 13 }}>{q.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
                {toc.filter((t) => t.level > 0).map((t) => (
                  <Pressable
                    key={t.i}
                    onPress={() => jump(t.i)}
                    style={[s.item, { paddingLeft: 18 + (t.level - 1) * 16 }, active === t.i && { backgroundColor: colors.bg }]}
                  >
                    {active === t.i && <View style={[s.dot, { backgroundColor: colors.accent }]} />}
                    <Text
                      numberOfLines={2}
                      style={{ color: active === t.i ? colors.accent : colors.text, fontSize: t.level === 1 ? 15 : 14, fontWeight: t.level === 1 ? '700' : '500', flex: 1 }}
                    >
                      {t.text}
                    </Text>
                  </Pressable>
                ))}
                {toc.length === 0 && <Text style={{ color: colors.sub, padding: 18 }}>No sections detected in this paper.</Text>}
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        </View>
      )}

      {done && !drawer && (
        <View style={[s.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontFamily: serif, fontWeight: '800', fontSize: 20 }}>You finished it 🎉</Text>
          <Text style={{ color: colors.sub, marginVertical: 6 }}>Want to read something similar?</Text>
          <View style={[s.row, { marginTop: 6 }]}>
            <Btn flex label="Similar papers" onPress={() => navigation.replace('Similar', { paper })} />
            <Btn flex label="Later" kind="ghost" onPress={() => setDone(false)} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  panel: { position: 'absolute', top: 6, left: 16, right: 16, padding: 14, borderRadius: 16, borderWidth: 1 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  swatch: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 2, alignItems: 'center' },
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 22, paddingBottom: 30, borderTopWidth: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  drawer: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '82%', maxWidth: 340, borderLeftWidth: 1 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18, paddingBottom: 14 },
  qchip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingRight: 16, gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
