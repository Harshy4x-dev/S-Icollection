/* S&I Collections */
class DCLogic{constructor(){this.props={};this.state={}}
setState(u){Object.assign(this.state,typeof u==='function'?u(this.state):u);this.__render&&this.__render()}}

class Component extends DCLogic {
state = { cart: {}, filter: 'All', open: false, ordered: false, view: null };
renderVals() {
const names = ["Ceramic Cup", "Link Chain", "Classic Watch", "Tote Bag", "Travel Tumbler", "Rope Chain", "Slim Watch", "Crossbody Bag"];
const { cart, filter, open, ordered } = this.state;
const lines = Object.keys(cart).map((n) => ({ name: n, qty: cart[n], remove: () => { const next = { ...this.state.cart }; delete next[n]; this.setState({ cart: next, ordered: false }); } }));
const count = lines.reduce((t, l) => t + l.qty, 0);
const vals = { lines, count, open, ordered, empty: count === 0, filled: count > 0,
toggle: () => this.setState({ open: !this.state.open }), order: () => this.setState({ ordered: true }) };
names.forEach((n, i) => { vals['add' + i] = () => this.setState((s) => ({ cart: { ...s.cart, [n]: (s.cart[n] || 0) + 1 }, ordered: false })); });
["All", "Cups", "Chains", "Watches", "Bags"].forEach((c) => {
vals['pick' + c] = () => this.setState({ filter: c });
vals['on' + c] = filter === c;
vals['bg' + c] = filter === c ? '#F9EE5A' : '#FFFFFF';
vals['show' + c] = filter === 'All' || filter === c;
});
names.forEach((n, i) => { vals['view' + i] = () => this.setState({ view: i }); });
const v = this.state.view;
vals.viewing = v !== null;
vals.viewName = v === null ? '' : names[v];
names.forEach((n, i) => { vals['is' + i] = v === i; });
vals.close = () => this.setState({ view: null });
vals.addView = () => { if (v !== null) vals['add' + v](); this.setState({ view: null }); };
return vals;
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
