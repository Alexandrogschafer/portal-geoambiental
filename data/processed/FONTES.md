# Fontes de dados — Portal Geoambiental (SEMMA / Alto Paraíso de Goiás)

Este arquivo registra, para cada camada/indicador processado em `data/processed/`,
a fonte original, a data de referência e a data da última atualização no site.
Atualizar sempre que um dado for adicionado, reprocessado ou substituído.

| Arquivo | Camada / Indicador | Fonte | Data de referência dos dados | Última atualização no site | Observações |
|---|---|---|---|---|---|
| `limite_municipal.geojson` | Limite Municipal | _(preencher — ex. IBGE, malha municipal)_ | — | — | Soft-hyphen solto removido do campo `Nome` via `scripts/fix_encoding_mojibake.py` |
| `hidrografia.geojson` | Hidrografia | _(preencher)_ | — | — | |
| `nascentes.geojson` | Nascentes | Cadastro SEMMA | — | — | Encoding (mojibake) corrigido via `scripts/fix_encoding_mojibake.py` — raw já vinha corrompido. Sem página própria: carregada como sub-camada dentro de `mapas/hidrografia.html` |
| `unidades_conservacao.geojson` | Unidades de Conservação | _(preencher)_ | — | — | Encoding (mojibake) corrigido via `scripts/fix_encoding_mojibake.py` — raw já vinha corrompido |
| `apps.geojson` | APPs | _(preencher)_ | — | — | |
| `queimadas_AAAA.geojson` | Queimadas | MapBiomas (Coleção Fogo) | — | — | Um arquivo por ano |
| `desmatamento_AAAA.geojson` | Desmatamento | MapBiomas (Alerta) | — | — | Um arquivo por ano |
| `area_urbana.geojson` | Área Urbana | _(preencher)_ | — | — | |
| `fauna_atropelada.geojson` | Fauna Atropelada | SEMMA — Alto Paraíso de Goiás, monitoramento de fauna atropelada | 2024-02-10 a 2026-11-22 | 2026-12-22 | 310 registros publicados, de 388 preenchidos na planilha de campo: 254 em Alto Paraíso de Goiás e 56 em municípios vizinhos (Água Fria de Goiás 15, Cavalcante 14, São João d'Aliança 10, Planaltina 9, Teresina de Goiás 4, Colinas do Sul 2, Formosa 1, Flores de Goiás 1). Os 78 restantes estão em revisão pela SEMMA. Última data de registro: 22/11/2026. CRS EPSG:4326 (CRS84). Campos `municipio` (todas as feições), `situacao` ("Dentro do município" ou "Fora do município") e `dist_limite_km` (só nas de fora), classificados por ponto-em-polígono contra `limite_municipal.geojson`. Recebido pronto como `fauna_atropelada_completo.geojson` (310 feições). **A versão anterior calculava `situacao` contra um retângulo aproximado, não contra o limite municipal, e por isso rotulava pontos errado:** marcava como "Dentro do município" registros de municípios vizinhos e atribuía aos ids 316 e 317 uma distância ao limite muito menor que a real (estão em São João d'Aliança, a 21,1 e 18,5 km). Hoje `situacao` só tem os valores "Dentro do município" e "Fora do município". Esta versão também inclui 26 registros com data, espécie e posição válidas que antes tinham sido excluídos só por estarem longe do município. Campos de observador (automóvel, velocidade, pessoas, trajeto) omitidos de propósito: descrevem quem coletou, não o registro ambiental. **Ver "Ressalvas de leitura" abaixo** |
| `fauna_atropelada.json` | Fauna Atropelada — série anual | SEMMA — Alto Paraíso de Goiás | 2024-02-10 a 2026-11-22 | 2026-12-22 | Contagem por ano dos mesmos 310 registros, incluídos os 56 de municípios vizinhos: 2024=4, 2025=177, 2026=129. Formato `[{ano, valor, fonte}]`, que é o esperado por `renderIndicatorChart()` em `js/charts.js`. **Ver "Ressalvas de leitura" abaixo** |
| `licenciamento.json` | Licenças Emitidas (histórico anual) | SEMMA | — | — | |
| `licenciamento_pontos.geojson` | Licenciamento Ambiental — pontos | SEMAD/SEMA-GO (licenciamento estadual) | — | — | Gerado por `scripts/process_licenciamento.py` a partir de `data/raw/licenc_aambiental_estadopt.geojson` |
| `licenciamento_areas.geojson` | Licenciamento Ambiental — áreas | SEMAD/SEMA-GO (licenciamento estadual) | — | — | Gerado por `scripts/process_licenciamento.py` a partir de `data/raw/licenc_aambiental_estadoplg.geojson` |
| `licenciamento_linhas.geojson` | Licenciamento Ambiental — linhas | SEMAD/SEMA-GO (licenciamento estadual) | — | — | Gerado por `scripts/process_licenciamento.py` a partir de `data/raw/licenc_aambiental_estadolinha.geojson` |
| `supressao_vegetal.geojson` | Autorizações de Supressão de Vegetação | SEMAD/SEMA-GO (licenciamento estadual, sistema IPÊ) | — | — | Gerado por `scripts/process_gpkg_layers.py` a partir de `data/raw/gpkg/autorizac_a_osupressa_oveg_alto.gpkg`. Encoding (mojibake) corrigido. Sem mapa próprio: listado como tabela em `fiscalizacao-ambiental.html` (módulo Fiscalização Ambiental) |
| `cobertura_vegetal.json` | Cobertura Vegetal Nativa (%) | MapBiomas (Coleção de Cobertura e Uso) | — | — | |
| `sistema_viario.geojson` | Sistema Viário Municipal | OpenStreetMap contributors | 2026-08-27 | 2026-08-27 | Extraído via `scripts/extract_osm_viario.py` (`osmnx.graph_from_polygon`, `network_type='drive'`), recortado pelo limite municipal. 2410 segmentos — residential (1166), unclassified (880), tertiary (192), primary (158), primary_link (10), tertiary_link (4). **Licença ODbL — atribuição "© OpenStreetMap contributors" obrigatória sempre que a camada estiver visível** (ver seção "Convenções" abaixo); implementada via `map.attributionControl` do Leaflet em `js/layers.js` |

