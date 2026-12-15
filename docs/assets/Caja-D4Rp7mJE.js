import{r as a,j as e,z as l}from"./index-B5bIX-Wp.js";import{q as k,i as A,a as v,w as E,f as F,d as $,u as M}from"./biometria-BB-F6PWK.js";const O=()=>{const[b,S]=a.useState([]),[o,h]=a.useState(null),[w,C]=a.useState(!0),[g,y]=a.useState(!1),[n,m]=a.useState(""),[d,f]=a.useState(""),u=async()=>{try{const t=k(A(v,"ordenes"),E("estadoPago","==","Pendiente")),i=await F(t),p=[];i.forEach(s=>{p.push({id:s.id,...s.data()})}),S(p)}catch(t){console.error(t),l.error("Error al cargar cuentas pendientes.")}finally{C(!1)}};a.useEffect(()=>{u()},[]);const B=t=>{h(t),m(t.total.toString()),f("0")},P=(t,i,p,s)=>{const j=window.open("","_blank","width=300,height=600"),z=t.productos.map(x=>`
      <tr>
        <td style="padding: 3px 0;">${x.cantidad} x ${x.nombre}</td>
        <td style="text-align: right; padding: 3px 0;">${(x.cantidad*x.precio).toFixed(2)}</td>
      </tr>
    `).join("");j.document.write(`
      <html>
        <head>
          <title>Recibo La Previa Muñoz</title>
          <style>
            @page { margin: 0; }
            body { font-family: 'Courier New', Courier, monospace; font-size: 13px; padding: 10px; width: 260px; color: #000; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .bold { font-weight: bold; }
            .divider { border-top: 1px dashed #000; margin: 8px 0; }
            table { width: 100%; border-collapse: collapse; }
          </style>
        </head>
        <body>
          <h3 class="text-center" style="margin: 0;">🔥 FUEGO SAGRADO 🔥</h3>
          <p class="text-center" style="margin: 2px 0; font-size: 11px;">Cochabamba - Bolivia</p>
          <div class="divider"></div>
          <p style="margin: 3px 0;"><b>Ubicación:</b> ${t.tipoPedido==="Mesa"?`Mesa ${t.numeroMesa}`:"Para Llevar"}</p>
          <p style="margin: 3px 0;"><b>Cliente:</b> ${t.cliente||"General"}</p>
          <p style="margin: 3px 0;"><b>Fecha:</b> ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</p>
          <div class="divider"></div>
          <table>
            <thead>
              <tr class="bold" style="border-bottom: 1px solid #000;">
                <td style="padding-bottom: 5px;">Detalle</td>
                <td style="text-align: right; padding-bottom: 5px;">Subt (Bs)</td>
              </tr>
            </thead>
            <tbody>
              ${z}
            </tbody>
          </table>
          <div class="divider"></div>
          <p class="text-right bold" style="font-size: 16px; margin: 5px 0;">TOTAL COBRADO: ${t.total.toFixed(2)} Bs</p>
          <p style="margin: 3px 0;"><b>Pagó Efectivo:</b> ${i} Bs</p>
          <p style="margin: 3px 0;"><b>Pagó QR:</b> ${p} Bs</p>
          <p style="margin: 3px 0; color: ${s>=0?"#000":"red"};"><b>Vuelto:</b> ${s.toFixed(2)} Bs</p>
          <div class="divider"></div>
          <p class="text-center bold" style="font-size: 11px; margin: 0;">¡GRACIAS POR SU VISITA Y PREFERENCIA!</p>
          <script>
            window.onload = function() {
              window.print();
              window.close();
            }
          <\/script>
        </body>
      </html>
    `),j.document.close()},c=(parseFloat(n)||0)+(parseFloat(d)||0),r=o?c-o.total:0,R=async()=>{if(o){if(c<o.total){l.error("El pago ingresado no cubre el total de la cuenta.");return}y(!0),l.loading("Procesando pago y liberando mesa...",{id:"caja"});try{const t=$(v,"ordenes",o.id);await M(t,{estadoPago:"Pagado",pagoEfectivo:parseFloat(n)||0,pagoQR:parseFloat(d)||0,fechaPago:new Date().toISOString()}),P(o,n,d,r),l.success("¡Cuenta cerrada e impresa con éxito!",{id:"caja"}),h(null),m(""),f(""),u()}catch(t){console.error(t),l.error("Error al procesar el cobro.",{id:"caja"})}finally{y(!1)}}};return w?e.jsx("div",{style:{padding:"2rem",color:"#fff"},children:"Cargando Caja..."}):e.jsxs("div",{className:"modulo-caja",style:{display:"flex",height:"calc(100vh - 80px)",gap:"1rem",padding:"1rem"},children:[e.jsxs("div",{style:{flex:1,overflowY:"auto"},children:[e.jsx("h2",{style:{color:"#fff",marginTop:0,marginBottom:"1.5rem"},children:"🗄️ Caja: Cuentas Pendientes"}),b.length===0?e.jsx("div",{style:{color:"#888",fontStyle:"italic",padding:"2rem",background:"rgba(255,255,255,0.02)",borderRadius:"12px",textAlign:"center"},children:"No hay mesas con cuentas pendientes. ¡Excelente!"}):e.jsx("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(180px, 1fr))",gap:"1rem"},children:b.map(t=>e.jsxs("div",{onClick:()=>B(t),style:{background:"#2a2a2a",padding:"1.5rem",borderRadius:"12px",cursor:"pointer",border:o?.id===t.id?"2px solid #ff6b00":"1px solid #333"},children:[e.jsx("span",{style:{fontSize:"1.5rem",display:"block",marginBottom:"10px"},children:t.tipoPedido==="Mesa"?"🍽️":"🥡"}),e.jsx("strong",{style:{color:"#fff",fontSize:"1.1rem",display:"block"},children:t.tipoPedido==="Mesa"?t.numeroMesa:t.cliente}),e.jsxs("span",{style:{color:"#ff6b00",fontWeight:"bold",fontSize:"1.2rem",display:"block",marginTop:"10px"},children:[t.total.toFixed(2)," Bs"]})]},t.id))})]}),e.jsx("div",{style:{width:"420px",background:"rgba(255,255,255,0.05)",borderRadius:"12px",display:"flex",flexDirection:"column",border:"1px solid #333",overflow:"hidden"},children:o?e.jsxs(e.Fragment,{children:[e.jsxs("div",{style:{padding:"1.5rem",background:"#1a1a1a",borderBottom:"1px solid #333"},children:[e.jsx("h3",{style:{margin:"0 0 5px 0",color:"#fff"},children:"🧾 Detalle de Cuenta"}),e.jsx("p",{style:{color:"#ff6b00",margin:0,fontWeight:"bold"},children:o.tipoPedido==="Mesa"?`Mesa ${o.numeroMesa}`:`Para Llevar - ${o.cliente}`})]}),e.jsx("div",{style:{flex:1,overflowY:"auto",padding:"1.5rem"},children:e.jsxs("table",{style:{width:"100%",color:"#fff",borderCollapse:"collapse"},children:[e.jsx("thead",{children:e.jsxs("tr",{style:{borderBottom:"1px solid #444",color:"#888",fontSize:"0.9rem"},children:[e.jsx("th",{style:{textAlign:"left",paddingBottom:"8px"},children:"Plato / Bebida"}),e.jsx("th",{style:{textAlign:"center",paddingBottom:"8px"},children:"Cant"}),e.jsx("th",{style:{textAlign:"right",paddingBottom:"8px"},children:"Subt"})]})}),e.jsx("tbody",{children:o.productos.map((t,i)=>e.jsxs("tr",{style:{borderBottom:"1px solid rgba(255,255,255,0.05)"},children:[e.jsx("td",{style:{padding:"10px 0",fontWeight:"bold"},children:t.nombre}),e.jsx("td",{style:{textAlign:"center",padding:"10px 0",color:"#ff6b00"},children:t.cantidad}),e.jsxs("td",{style:{textAlign:"right",padding:"10px 0"},children:[t.subtotal.toFixed(2)," Bs"]})]},i))})]})}),e.jsxs("div",{style:{padding:"1.5rem",background:"#1a1a1a",borderTop:"1px solid #333"},children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",marginBottom:"1.5rem"},children:[e.jsx("span",{style:{color:"#fff",fontSize:"1.2rem"},children:"Total a Cobrar:"}),e.jsxs("strong",{style:{color:"#4caf50",fontSize:"1.8rem"},children:[o.total.toFixed(2)," Bs"]})]}),e.jsxs("div",{style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px",marginBottom:"1.5rem"},children:[e.jsxs("div",{children:[e.jsx("label",{style:{color:"#888",fontSize:"0.8rem",display:"block",marginBottom:"5px"},children:"💵 Efectivo (Bs)"}),e.jsx("input",{type:"number",step:"0.50",value:n,onChange:t=>m(t.target.value),style:{width:"100%",padding:"10px",borderRadius:"6px",border:"1px solid #555",background:"#222",color:"#fff",fontSize:"1.1rem",textAlign:"right"}})]}),e.jsxs("div",{children:[e.jsx("label",{style:{color:"#888",fontSize:"0.8rem",display:"block",marginBottom:"5px"},children:"📱 QR / Transferencia (Bs)"}),e.jsx("input",{type:"number",step:"0.50",value:d,onChange:t=>f(t.target.value),style:{width:"100%",padding:"10px",borderRadius:"6px",border:"1px solid #555",background:"#222",color:"#fff",fontSize:"1.1rem",textAlign:"right"}})]})]}),e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",padding:"10px",background:r>=0?"rgba(76, 175, 80, 0.1)":"rgba(255, 68, 68, 0.1)",borderRadius:"8px",marginBottom:"1.5rem"},children:[e.jsx("span",{style:{color:"#fff"},children:r>=0?"Vuelto:":"Pendiente por pagar:"}),e.jsxs("strong",{style:{color:r>=0?"#4caf50":"#ff4444",fontSize:"1.2rem"},children:[Math.abs(r).toFixed(2)," Bs"]})]}),e.jsx("button",{onClick:R,disabled:g||c<o.total,style:{width:"100%",padding:"1rem",background:"#4caf50",color:"#fff",border:"none",borderRadius:"8px",fontSize:"1.2rem",fontWeight:"bold",cursor:g||c<o.total?"not-allowed":"pointer"},children:g?"Cerrando Cuenta...":"💳 Cobrar e Imprimir Recibo"})]})]}):e.jsxs("div",{style:{textAlign:"center",color:"#666",padding:"4rem"},children:[e.jsx("span",{style:{fontSize:"3rem",display:"block",marginBottom:"1rem"},children:"🧾"}),"Selecciona una mesa activa a la izquierda para ver el desglose y proceder al cobro."]})})]})};export{O as default};
