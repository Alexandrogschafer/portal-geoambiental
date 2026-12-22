/**
 * layers.js
 * Configuração e carregamento das camadas GeoJSON do "painel de Camadas"
 * (ver CLAUDE.md > "Convenção de camadas do mapa").
 *
 * LAYER_CONFIG é a fonte única de verdade (arquivo, estilo, campos de
 * popup) para cada camada — reaproveitada tanto pelo mapa geral
 * (index.html, todas as camadas com toggle, via initLayers()) quanto
 * pelas páginas individuais em mapas/*.html (via initIndividualMapPage(),
 * que sempre desenha o contorno municipal como referência e, se a página
 * declarar data-layer-key/data-layer-keys, carrega a(s) camada(s) de
 * dados também). Qual caminho roda é decidido sozinho no DOMContentLoaded
 * no fim do arquivo, olhando o que existe na página.
 */

const DATA_DIR = `${window.SEMMA_BASE_PATH || ''}data/processed/`;

// Nomes de coluna crus (ex.: vindos de shapefile) -> rótulo amigável no popup.
// Campos sem entrada aqui exibem a própria chave como rótulo.
const FIELD_LABELS = {
  HIDRO: 'Tipo',
  COMP_KM: 'Comprimento (km)',
  nome_uc: 'Nome',
  categoria: 'Categoria',
  ANODETEC: 'Ano de detecção',
  AREAHA: 'Área (ha)',
  ano: 'Ano',
  area_ha: 'Área (ha)',
  name: 'Via',
  highway: 'Tipo de via',
  classe: 'Grupo',
  familia: 'Família',
  especie: 'Espécie',
  nome_popular: 'Nome popular',
  idade: 'Idade',
  destinacao: 'Destinação',
  municipio: 'Município',
};

// Contorno branco grosso em volta de cada polígono/linha — sem isso, o
// weight:1 na mesma família de cor do preenchimento praticamente some
// sobre a imagem de satélite (fundo com muito verde/marrom já ocupa a
// mesma faixa de cor). O preenchimento continua com a cor institucional
// da camada (ver CLAUDE.md > "Convenção de camadas do mapa").
const HALO_WEIGHT = 2.5;

const LAYER_CONFIG = {
  limite: {
    file: 'limite_municipal.geojson',
    type: 'line',
    style: { color: '#ffffff', weight: 3, dashArray: '5 4', fillOpacity: 0 },
  },
  hidrografia: {
    file: 'hidrografia.geojson',
    type: 'line',
    style: { color: '#2f7fb0', weight: 2.5 },
    popupFields: ['HIDRO', 'COMP_KM'],
  },
  nascentes: {
    file: 'nascentes.geojson',
    type: 'point',
    pointColor: '#5fb0e0',
    pointRadius: 4,
    popupFields: ['HIDRO'],
  },
  ucs: {
    file: 'unidades_conservacao.geojson',
    type: 'polygon',
    style: { color: '#ffffff', weight: HALO_WEIGHT, fillColor: '#6fb178', fillOpacity: 0.5 },
    popupFields: ['nome_uc', 'categoria'],
  },
  apps: {
    file: 'apps.geojson',
    type: 'polygon',
    style: { color: '#ffffff', weight: HALO_WEIGHT, fillColor: '#c99a3c', fillOpacity: 0.45 },
  },
  queimadas: {
    fileTemplate: 'queimadas_{ano}.geojson',
    type: 'polygon',
    style: { color: '#ffffff', weight: HALO_WEIGHT, fillColor: '#c96a3c', fillOpacity: 0.6 },
    popupFields: ['ano', 'area_ha'],
  },
  desmatamento: {
    fileTemplate: 'desmatamento_{ano}.geojson',
    type: 'polygon',
    style: { color: '#ffffff', weight: HALO_WEIGHT, fillColor: '#e63946', fillOpacity: 0.6 },
    popupFields: ['ANODETEC', 'AREAHA'],
  },
  fauna: {
    file: 'fauna_atropelada.geojson',
    type: 'point',
    pointColor: '#d81e5b',
    pointRadius: 5.5,
    // Registro em município vizinho (situacao 'Fora do município',
    // classificado por ponto-em-polígono contra o limite municipal) é
    // desenhado vazado — fill branco, contorno na cor da camada — para
    // não ser lido como ocorrência em Alto Paraíso.
    pointStyleFn: (props) =>
      props.situacao === 'Fora do município'
        ? { color: '#d81e5b', weight: 2, fillColor: '#ffffff', fillOpacity: 1 }
        : {},
    popupFields: ['nome_popular', 'especie', 'classe', 'familia', 'idade', 'destinacao', 'municipio'],
  },
  urbana: {
    file: 'area_urbana.geojson',
    type: 'polygon',
    style: { color: '#ffffff', weight: HALO_WEIGHT, fillColor: '#7c877e', fillOpacity: 0.4 },
  },
  viario: {
    file: 'sistema_viario.geojson',
    type: 'line',
    style: { color: '#e63946', weight: 2 },
    popupFields: ['name', 'highway'],
  },
};

