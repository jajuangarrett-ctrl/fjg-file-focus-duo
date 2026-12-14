export class TAbstractFile { path=''; name=''; parent:any=null; }
export class TFolder extends TAbstractFile { children:any[]=[]; isRoot(){return !this.parent;} }
export class TFile extends TAbstractFile { basename=''; extension='md'; stat={ctime:1,mtime:1,size:10}; }
export const Platform={isMobile:true,isTablet:true,isPhone:false,isIosApp:true};
export class Notice { constructor(message:any){(window as any).notices.push(String(message));} }
export class Component {load(){} unload(){}}
export const setIcon=(el:HTMLElement,name:string)=>{
    // Production Obsidian renders nothing for an unregistered Lucide name.
    if (name === 'arrow-down-a-z') return;
    el.dataset.icon=name;
    el.replaceChildren(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
};
export class Modal {modalEl=document.createElement('div');app:any;contentEl=document.createElement('div');titleEl:any=document.createElement('div');constructor(app:any){this.app=app;}open(){(window as any).modals.push(this.constructor.name);if(['AllButtonsModal','LauncherModal','CurrentFileFolderModal'].includes(this.constructor.name)){this.modalEl.classList.add('modal');this.modalEl.append(this.titleEl,this.contentEl);if(this.constructor.name==='LauncherModal'){this.modalEl.setAttribute('role','dialog');this.modalEl.setAttribute('aria-label','Launcher');const close=document.createElement('button');close.textContent='Close';close.addEventListener('click',()=>this.close());this.modalEl.prepend(close);}document.body.appendChild(this.modalEl);(this as any).onOpen();}}close(){this.modalEl.remove();(this as any).onClose?.();}}
export class FuzzySuggestModal extends Modal {}
export class PluginSettingTab {}
export class Setting {}
export class Plugin {}
export class ItemView {}
export class FileView extends ItemView { file: TFile | null = null; }
export class WorkspaceMobileDrawer { collapse() {} }
export class Menu {
 items:any[]=[];
 addItem(fn:any){const item:any={setTitle(t:any){this.title=t;return this;},setIcon(){return this;},setDisabled(d:any){this.disabled=d;return this;},setChecked(){return this;},onClick(fn:any){this.run=fn;return this;}};fn(item);this.items.push(item);return this;}
 addSeparator(){return this;}
 showAtPosition(position:any){(window as any).lastMenu=this.items;(window as any).menuPosition=position;}
}
export const Keymap={isModEvent:(event:any)=>event?.ctrlKey||event?.metaKey};
export const MarkdownRenderer={render:async()=>{}};
export const requestUrl=async()=>{throw new Error('Network disabled in fixture');};
export const addIcon=()=>{};
export const normalizePath=(path:string)=>path.replace(/\/+/g,'/').replace(/^\//,'');
