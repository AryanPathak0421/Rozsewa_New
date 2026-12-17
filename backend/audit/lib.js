// Audit harness: talks to the isolated server on :5098 and reads its scratch database.
const mongoose=require('mongoose'),crypto=require('crypto'),path=require('path');
const URI='mongodb://127.0.0.1:27119/audit?replicaSet=rs0',API='http://localhost:5098/api';
const M=n=>require(path.join(__dirname,'../models',n));
const results=[];const note=(id,ok,msg)=>{results.push({id,ok,msg});console.log((ok?'PASS ':'BUG  ')+id+' :: '+msg)};
const http=async(method,url,{token,body,headers={}}={})=>{const r=await fetch(API+url,{method,headers:{...(body&&!headers['x-raw']?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...headers},body:body===undefined?undefined:(typeof body==='string'?body:JSON.stringify(body))});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return{code:r.status,body:j,headers:r.headers}};
let n=Math.floor(Date.now()/1000)%1000000;const mob=()=>'7'+String(100000000+(++n));
const signup=async(name='Cust')=>{const mobile=mob();await require('../utils/mobileProof').remember(mobile);const r=await http('POST','/auth/register',{body:{name,mobile,password:'Secret12',email:`u${mobile}@t.co`}});if(r.code!==201)throw Error('signup '+JSON.stringify(r.body));const l=await http('POST','/auth/login',{body:{identifier:mobile,password:'Secret12'}});return{id:r.body._id,mobile,token:l.body.data.token}};
const staff=async role=>{const mobile=mob();await M('User').create({name:role,mobile,email:`s${mobile}@t.co`,password:'Secret12',role});const l=await http('POST','/auth/login',{body:{identifier:mobile,password:'Secret12'}});const u=await M('User').findOne({mobile});return{id:String(u._id),mobile,token:l.body.data.token}};
const partner=async(extra={})=>{const mobile=mob();const p=await M('Provider').create({ownerName:'Pro'+mobile,shopName:'Shop'+mobile,mobile,password:'Secret12',vendorCode:'RV'+mobile,address:'A',city:'Indore',state:'MP',status:'verified',kycVerified:true,isOnline:true,isHomeVisitAvailable:true,location:{type:'Point',coordinates:[75.85,22.71]},commissionOverride:{enabled:true,rate:10},freeTrial:{usedServices:9},bankDetails:{accountNumber:'1'+mobile,ifscCode:'HDFC0001234'},...extra});const l=await http('POST','/provider/login',{body:{mobile,password:'Secret12'}});return{id:String(p._id),mobile,token:l.body.data.token}};
const wal=async id=>(await M('Wallet').Wallet.findOne({$or:[{providerId:id},{userId:id}]}).lean())||{balance:0,availableBalance:0};
const bk=id=>M('Booking').findById(id).lean();
const payOrder=async(bookingId,amount)=>{const orderId='order_'+crypto.randomBytes(6).toString('hex'),paymentId='pay_'+crypto.randomBytes(6).toString('hex');await M('PaymentOrder').create({orderId,amount,purpose:'booking',bookingId});return{razorpay_order_id:orderId,razorpay_payment_id:paymentId,bookingId,razorpay_signature:crypto.createHmac('sha256','dummy').update(orderId+'|'+paymentId).digest('hex')}};
const connect=()=>mongoose.connect(URI);
const day=(d=3)=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
module.exports={M,http,note,signup,staff,partner,wal,bk,payOrder,connect,day,results,mongoose,crypto};