// Grupos de camadas — populados assincronamente ao carregar os GeoJSON.
// L.featureGroup() (não layerGroup()) porque as páginas individuais
// precisam de .getBounds() para o fit automático.
const layerGroups = Object.fromEntries(
  Object.keys(LAYER_CONFIG).map((key) => [key, L.featureGroup()])
);

/**
 * Busca um GeoJSON em data/processed/. Retorna null (com aviso no console)
 * se o arquivo ainda não existir — isso permite montar o site antes dos
 * dados reais estarem prontos.
 */
async function fetchGeoJSON(filename) {
  try {
    const res = await fetch(DATA_DIR + filename);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`[layers] Não foi possível carregar ${filename}:`, err.message);
    return null;
  }
}

// Camadas anuais (queimadas / desmatamento): tenta do ano atual pra trás,
// usa só o ano mais recente disponível para não pesar o mapa.
async function fetchLatestAnnualGeoJSON(fileTemplate) {
  const anoAtual = new Date().getFullYear();
  for (let ano = anoAtual; ano >= anoAtual - 5; ano--) {
    const geojson = await fetchGeoJSON(fileTemplate.replace('{ano}', ano));
    if (geojson) return geojson;
  }
  return null;
}

function fetchLayerData(key) {
  const config = LAYER_CONFIG[key];
  return config.fileTemplate
    ? fetchLatestAnnualGeoJSON(config.fileTemplate)
    : fetchGeoJSON(config.file);
}

function buildPopup(props, fields) {
  const rows = (fields || Object.keys(props))
    .filter((f) => props[f] !== undefined)
    .map((f) => `<tr><td style="padding-right:8px;color:#7c877e;">${FIELD_LABELS[f] || f}</td><td><strong>${props[f]}</strong></td></tr>`)
    .join('');
  return `<table style="font-size:12.5px;">${rows}</table>`;
}

/**
 * Estilo padrão de um ponto: preenchimento na cor da camada e contorno
 * branco fino — mesmo princípio do HALO_WEIGHT dos polígonos, para não
 * sumir sobre a imagem de satélite. Uma camada que precise variar o
 * estilo por feição declara pointStyleFn(props), que devolve só o que
 * sobrescrever; camadas sem ela seguem exatamente como antes.
 */
function pointStyle(config, props) {
  const base = {
    radius: config.pointRadius || 5,
    color: '#fff',
    weight: 1.5,
    fillColor: config.pointColor,
    fillOpacity: 0.9,
  };
  return config.pointStyleFn ? { ...base, ...config.pointStyleFn(props || {}) } : base;
}

function addConfiguredLayer(key, geojson, group) {
  const config = LAYER_CONFIG[key];
  const onEachFeature = (feature, layer) => {
    if (feature.properties) layer.bindPopup(buildPopup(feature.properties, config.popupFields));
  };

  if (config.type === 'point') {
    L.geoJSON(geojson, {
      pointToLayer: (feature, latlng) =>
        L.circleMarker(latlng, pointStyle(config, feature.properties)),
      onEachFeature,
    }).addTo(group);
  } else {
    L.geoJSON(geojson, { style: config.style, onEachFeature }).addTo(group);
  }
}

/**
 * Carrega todas as camadas configuradas (mapa geral, index.html). Cada
 * camada falha de forma independente e silenciosa (log em console) caso
 * o arquivo não exista ainda em data/processed/.
 */
async function initLayers() {
  const keys = Object.keys(LAYER_CONFIG);
  const geojsons = await Promise.all(keys.map((key) => fetchLayerData(key)));

  keys.forEach((key, i) => {
    if (geojsons[i]) addConfiguredLayer(key, geojsons[i], layerGroups[key]);
  });

  // Camadas que abrem ligadas no mapa geral: limite, viário e fauna. Os
  // checkboxes com `checked` em index.html precisam ser exatamente estes
  // três, senão painel e mapa discordam. A ordem importa: o Leaflet
  // desenha na ordem de adição, e os pontos de fauna ficam por cima das
  // estradas. O viário abre ligado, então o crédito ODbL do OSM entra
  // aqui também — bindLayerToggle() só o adiciona quando o usuário clica.
  layerGroups.limite.addTo(map);
  layerGroups.viario.addTo(map);
  map.attributionControl.addAttribution(OSM_ATTRIBUTION);
  layerGroups.fauna.addTo(map);

  // Ajusta o zoom ao limite municipal, se disponível
  const limite = geojsons[keys.indexOf('limite')];
  if (limite) {
    try {
      const bounds = L.geoJSON(limite).getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [20, 20] });
    } catch (e) { /* ignora se geometria vazia */ }
  }
}

