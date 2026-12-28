/* S&I Collections */
class DCLogic{constructor(){this.props={};this.state={}}
setState(u){Object.assign(this.state,typeof u==='function'?u(this.state):u);this.__render&&this.__render()}}

class Component extends DCLogic {
state = { count: 0 };
renderVals() {
return { count: this.state.count, add: () => this.setState({ count: this.state.count + 1 }) };
}
}

(function(){
const tpl=document.getElementById('dc').content, root=document.getElementById('app');
let ids=0; const id=n=>n.__id||(n.__id=++ids);
const HOLE=/\{\{\s*([^}]+?)\s*\}\}/g, ONE=/^\{\{\s*([^}]+?)\s*\}\}$/;
const get=(s,p)=>p==='true'?true:p==='false'?false:p.split('.').reduce((o,k)=>o==null?o:o[k],s);
const fill=(t,s)=>t.replace(HOLE,(m,p)=>{const v=get(s,p);return v==null?'':v});
function build(node,s,path,list){
  if(node.nodeType===3){list.push({key:id(node)+path,text:fill(node.data,s)});return}
  if(node.nodeType!==1)return;
  const tag=node.localName;
  if(tag==='sc-if'){const m=node.getAttribute('value').match(ONE);if(m&&get(s,m[1]))node.childNodes.forEach(c=>build(c,s,path,list));return}
  if(tag==='sc-for'){const items=get(s,node.getAttribute('list').match(ONE)[1])||[],as=node.getAttribute('as');
    items.forEach((it,i)=>node.childNodes.forEach(c=>build(c,{...s,[as]:it},path+'.'+i,list)));return}
  const v={key:id(node)+path,tag,ns:node.namespaceURI,attrs:[],on:{},kids:[]};
  for(const a of node.attributes){
    const m=a.value.match(ONE);
    if(a.name.startsWith('on')&&m){let e=a.name.slice(2);if(e==='change')e='input';v.on[e]=get(s,m[1]);continue}
    if(a.name.startsWith('hint-'))continue;
    v.attrs.push([a.name,m?get(s,m[1]):fill(a.value,s)]);
  }
  node.childNodes.forEach(c=>build(c,s,path,v.kids));list.push(v);
}
function patch(parent,list){
  const old=new Map();parent.childNodes.forEach(n=>old.set(n.__k,n));
  const keep=new Set(list.map(v=>v.key));
  [...parent.childNodes].forEach(n=>{if(!keep.has(n.__k))n.remove()});
  list.forEach((v,i)=>{
    let el=old.get(v.key);
    if(!el){el=v.tag?document.createElementNS(v.ns,v.tag):document.createTextNode('');el.__k=v.key}
    if(v.tag){
      for(const [k,val] of v.attrs){
        if(k==='value'&&(v.tag==='input'||v.tag==='textarea')){if(el.value!==String(val??''))el.value=val??''}
        else if(el.getAttribute(k)!==String(val))el.setAttribute(k,val);
      }
      el.__h=el.__h||{};
      for(const e in v.on){if(!(e in el.__h))el.addEventListener(e,ev=>el.__h[e]&&el.__h[e](ev));el.__h[e]=v.on[e]}
      patch(el,v.kids);
    }else if(el.data!==v.text)el.data=v.text;
    if(parent.childNodes[i]!==el)parent.insertBefore(el,parent.childNodes[i]||null);
  });
}
const c=new Component();
c.__render=()=>{const vals=c.renderVals(),list=[];tpl.childNodes.forEach(n=>build(n,vals,'',list));patch(root,list)};
c.__render();c.componentDidMount&&c.componentDidMount();
})();
