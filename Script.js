/* S&I Collections: cart, wishlist, account, orders and feedback */
class DCLogic{constructor(){this.props={};this.state={}}
setState(u){Object.assign(this.state,typeof u==='function'?u(this.state):u);this.__render&&this.__render()}}

class Component extends DCLogic {
state = { menu: false, cart: false, joined: false, qty: [0, 0, 0, 0], checked: false, savedOpen: false, saved: [false, false, false, false], authOpen: false, step: 'details', mode: 'signup', next: 'account', verified: false, name: '', phone: '', email: '', address: '', altPhone: '', code: '', entered: '', error: '' };
openAuth(next) {
this.setState((s) => ({ authOpen: true, cart: false, menu: false, savedOpen: false, next, error: '', step: s.verified ? next : (s.step === 'otp' ? 'otp' : 'details') }));
}
sendCode() {
const { mode, name, phone, email } = this.state;
let error = '';
if (mode === 'signup' && !name.trim()) error = 'Enter your name.';
else if (phone.replace(/\D/g, '').length < 10) error = 'Enter a valid phone number.';
else if (mode === 'signup' && !/^\S+@\S+\.\S+$/.test(email.trim())) error = 'Enter a valid email.';
if (error) { this.setState({ error }); return; }
clearTimeout(this.otpTimer);
this.setState({ checking: false, bad: false, code: String(Math.floor(100000 + Math.random() * 900000)), entered: '', error: '', step: 'otp' });
}
typeCode(e) {
const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
clearTimeout(this.otpTimer);
this.setState({ entered: digits, error: '', bad: false, checking: digits.length === 6 });
if (digits.length === 6) this.otpTimer = setTimeout(() => this.verify(), 800);
}
verify() {
const { step, entered, code, next } = this.state;
if (step !== 'otp') return;
if (entered !== code) { this.setState({ checking: false, bad: true, entered: '', error: 'That code is not correct.' }); return; }
this.setState({ checking: false, verified: true, step: next, error: '', code: '', entered: '' });
}
orderLink() {
const s = this.state;
const rows = [
'New order, S&I Collections',
'',
'Name: ' + s.name.trim(),
'Phone: ' + s.phone.trim(),
s.altPhone.trim() ? 'Alternate phone: ' + s.altPhone.trim() : null,
s.email.trim() ? 'Email: ' + s.email.trim() : null,
'Delivery address: ' + s.address.trim(),
'',
'Items:',
...s.qty.map((q, i) => (q > 0 ? '- Item ' + (i + 1) + ' x ' + q : null)),
'',
'Please confirm the price and delivery fee.'
].filter((r) => r !== null);
return 'https://wa.me/2347036676981?text=' + encodeURIComponent(rows.join('\n'));
}
placeOrder(e) {
const s = this.state;
const alt = s.altPhone.replace(/\D/g, '');
let error = '';
if (!s.qty.some((q) => q > 0)) error = 'Your cart is empty.';
else if (!s.name.trim()) error = 'Enter a name for delivery.';
else if (!s.address.trim()) error = 'Enter a delivery address.';
else if (s.altPhone.trim() && alt.length < 10) error = 'Enter a valid alternate number.';
if (error) { if (e) e.preventDefault(); this.setState({ error }); return; }
setTimeout(() => this.setState({ step: 'done', error: '' }), 0);
}
feedbackVals() {
const { rating = 0, fbText = '', fbName = '', fbNote = '' } = this.state;
const rows = ['Feedback, S&I Collections', '', rating ? 'Rating: ' + rating + ' out of 5' : null, fbName.trim() ? 'Name: ' + fbName.trim() : null, fbText.trim() ? 'Message: ' + fbText.trim() : null].filter((r) => r !== null);
const vals = {
fbText, fbName, fbNote, fbHasNote: fbNote !== '',
setFbText: (e) => this.setState({ fbText: e.target.value, fbNote: '' }),
setFbName: (e) => this.setState({ fbName: e.target.value, fbNote: '' }),
fbLink: 'https://wa.me/2347036676981?text=' + encodeURIComponent(rows.join('\n')),
sendFeedback: (e) => {
if (!rating && !fbText.trim()) { if (e) e.preventDefault(); this.setState({ fbNote: 'Pick a star or write a message first.' }); return; }
setTimeout(() => this.setState({ fbNote: 'Press send in WhatsApp to deliver it.' }), 0);
}
};
[1, 2, 3, 4, 5].forEach((i) => {
vals['rate' + i] = () => this.setState({ rating: i, fbNote: '' });
vals['is' + i] = rating === i;
vals['star' + i] = i <= rating ? '#F4E526' : 'none';
});
return vals;
}
authVals() {
const s = this.state;
const type = (key) => (e) => this.setState({ [key]: e.target.value, error: '' });
return {
authOpen: s.authOpen,
isDetails: s.step === 'details',
isOtp: s.step === 'otp',
isReview: s.step === 'review',
isDone: s.step === 'done',
isAccount: s.step === 'account',
isSignup: s.mode === 'signup',
formTitle: s.mode === 'signup' ? 'Create your account' : 'Welcome back',
switchLabel: s.mode === 'signup' ? 'I already have an account' : 'Create a new account',
greeting: s.name.trim() ? 'Hi, ' + s.name.trim() : 'You are signed in',
name: s.name, phone: s.phone, email: s.email, address: s.address, altPhone: s.altPhone, code: s.code, entered: s.entered,
error: s.error, hasError: s.error !== '',
setName: type('name'), setPhone: type('phone'), setEmail: type('email'), setAddress: type('address'), setAltPhone: type('altPhone'), setEntered: (e) => this.typeCode(e),
checking: s.checking,
otpClass: s.bad ? 'bad' : '',
boxes: [0, 1, 2, 3, 4, 5].map((i) => {
const filled = i < s.entered.length;
const active = i === s.entered.length;
return { digit: s.entered[i] || '', filled, active, cls: active ? 'now' : '', border: s.bad ? '#B3261E' : (filled || active ? '#101010' : '#CFCFC6'), bg: filled ? '#FFF27A' : '#FFFFFF' };
}),
switchMode: () => this.setState({ mode: s.mode === 'signup' ? 'login' : 'signup', error: '' }),
sendCode: () => this.sendCode(),
back: () => { clearTimeout(this.otpTimer); this.setState({ step: 'details', error: '', checking: false, bad: false }); },
placeOrder: (e) => this.placeOrder(e),
waLink: this.orderLink(),
sent: () => this.setState({ qty: [0, 0, 0, 0], authOpen: false, step: 'account' }),
signOut: () => this.setState({ verified: false, step: 'details', name: '', phone: '', email: '', address: '', altPhone: '', error: '' }),
openAccount: () => this.openAuth('account'),
checkout: () => this.openAuth('review')
};
}
setSaved(i, value) {
this.setState((s) => ({ saved: s.saved.map((v, k) => (k === i ? value : v)) }));
}
wishlistVals() {
const saved = this.state.saved;
const savedCount = saved.filter(Boolean).length;
const vals = {
savedOpen: this.state.savedOpen,
savedCount,
noneSaved: savedCount === 0,
savedLines: saved
.map((v, i) => ({ on: v, name: 'Item ' + (i + 1), move: () => { this.setQty(i, (q) => q + 1); this.setSaved(i, false); }, remove: () => this.setSaved(i, false) }))
.filter((l) => l.on),
toggleSaved: () => this.setState({ savedOpen: !this.state.savedOpen, cart: false, menu: false })
};
saved.forEach((v, i) => {
vals['on' + i] = v;
vals['fill' + i] = v ? '#F2DF12' : 'none';
vals['save' + i] = () => this.setSaved(i, !this.state.saved[i]);
});
return vals;
}
setQty(i, change) {
this.setState((s) => ({ qty: s.qty.map((q, k) => (k === i ? Math.max(0, change(q)) : q)), checked: false }));
}
addItem(i) {
this.setQty(i, (q) => q + 1);
this.setState({ cart: true, menu: false, savedOpen: false, authOpen: false });
}
renderVals() {
const lines = this.state.qty
.map((q, i) => ({ name: 'Item ' + (i + 1), qty: q, more: () => this.setQty(i, (n) => n + 1), less: () => this.setQty(i, (n) => n - 1), remove: () => this.setQty(i, () => 0) }))
.filter((l) => l.qty > 0);
const count = this.state.qty.reduce((t, q) => t + q, 0);
return {
lines,
count,
empty: count === 0,
filled: count > 0,
add0: () => this.addItem(0),
add1: () => this.addItem(1),
add2: () => this.addItem(2),
add3: () => this.addItem(3),
menu: this.state.menu,
cart: this.state.cart,
joined: this.state.joined,
...this.wishlistVals(),
...this.authVals(),
...this.feedbackVals(),
toggleMenu: () => this.setState({ menu: !this.state.menu, cart: false, savedOpen: false }),
toggleCart: () => this.setState({ cart: !this.state.cart, menu: false, savedOpen: false }),
closeAll: () => this.setState({ menu: false, cart: false, savedOpen: false, authOpen: false }),
join: () => this.setState({ joined: true })
};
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