## Convenções

- Datas no formato `AAAA-MM-DD`.
- Sempre que um dado vier do MapBiomas, manter o crédito "Fonte: MapBiomas" visível no card/indicador correspondente na UI.
- Sempre que um dado vier do OpenStreetMap (licença ODbL), manter o crédito "© OpenStreetMap contributors" visível enquanto a camada estiver ativa — não é opcional, é exigência da licença.
- Ao reprocessar uma camada (nova simplificação, correção de atributos etc.), atualizar a coluna "Última atualização no site" mesmo que a fonte original não tenha mudado.

## Ressalvas de leitura

- **Fauna Atropelada — a série anual não indica tendência.** Os totais por ano
  (2024=4, 2025=177, 2026=129) refletem o período de coleta, não o número de
  atropelamentos. O monitoramento começou em **dezembro de 2024**, o que explica
  os 4 registros daquele ano, e **2026 está contabilizado apenas até 22/11**.
  Comparar os anos como se fossem equivalentes sugere um aumento de
  atropelamentos que os dados não sustentam. Essa ressalva é obrigatória em
  qualquer gráfico, card ou texto que apresente a série — está visível na página
  `mapas/fauna-atropelada.html` e deve acompanhar qualquer novo uso do dado.
- A cobertura também não é total: 310 dos 388 registros preenchidos estão
  publicados, 254 deles em Alto Paraíso e 56 em municípios vizinhos. Números do portal devem ser apresentados como "registros
  publicados", nunca como o total de ocorrências no município.

## Removido do escopo

- Autos de Infração (`autos_infracao.json`, `autos_infracao_areas.geojson`, `autos_infracao_pontos.geojson`) saiu definitivamente do portal — ver CLAUDE.md. Os shapefiles brutos (`data/raw/autoinfrac_a_o_estadoplg.geojson`, `data/raw/autoinfrac_a_o_estadopt.geojson`) foram mantidos em `data/raw/` apenas como referência histórica; nada em `data/processed/` ou no site referencia mais essa camada.
