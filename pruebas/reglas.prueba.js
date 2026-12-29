// Prueba los permisos contra el simulador de Firebase. Requiere Java 21 o superior y:
//   npm i --no-save firebase @firebase/rules-unit-testing firebase-tools
//   npx firebase emulators:exec --project demo-reglas "node --test pruebas/reglas.prueba.js"
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,setDoc,updateDoc,deleteDoc,getDoc,getDocs,collection,writeBatch,serverTimestamp:st}=require('firebase/firestore');
const {test,before,after}=require('node:test');const fs=require('fs');let env;const db=u=>u?env.authenticatedContext(u).firestore():env.unauthenticatedContext().firestore();
const F='2026-12-29T15:00:00.000Z',sello=()=>({creado:st(),modificado:st()});
const miembro=(id,nombre,admin,x)=>({id,nombre,admin,activo:true,...sello(),...x});
const venta=(id,u,n,x)=>({id,fecha:F,persona:n,personaId:u,canal:'Casa',clienteId:null,items:[{productoId:'p',nombre:'P',cantidad:1,precio:100}],total:100,pagado:100,credito:0,medio:'Efectivo',vence:null,anulada:null,...sello(),...x});
const abono=(id,u,n,x)=>({id,clienteId:'c',monto:50,medio:'Efectivo',fecha:F,persona:n,personaId:u,anulada:null,...sello(),...x});
const cliente=(id,x)=>({id,nombre:'C',telefono:'',nota:'',...sello(),...x});const prod=(id,x)=>({id,nombre:'P',categoria:'',precio:100,archivado:false,...sello(),...x});
const mov=(id,u,n,x)=>({id,productoId:'p',cantidad:5,motivo:'Compra',fecha:F,persona:n,personaId:u,...sello(),...x});
const si=assertSucceeds,no=assertFails,pon=(u,t,d)=>setDoc(doc(db(u),t,d.id),d);
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-reglas',firestore:{rules:fs.readFileSync(require('path').join(__dirname,'../firestore.rules'),'utf8'),host:'127.0.0.1',port:8085}});await env.clearFirestore()});after(()=>env.cleanup());
const inicio=(u,x)=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'miembros',u),miembro(u,'Ana',true,x));b.set(doc(d,'config','estado'),{iniciado:true});return b.commit()};
test('primer ingreso',async()=>{
 await si(getDoc(doc(db(),'config','estado')));
 await no(pon('ana','miembros',miembro('ana','Ana',true))); // sin marcar iniciado
 await no(setDoc(doc(db('x'),'config','estado'),{iniciado:true})); // bloquear sin ser admin
 await no(inicio('ana',{admin:false}));await si(inicio('ana'));
 await no(inicio('intruso'));await no(pon('intruso','miembros',miembro('intruso','I',true)));await no(pon('intruso','miembros',miembro('intruso','I',false)));
 await si(pon('ana','miembros',miembro('beto','Beto',false)));await si(pon('ana','miembros',miembro('caro','Caro',false)));
 await no(pon('beto','miembros',miembro('amigo','X',false)));
 await no(updateDoc(doc(db('beto'),'miembros','beto'),{admin:true,modificado:st()}));
 await no(updateDoc(doc(db('ana'),'miembros','ana'),{admin:false,modificado:st()}));await no(updateDoc(doc(db('ana'),'miembros','ana'),{activo:false,modificado:st()}));
 await si(updateDoc(doc(db('ana'),'miembros','ana'),{nombre:'Ana M',modificado:st()}));await si(updateDoc(doc(db('ana'),'miembros','ana'),{nombre:'Ana',modificado:st()}));
});
test('productos, clientes y stock',async()=>{
 await no(pon('beto','productos',prod('p')));await no(pon('ana','productos',prod('p',{precio:-1})));await no(pon('ana','productos',prod('p',{precio:'<img>'})));await no(pon('ana','productos',prod('p',{extra:1})));
 const d=db('ana'),b=writeBatch(d);b.set(doc(d,'productos','p'),prod('p'));b.set(doc(d,'movimientos','m0'),mov('m0','ana','Ana'));await si(b.commit());
 await si(updateDoc(doc(d,'productos','p'),{precio:200,modificado:st()}));await no(updateDoc(doc(d,'productos','p'),{precio:200}));await no(updateDoc(doc(db('beto'),'productos','p'),{precio:1,modificado:st()}));
 await si(pon('beto','clientes',cliente('c')));await no(updateDoc(doc(db('beto'),'clientes','c'),{nombre:'Z',modificado:st()}));await si(updateDoc(doc(d,'clientes','c'),{telefono:'9',modificado:st()}));
 await no(pon('beto','movimientos',mov('m1','beto','Beto')));await no(pon('ana','movimientos',mov('m1','ana','Ana',{productoId:'nada'})));await no(updateDoc(doc(d,'movimientos','m0'),{cantidad:9,modificado:st()}));
});
test('ventas y abonos',async()=>{
 await si(pon('beto','ventas',venta('v1','beto','Beto')));await no(pon('beto','ventas',venta('v2','ana','Ana')));await no(pon('beto','ventas',venta('v2','beto','Ana')));
 await no(pon('beto','ventas',venta('v2','beto','Beto',{total:500})));await no(pon('beto','ventas',venta('v2','beto','Beto',{pagado:0,credito:100,medio:null})));
 await no(pon('beto','ventas',venta('v2','beto','Beto',{pagado:0,credito:100,medio:null,clienteId:'nadie',vence:'2027-01-01'})));await no(pon('beto','ventas',venta('v2','beto','Beto',{pagado:0,credito:100,medio:null,clienteId:'c'})));
 await si(pon('beto','ventas',venta('v2','beto','Beto',{pagado:0,credito:100,medio:null,clienteId:'c',vence:'2027-01-01'})));
 await no(pon('beto','ventas',venta('v3','beto','Beto',{creado:new Date(0)})));await no(pon('beto','ventas',venta('v3','beto','Beto',{items:[]})));
 const it=x=>({productoId:'p',nombre:'P',cantidad:2,precio:100,...x});
 await si(pon('beto','ventas',venta('v20','beto','Beto',{items:Array.from({length:10},()=>it()),total:2000,pagado:2000})));await no(pon('beto','ventas',venta('v21','beto','Beto',{items:Array.from({length:11},()=>it()),total:2200,pagado:2200})));
 await no(pon('beto','ventas',venta('v22','beto','Beto',{items:[it({cantidad:-1})]})));await no(pon('beto','ventas',venta('v22','beto','Beto',{items:[it({cantidad:'<img src=x>'})]})));await no(pon('beto','ventas',venta('v22','beto','Beto',{items:[it()],total:100})));await no(pon('beto','ventas',venta('v22','beto','Beto',{items:[it({cantidad:0.5,precio:200})]})));await no(pon('beto','ventas',venta('v22','beto','Beto',{items:[it({cantidad:1,nombre:5})]})));
 await si(pon('beto','ventas',venta('v23','beto','Beto',{items:Array.from({length:10},()=>it()),total:2000,pagado:0,credito:2000,medio:null,clienteId:'c',vence:'2027-01-01'})));
 const an=n=>({anulada:F,anuladaPor:n,modificado:st()});
 await no(updateDoc(doc(db('beto'),'ventas','v1'),an('Beto')));await no(updateDoc(doc(db('ana'),'ventas','v1'),{...an('Ana'),total:1}));await no(updateDoc(doc(db('ana'),'ventas','v1'),an('Beto')));
 await si(updateDoc(doc(db('ana'),'ventas','v1'),an('Ana')));await no(updateDoc(doc(db('ana'),'ventas','v1'),{anulada:null,modificado:st()}));
 await si(pon('beto','abonos',abono('a1','beto','Beto')));await no(pon('beto','abonos',abono('a2','beto','Beto',{monto:0})));await no(pon('beto','abonos',abono('a2','beto','Beto',{monto:1.5})));await no(updateDoc(doc(db('beto'),'abonos','a1'),an('Beto')));await si(updateDoc(doc(db('ana'),'abonos','a1'),an('Ana')));
});
test('lectura, borrado y baja',async()=>{
 for(const t of['productos','clientes','movimientos','ventas','abonos','miembros']){await no(getDocs(collection(db(),t)));await no(getDocs(collection(db('intruso'),t)));await si(getDocs(collection(db('beto'),t)));const x={productos:'p',clientes:'c',movimientos:'m0',ventas:'v1',abonos:'a1',miembros:'caro'}[t];await no(deleteDoc(doc(db('ana'),t,x)))}
 await no(getDocs(collection(db('ana'),'otra')));await no(setDoc(doc(db('ana'),'otra','x'),{}));
 await si(updateDoc(doc(db('ana'),'miembros','beto'),{activo:false,modificado:st()}));await no(getDocs(collection(db('beto'),'ventas')));await no(pon('beto','ventas',venta('v9','beto','Beto')));
});
