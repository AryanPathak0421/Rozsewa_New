const L=require('./lib'),{M}=L;(async()=>{await L.connect();await M('BazaarCategory').create({name:'Audit Cat',isActive:true}).catch(e=>console.log(e.message.slice(0,200)));process.exit(0)})()