// Licença ODbL do OpenStreetMap exige atribuição visível sempre que a
// camada de Sistema Viário estiver ativa — usamos o controle de
// atribuição padrão do Leaflet (já mostra a atribuição dos tiles), em
// vez de um texto separado escondido em algum canto.
const OSM_ATTRIBUTION = '© OpenStreetMap contributors';

// ---- Toggle das checkboxes do painel "Camadas" (mapa geral) ----
function bindLayerToggle(checkboxId, groupKey) {
  const el = document.getElementById(checkboxId);
  if (!el) return;
  el.addEventListener('change', () => {
    if (el.checked) {
      layerGroups[groupKey].addTo(map);
      if (groupKey === 'viario') map.attributionControl.addAttribution(OSM_ATTRIBUTION);
      // Quem é adicionado por último é desenhado por cima: religar o
      // viário (ou qualquer polígono) cobriria os pontos de fauna.
      if (groupKey !== 'fauna' && map.hasLayer(layerGroups.fauna)) {
        layerGroups.fauna.eachLayer((l) => l.bringToFront && l.bringToFront());
      }
    } else {
      map.removeLayer(layerGroups[groupKey]);
      if (groupKey === 'viario') map.attributionControl.removeAttribution(OSM_ATTRIBUTION);
    }
  });
}

/**
 * Carrega uma página individual em mapas/*.html. Sempre desenha o
 * contorno municipal como referência visual (não é opcional — sem ele,
 * uma página com dado ainda não processado, como Virada Ambiental ou
 * APM, mostraria só o mapa base sem nenhum contexto). Se a página
 * declarar data-layer-key (uma camada) ou data-layer-keys (várias, cada
 * uma com toggle próprio — ex.: Hidrografia + Nascentes), carrega e
 * ajusta o zoom a essa(s) camada(s); sem nenhuma das duas, ajusta o zoom
 * ao próprio contorno municipal.
 */
async function initIndividualMapPage(keys) {
  // Páginas que gerenciam o próprio enquadramento (ex.: Fauna
  // Atropelada, que carrega e filtra os pontos em js/fauna-atropelada.js)
  // declaram data-auto-fit="false" no <body>. Sem isso as duas cargas
  // assíncronas disputariam o fitBounds e venceria a que terminasse por
  // último — qual delas varia com o tamanho de cada arquivo.
  const autoFit = document.body.dataset.autoFit !== 'false';

  const [limite, ...geojsons] = await Promise.all([
    fetchGeoJSON('limite_municipal.geojson'),
    ...keys.map((key) => fetchLayerData(key)),
  ]);

  if (limite) addConfiguredLayer('limite', limite, layerGroups.limite);
  layerGroups.limite.addTo(map);

  if (!keys.length) {
    if (limite && autoFit) {
      const bounds = L.geoJSON(limite).getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });
    }
    return;
  }

  keys.forEach((key, i) => {
    if (geojsons[i]) addConfiguredLayer(key, geojsons[i], layerGroups[key]);
    layerGroups[key].addTo(map);
    if (keys.length > 1) bindLayerToggle(`layer-${key}`, key);
  });

  // Sistema Viário: sem toggle nesta página (é a única camada), então o
  // crédito do OSM precisa ser adicionado direto — bindLayerToggle() só
  // cuida disso quando há um checkbox por trás.
  if (keys.includes('viario') && keys.length === 1) {
    map.attributionControl.addAttribution(OSM_ATTRIBUTION);
  }

  let bounds = L.featureGroup(keys.map((key) => layerGroups[key])).getBounds();
  if (!bounds.isValid() && limite) {
    bounds = L.geoJSON(limite).getBounds();
  }
  if (autoFit && bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('layer-limite')) {
    // Mapa geral (index.html): todas as camadas, com toggle.
    initLayers();
    bindLayerToggle('layer-limite', 'limite');
    bindLayerToggle('layer-hidrografia', 'hidrografia');
    bindLayerToggle('layer-nascentes', 'nascentes');
    bindLayerToggle('layer-ucs', 'ucs');
    bindLayerToggle('layer-apps', 'apps');
    bindLayerToggle('layer-queimadas', 'queimadas');
    bindLayerToggle('layer-desmatamento', 'desmatamento');
    bindLayerToggle('layer-fauna', 'fauna');
    bindLayerToggle('layer-urbana', 'urbana');
    bindLayerToggle('layer-viario', 'viario');
  } else if (document.getElementById('map')) {
    // Página individual (mapas/*.html): contorno municipal sempre, mais
    // a(s) camada(s) de dados da página, se declaradas.
    const keys = document.body.dataset.layerKeys
      ? document.body.dataset.layerKeys.split(',')
      : document.body.dataset.layerKey
        ? [document.body.dataset.layerKey]
        : [];
    initIndividualMapPage(keys);
  }
});
