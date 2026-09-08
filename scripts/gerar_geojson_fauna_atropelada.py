#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gera fauna_atropelada.geojson a partir dos registros aprovados na auditoria.
CRS de saida: EPSG:4326 (CRS84), conforme convencao do projeto.
Campos de observador (automovel, velocidade, pessoas, trajeto) sao
deliberadamente omitidos: descrevem quem coletou, nao o registro ambiental.
"""
import json
import pandas as pd

aud = pd.read_pickle('/home/claude/auditoria.pkl')
aprov = aud[aud.aprovado].copy()


def limpo(v):
    if pd.isna(v):
        return None
    t = str(v).strip()
    return t if t and t.upper() not in ('ND', 'NAN', '-', 'X', 'XX', '?') else None


features = []
for _, r in aprov.iterrows():
    features.append({
        'type': 'Feature',
        'geometry': {
            'type': 'Point',
            'coordinates': [round(float(r.lon), 6), round(float(r.lat), 6)],
        },
        'properties': {
            'id': int(r.linha_planilha),
            'data': r.data.strftime('%Y-%m-%d'),
            'ano': int(r.ano),
            'classe': limpo(r.classe),
            'familia': limpo(r.familia),
            'especie': limpo(r.especie),
            'nome_popular': limpo(r.nome_popular),
            'sexo': limpo(r.sexo),
            'idade': limpo(r.idade),
            'destinacao': limpo(r.destinacao),
            'situacao': limpo(r.situacao),
        },
    })

fc = {
    'type': 'FeatureCollection',
    'name': 'fauna_atropelada',
    'crs': {'type': 'name', 'properties': {'name': 'urn:ogc:def:crs:OGC:1.3:CRS84'}},
    'features': features,
}

with open('/home/claude/fauna_atropelada.geojson', 'w', encoding='utf-8') as f:
    json.dump(fc, f, ensure_ascii=False, separators=(',', ':'))

# Serie anual e composicao por classe, para os graficos do portal
serie = (aprov.groupby('ano').size().reset_index(name='registros')
         .rename(columns={'ano': 'ano'}).to_dict('records'))
classes = (aprov.classe.value_counts().reset_index()
           .set_axis(['classe', 'registros'], axis=1).to_dict('records'))
top = (aprov.nome_popular.dropna().value_counts().head(10).reset_index()
       .set_axis(['nome_popular', 'registros'], axis=1).to_dict('records'))

with open('/home/claude/fauna_atropelada_indicadores.json', 'w', encoding='utf-8') as f:
    json.dump({
        'fonte': 'SEMMA — Alto Paraíso de Goiás. Monitoramento de fauna atropelada.',
        'atualizacao': aprov.data.max().strftime('%Y-%m-%d'),
        'total_registros': len(aprov),
        'especies_distintas': int(aprov.especie.dropna().nunique()),
        'por_ano': serie,
        'por_classe': classes,
        'mais_registradas': top,
    }, f, ensure_ascii=False, indent=2)

import os
kb = os.path.getsize('/home/claude/fauna_atropelada.geojson') / 1024
print(f'{len(features)} feições | {kb:.1f} KB')
print('bbox lat:', round(aprov.lat.min(), 5), 'a', round(aprov.lat.max(), 5))
print('bbox lon:', round(aprov.lon.min(), 5), 'a', round(aprov.lon.max(), 5))
print('espécies distintas:', aprov.especie.dropna().nunique())
print('por ano:', serie)
