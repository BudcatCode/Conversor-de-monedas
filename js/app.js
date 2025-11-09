// ---------------- Config ----------------
const API = "https://mindicador.cl/api";            // /api y /api/{codigo}
const monedasSoportadas = ["dolar", "euro", "uf"];  // + de 1 moneda 


const OFFLINE_DATA = {
  "dolar":{"nombre":"Dólar observado","valor":907.82},
  "euro":{"nombre":"Euro","valor":922.21},
  "uf":{"nombre":"Unidad de fomento (UF)","valor":33455.92}
};

// ---------------- DOM ----------------
const $monto = document.getElementById("monto");
const $moneda = document.getElementById("moneda");
const $btn = document.getElementById("btn");
const $msg = document.getElementById("msg");
const $resultado = document.getElementById("resultado");
let chart;

// ---------------- Init ----------------
(async function init(){
  $btn.addEventListener("click", onConvertir);
  await cargarMonedas();
  $moneda.value = "dolar";
  $monto.value = 25000;
  onConvertir();
})();

// ---------------- Lógica ----------------
async function cargarMonedas(){
  try{
    const res = await fetch(API);
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    pintarOpciones(data);
    $msg.textContent = "";
  }catch(e){
    pintarOpciones(OFFLINE_DATA);
    $msg.textContent = "No se pudo contactar a mindicador.cl, usando datos de respaldo.";
  }
}

function pintarOpciones(data){
  $moneda.innerHTML = monedasSoportadas.map(cod=>{
    const it = data[cod];
    const nombre = it?.nombre ?? cod.toUpperCase();
    return `<option value="${cod}">${nombre}</option>`;
  }).join("");
}

async function onConvertir(){
  const clp = Number($monto.value);
  if(!Number.isFinite(clp) || clp <= 0){
    $resultado.textContent = "Resultado: —";
    $msg.textContent = "Ingresa un monto válido mayor a 0.";
    return;
  }
  $btn.disabled = true; $msg.textContent = "";

  const cod = $moneda.value;

  try{
    // Valor actual
    let valorMoneda;
    try{
      const res = await fetch(API);
      if(!res.ok) throw new Error();
      const data = await res.json();
      valorMoneda = data[cod]?.valor;
    }catch{
      valorMoneda = OFFLINE_DATA[cod]?.valor;
    }
    if(!valorMoneda) throw new Error("No se pudo obtener el tipo de cambio.");

    // Conversión CLP -> moneda
    const convertido = clp / valorMoneda;
    $resultado.textContent = `Resultado: ${formatea(convertido, cod)}`;

    // Historial 10 días
    const serie = await getSerie10Dias(cod);
    dibujarGrafico(serie, cod);
  }catch(err){
    $msg.textContent = "Ocurrió un error al convertir: " + err.message;
  }finally{
    $btn.disabled = false;
  }
}

async function getSerie10Dias(cod){
  try{
    const res = await fetch(`${API}/${cod}`);
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json(); // { serie: [...] }
    return data.serie.slice(0,10).reverse().map(p=>({
      fecha: new Date(p.fecha),
      valor: p.valor
    }));
  }catch(err){
    // Respaldo: serie plana con el valor actual
    const v = OFFLINE_DATA[cod]?.valor ?? 1000;
    const hoy = new Date();
    return [...Array(10)].map((_,i)=>({
      fecha: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()-9+i),
      valor: v
    }));
  }
}

function dibujarGrafico(serie, cod){
  const ctx = document.getElementById("chart");
  const labels = serie.map(p => p.fecha.toISOString().slice(0,10));
  const data = serie.map(p => p.valor);
  const titulo = `Historial últimos 10 días: ${cod.toUpperCase()} (en CLP)`;

  if(chart) chart.destroy();
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: titulo,
        data,
        tension: .25,
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: { ticks: { callback: v => clp(v) } }
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${clp(ctx.parsed.y)}` } }
      }
    }
  });
}

// ---------------- Helpers ----------------
function clp(n){
  return new Intl.NumberFormat('es-CL', {
    style:'currency', currency:'CLP', maximumFractionDigits:0
  }).format(n);
}
function formatea(n, cod){
  switch(cod){
    case "dolar": return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
    case "euro":  return new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n);
    case "uf":    return `${n.toFixed(4)} UF`;
    default:      return n.toFixed(2);
  }
}
