import { LANGUAGE_KEY, pickLanguage } from './language.ts';
import { detectOs } from './os.ts';
import { sectionInView } from './section.ts';
import { THEME_KEY, toggleTheme } from './theme.ts';

/**
 * The only JavaScript the website ships (D1): two small inline scripts built from pure, tested
 * functions serialized with `toString()`, so there is a single copy of each rule.
 */

/**
 * The root page: goes to the visitor's language (D4), keeping the `#section` if there is one.
 * `root` is the site's root path with its trailing slash (`/` or `/barrendero/`).
 */
export function rootScript(root: string): string {
	return `(function(){var pick=${pickLanguage.toString()};var saved=null;try{saved=localStorage.getItem(${JSON.stringify(LANGUAGE_KEY)})}catch(e){}var langs=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];location.replace(${JSON.stringify(root)}+pick(langs,saved)+'/'+location.hash)})();`;
}

/**
 * Every language page, before it is painted:
 * - applies the theme chosen with the switch, if any (RF-WEB-6, D11), and marks <html> with
 *   `data-js` so the switch is shown only when it can work;
 * - marks the visitor's OS on <html> (D6);
 * - on the language selector, remembers the choice and keeps the section in view (D4): the one in
 *   the upper third of the window, or none at the top of the page;
 * - on the theme switch, goes to the other theme and remembers it only while it differs from the
 *   system's, keeping its accessible name in step with what it will do.
 */
export function pageScript(): string {
	const LANG = JSON.stringify(LANGUAGE_KEY);
	const THEME = JSON.stringify(THEME_KEY);
	return `(function(){
var detect=${detectOs.toString()};
var inView=${sectionInView.toString()};
var toggle=${toggleTheme.toString()};
var root=document.documentElement;
root.setAttribute('data-js','');
var chosen=null;try{chosen=localStorage.getItem(${THEME})}catch(e){}
if(chosen==='light'||chosen==='dark')root.setAttribute('data-theme',chosen);
var light=window.matchMedia('(prefers-color-scheme: light)');
function system(){return light.matches?'light':'dark'}
function label(){var b=document.querySelector('[data-theme-toggle]');if(!b)return;var now=root.getAttribute('data-theme')||system();b.setAttribute('aria-label',b.getAttribute(now==='dark'?'data-to-light':'data-to-dark'))}
document.addEventListener('DOMContentLoaded',label);
if(light.addEventListener)light.addEventListener('change',label);
var ua=navigator.userAgentData;
var os=detect(ua&&ua.platform||navigator.platform||'',navigator.userAgent||'');
if(os)root.setAttribute('data-os',os);
document.addEventListener('click',function(e){
var target=e.target&&e.target.closest?e.target:null;if(!target)return;
if(target.closest('[data-theme-toggle]')){
var next=toggle(root.getAttribute('data-theme'),system());
try{if(next.chosen)localStorage.setItem(${THEME},next.chosen);else localStorage.removeItem(${THEME})}catch(err){}
if(next.chosen)root.setAttribute('data-theme',next.chosen);else root.removeAttribute('data-theme');
label();return}
var a=target.closest('a[data-lang]');if(!a)return;
try{localStorage.setItem(${LANG},a.getAttribute('data-lang'))}catch(err){}
var sections=[].map.call(document.querySelectorAll('main section[id], main aside[id]'),function(el){return{id:el.id,top:el.getBoundingClientRect().top}});
var id=inView(sections,window.innerHeight/3);
a.setAttribute('href',a.getAttribute('href').split('#')[0]+(id?'#'+id:''))})})();`;
}

/** `rootScript` inside its <script> tag, for `{@html}` in the <svelte:head> of the root page. */
export function rootScriptTag(root: string): string {
	return `<script>${rootScript(root)}</script>`;
}

/** `pageScript` inside its <script> tag, for `{@html}` in the <svelte:head> of a language page. */
export function pageScriptTag(): string {
	return `<script>${pageScript()}</script>`;
}
