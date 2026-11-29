import { LANGUAGE_KEY, pickLanguage } from './language.ts';
import { detectOs } from './os.ts';
import { sectionInView } from './section.ts';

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
 * Every language page: marks the visitor's OS on <html> (D6) and, when the language selector is
 * used, remembers the choice and keeps the section in view (D4): the one in the upper third of the
 * window, or none at the top of the page.
 */
export function pageScript(): string {
	return `(function(){var detect=${detectOs.toString()};var inView=${sectionInView.toString()};var ua=navigator.userAgentData;var os=detect(ua&&ua.platform||navigator.platform||'',navigator.userAgent||'');if(os)document.documentElement.setAttribute('data-os',os);document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-lang]');if(!a)return;try{localStorage.setItem(${JSON.stringify(LANGUAGE_KEY)},a.getAttribute('data-lang'))}catch(err){}var sections=[].map.call(document.querySelectorAll('main section[id], main aside[id]'),function(el){return{id:el.id,top:el.getBoundingClientRect().top}});var id=inView(sections,window.innerHeight/3);a.setAttribute('href',a.getAttribute('href').split('#')[0]+(id?'#'+id:''))})})();`;
}

/** `rootScript` inside its <script> tag, for `{@html}` in the <svelte:head> of the root page. */
export function rootScriptTag(root: string): string {
	return `<script>${rootScript(root)}</script>`;
}

/** `pageScript` inside its <script> tag, for `{@html}` in the <svelte:head> of a language page. */
export function pageScriptTag(): string {
	return `<script>${pageScript()}</script>`;
}
