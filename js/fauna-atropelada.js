/**
 * fauna-atropelada.js
 * Lógica exclusiva de mapas/fauna-atropelada.html: filtros por grupo
 * taxonômico e por ano, contadores e os dois gráficos de barras da
 * coluna lateral.
 *
 * O que já existe no portal não é reimplementado aqui: map-core.js cria
 * o `map`, layers.js desenha o contorno municipal (via
 * initIndividualMapPage) e expõe LAYER_CONFIG.fauna + pointStyle(), de
 * onde vêm cor, raio e a regra do ponto vazado. Esta página só precisa
 * redesenhar o subconjunto filtrado — algo que o painel de Camadas do
 * mapa geral, cujo toggle liga e desliga a camada inteira, não faz.
 *
 * A página declara data-auto-fit="false" no <body> justamente para que
 * o fitBounds daqui não dispute com o de layers.js.
 */

const faunaCamada = L.layerGroup();
let faunaFeicoes = [];
let faunaFiltroClasse = 'todos';
let faunaFiltroAno = 'todos';

const dataBR = (iso) => iso.split('-').reverse().join('/');
const kmBR = (km) => Number(km).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function faunaPopup(p) {
  const linhas = [
    ['Data', p.data ? dataBR(p.data) : null],
    ['Grupo', p.classe],
    ['Família', p.familia],
    ['Idade', p.idade],
    ['Sexo', p.sexo && p.sexo !== 'ND' ? p.sexo : null],
    ['Destinação', p.destinacao],
  ].filter((l) => l[1]);

  return `<span class="pop-nome">${p.nome_popular || p.especie || 'Não identificado'}</span>
    ${p.especie ? `<span class="pop-sci">${p.especie}</span>` : ''}
    ${linhas.map(([rotulo, valor]) =>
      `<span class="pop-linha"><span class="pop-rot">${rotulo}</span><span>${valor}</span></span>`
    ).join('')}
    ${p.situacao === 'Fora do município'
      ? `<span class="pop-nota">Registro em ${p.municipio}, a ${kmBR(p.dist_limite_km)} km do limite de Alto Paraíso</span>`
      : ''}`;
}

function faunaVisiveis() {
  return faunaFeicoes.filter((f) =>
    (faunaFiltroClasse === 'todos' || f.properties.classe === faunaFiltroClasse) &&
    (faunaFiltroAno === 'todos' || String(f.properties.ano) === faunaFiltroAno));
}

function faunaBarras(alvo, pares) {
  const max = Math.max(...pares.map((p) => p[1]), 1);
  alvo.innerHTML = pares.map(([nome, n]) => `
    <div class="barra-linha">
      <span class="barra-nome" title="${nome}">${nome}</span>
      <span class="barra-trilho"><span class="barra-fill" style="width:${100 * n / max}%"></span></span>
      <span class="barra-val">${n}</span>
    </div>`).join('');
}

function faunaContar(lista, campo, limite) {
  const contagem = {};
  lista.forEach((f) => {
    const v = f.properties[campo];
    if (v) contagem[v] = (contagem[v] || 0) + 1;
  });
  return Object.entries(contagem).sort((a, b) => b[1] - a[1]).slice(0, limite);
}

function faunaDesenhar() {
  const lista = faunaVisiveis();
  faunaCamada.clearLayers();

  lista.forEach((f) => {
    const [lon, lat] = f.geometry.coordinates;
    L.circleMarker([lat, lon], pointStyle(LAYER_CONFIG.fauna, f.properties))
      .bindPopup(faunaPopup(f.properties))
      .addTo(faunaCamada);
  });

  document.getElementById('n-registros').textContent = lista.length;
  document.getElementById('n-especies').textContent =
    new Set(lista.map((f) => f.properties.especie).filter(Boolean)).size;
  faunaBarras(document.getElementById('grafico-classe'), faunaContar(lista, 'classe', 8));
  faunaBarras(document.getElementById('grafico-especie'), faunaContar(lista, 'nome_popular', 6));
}

function faunaMontarFiltro(id, valores, aplicar) {
  const alvo = document.getElementById(id);
  [['todos', 'Todos'], ...valores].forEach(([valor, rotulo]) => {
    const botao = document.createElement('button');
    botao.className = 'chip';
    botao.textContent = rotulo;
    botao.setAttribute('aria-pressed', valor === 'todos');
    botao.onclick = () => {
      alvo.querySelectorAll('.chip').forEach((o) => o.setAttribute('aria-pressed', 'false'));
      botao.setAttribute('aria-pressed', 'true');
      aplicar(valor);
      faunaDesenhar();
    };
    alvo.appendChild(botao);
  });
}

function faunaIniciar(geojson) {
  faunaFeicoes = geojson.features;
  faunaCamada.addTo(map);

  const classes = [...new Set(faunaFeicoes.map((f) => f.properties.classe).filter(Boolean))]
    .sort().map((c) => [c, c]);
  const anos = [...new Set(faunaFeicoes.map((f) => f.properties.ano))]
    .sort().map((a) => [String(a), String(a)]);
  faunaMontarFiltro('filtro-classe', classes, (v) => { faunaFiltroClasse = v; });
  faunaMontarFiltro('filtro-ano', anos, (v) => { faunaFiltroAno = v; });

  faunaDesenhar();

  // Enquadra uma única vez, na extensão completa dos registros — inclui
  // os de municípios vizinhos, que ficariam fora se o fit fosse pelo
  // limite municipal. Os filtros não reenquadram: mudar de grupo ou de
  // ano sem tirar o mapa do lugar deixa a comparação visual honesta.
  const bounds = L.geoJSON(geojson).getBounds();
  if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });

  const datas = faunaFeicoes.map((f) => f.properties.data).sort();
  document.getElementById('creditos').innerHTML =
    'Fonte: SEMMA — Alto Paraíso de Goiás, monitoramento de fauna atropelada. ' +
    `Período dos registros: ${dataBR(datas[0])} a ${dataBR(datas[datas.length - 1])}. ` +
    'Coordenadas em EPSG:4326.';
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('filtro-classe')) return;

  const geojson = await fetchGeoJSON('fauna_atropelada.geojson');
  if (!geojson) {
    document.getElementById('aviso-carga').hidden = false;
    return;
  }
  faunaIniciar(geojson);
});
