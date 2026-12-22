/**
 * map-core.js
 * Inicialização do mapa Leaflet e definição das camadas base.
 * Ponto de referência: Alto Paraíso de Goiás - GO (aprox. -14.13, -47.51)
 */

const MUNICIPIO_CENTER = [-14.13, -47.51];
const MUNICIPIO_ZOOM = 11;

// Instância global do mapa — usada por layers.js
const map = L.map('map', {
  zoomControl: false, // usamos os botões customizados do painel, se aplicável
  center: MUNICIPIO_CENTER,
  zoom: MUNICIPIO_ZOOM,
});

L.control.zoom({ position: 'topleft' }).addTo(map);
L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);

// ---- Mapas base ----
const baseSatelite = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  {
    attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
  }
);

// O CARTO (basemaps.cartocdn.com/light_all) passou a exigir chave de API
// e vinha renderizando os tiles com a marca d'água "API KEY REQUIRED".
// Trocado pelo World Light Gray Canvas da Esri, que não exige chave e
// cumpre o mesmo papel: cinza neutro, quase sem feições próprias, para
// o dado temático saltar. Não usar o World Topo_Map no lugar — ele
// desenha curvas de nível, hidrografia e estradas, que competem
// visualmente com as camadas de Hidrografia e Sistema Viário do portal.
//
// maxNativeZoom: o serviço só tem tiles até o zoom 16 (do 17 em diante
// devolve, no mundo todo, o mesmo placeholder "Map data not yet
// available"). Com maxNativeZoom o Leaflet reamplia o tile do 16 em vez
// de mostrar esse aviso, e maxZoom continua 19 para o mapa não travar o
// zoom ao trocar de base.
const baseClaro = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  {
    attribution: 'Tiles &copy; Esri — Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    maxNativeZoom: 16,
    maxZoom: 19,
  }
);

const baseOSM = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
});

// Mapa base padrão = satélite (igual ao protótipo)
baseSatelite.addTo(map);

const baseMaps = {
  'Satélite': baseSatelite,
  'Claro': baseClaro,
  'OpenStreetMap': baseOSM,
};

L.control.layers(baseMaps, null, { position: 'bottomright', collapsed: true }).addTo(map);

// Exporta para outros scripts (layers.js) via window
window.SEMMA_MAP = map;

// ---- Painel de camadas recolhível (mapa geral) ----
// Só age em .layers-panel--collapsible (index.html). Os painéis de
// mapas/hidrografia.html e mapas/licenciamento.html não têm o botão
// .layers-toggle e continuam sempre abertos.
//
// Estado inicial do painel. Para abrir por padrão, troque para true —
// é a única linha a mudar. Vale para quem ainda não escolheu; quem já
// abriu ou fechou o painel tem a escolha guardada no localStorage.
const LAYERS_PANEL_OPEN_BY_DEFAULT = false;
const LAYERS_PANEL_STORAGE_KEY = 'semma.layersPanel.open';

// localStorage pode lançar exceção (modo privado de alguns navegadores,
// cookies bloqueados): nesse caso, usa o padrão e o mapa segue normal.
function layersPanelSavedState() {
  try {
    const v = window.localStorage.getItem(LAYERS_PANEL_STORAGE_KEY);
    return v === null ? null : v === '1';
  } catch (e) {
    return null;
  }
}

function layersPanelSaveState(open) {
  try {
    window.localStorage.setItem(LAYERS_PANEL_STORAGE_KEY, open ? '1' : '0');
  } catch (e) { /* sem persistência; o painel funciona do mesmo jeito */ }
}

function initLayersPanel(panel) {
  const toggle = panel.querySelector('.layers-toggle');
  const count = panel.querySelector('.layers-count');
  const boxes = panel.querySelectorAll('.layers-list input[type="checkbox"]');

  const setOpen = (open) => {
    panel.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };

  // Com o painel fechado, o contador é a única pista de quantas camadas
  // estão ligadas: recalcula a cada marcação, não só no carregamento.
  const updateCount = () => {
    const n = [...boxes].filter((b) => b.checked).length;
    count.textContent = String(n);
    count.title = `${n} ${n === 1 ? 'camada ativa' : 'camadas ativas'}`;
  };

  const saved = layersPanelSavedState();
  setOpen(saved === null ? LAYERS_PANEL_OPEN_BY_DEFAULT : saved);
  updateCount();

  toggle.addEventListener('click', () => {
    const open = !panel.classList.contains('is-open');
    setOpen(open);
    layersPanelSaveState(open);
  });
  panel.addEventListener('change', updateCount);
}

document.querySelectorAll('.layers-panel--collapsible').forEach(initLayersPanel);
